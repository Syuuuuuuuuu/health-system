// SPDX-License-Identifier: AGPL-3.0-only

package api

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/soma-intelligence/open-health-sync/internal/auth"
	"github.com/soma-intelligence/open-health-sync/internal/wellness"
)

type wellnessAISettings struct {
	Enabled    bool   `json:"enabled"`
	Provider   string `json:"provider"`
	Model      string `json:"model"`
	Revision   string `json:"revision"`
	Configured bool   `json:"configured"`
}

func (s *server) mountWellnessAI(mux *http.ServeMux) {
	s.tenantRoute(mux, "GET /v1/wellness/ai", s.getWellnessAI)
	s.tenantRoute(mux, "PUT /v1/wellness/ai", s.putWellnessAI)
	s.tenantRoute(mux, "DELETE /v1/wellness/ai", s.deleteWellnessAI)
	mux.Handle("GET /v1/me/wellness", auth.Middleware(s.lookup, auth.UserRead)(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p, _ := auth.From(r.Context())
		r.SetPathValue("id", p.UserID.String())
		s.getWellness(w, r)
	})))
	mux.Handle("GET /v1/me/wellness/ai", auth.Middleware(s.lookup, auth.UserRead)(http.HandlerFunc(s.getWellnessAI)))
	mux.Handle("POST /v1/me/wellness/analysis", auth.Middleware(s.lookup, auth.UserRead)(http.HandlerFunc(s.analyzeWellness)))
}

func (s *server) wellnessSettings(ctx context.Context, tenantID uuid.UUID) (wellnessAISettings, []byte, error) {
	var settings wellnessAISettings
	var sealed []byte
	err := s.d.Pool.QueryRow(ctx, `SELECT enabled,provider,model,revision::text,ai_key_sealed FROM ohs_core.wellness_ai WHERE tenant_id=$1`, tenantID).Scan(&settings.Enabled, &settings.Provider, &settings.Model, &settings.Revision, &sealed)
	if errors.Is(err, pgx.ErrNoRows) {
		return settings, nil, nil
	}
	settings.Configured = err == nil
	return settings, sealed, err
}

func (s *server) getWellnessAI(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.From(r.Context())
	settings, _, err := s.wellnessSettings(r.Context(), p.TenantID)
	if err != nil {
		problem(w, http.StatusServiceUnavailable, "AI settings are unavailable; the wellness migration may not be applied")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, settings)
}

func (s *server) putWellnessAI(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Provider string `json:"provider"`
		Model    string `json:"model"`
		APIKey   string `json:"api_key"`
		Enabled  bool   `json:"enabled"`
	}
	if !decodeJSON(w, r, &req, false) {
		return
	}
	cfg := wellness.AIConfig{Provider: req.Provider, Model: req.Model, APIKey: req.APIKey}
	if !cfg.Valid() {
		badRequest(w, "provide the supported provider, a model identifier and a nonempty API key")
		return
	}
	if s.d.WellnessBox == nil {
		problem(w, http.StatusServiceUnavailable, "AI credential encryption is unavailable")
		return
	}
	p, _ := auth.From(r.Context())
	sealed, err := s.d.WellnessBox.SealFor([]byte(req.APIKey), wellness.ConfigAAD(p.TenantID.String()))
	if err != nil {
		problem(w, http.StatusServiceUnavailable, "AI credential encryption is unavailable")
		return
	}
	revision := uuid.New().String()
	_, err = s.d.Pool.Exec(r.Context(), `INSERT INTO ohs_core.wellness_ai (tenant_id,provider,model,ai_key_sealed,enabled,revision) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (tenant_id) DO UPDATE SET provider=EXCLUDED.provider,model=EXCLUDED.model,ai_key_sealed=EXCLUDED.ai_key_sealed,enabled=EXCLUDED.enabled,revision=EXCLUDED.revision,updated_at=now()`, p.TenantID, req.Provider, req.Model, sealed, req.Enabled, revision)
	if err != nil {
		problem(w, http.StatusServiceUnavailable, "AI settings could not be saved")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, wellnessAISettings{Enabled: req.Enabled, Provider: req.Provider, Model: req.Model, Revision: revision, Configured: true})
}

func (s *server) deleteWellnessAI(w http.ResponseWriter, r *http.Request) {
	p, _ := auth.From(r.Context())
	if _, err := s.d.Pool.Exec(r.Context(), `DELETE FROM ohs_core.wellness_ai WHERE tenant_id=$1`, p.TenantID); err != nil {
		problem(w, http.StatusServiceUnavailable, "AI settings could not be removed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) analyzeWellness(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Consent  bool   `json:"consent"`
		Revision string `json:"revision"`
	}
	if !decodeJSON(w, r, &req, false) {
		return
	}
	if !req.Consent || req.Revision == "" {
		badRequest(w, "explicit consent to the displayed provider and model is required for this request")
		return
	}
	p, _ := auth.From(r.Context())
	if p.UserID == nil {
		problem(w, http.StatusForbidden, "only the user may request analysis")
		return
	}
	settings, sealed, err := s.wellnessSettings(r.Context(), p.TenantID)
	if err != nil || !settings.Enabled || !settings.Configured || s.d.WellnessBox == nil {
		problem(w, http.StatusServiceUnavailable, "AI analysis is not configured or enabled")
		return
	}
	if req.Revision != settings.Revision {
		problem(w, http.StatusConflict, "the AI service changed; review it and consent again")
		return
	}
	if !s.wellnessGate.Allow(p.TenantID.String()+"/"+p.UserID.String(), time.Now()) {
		w.Header().Set("Retry-After", "60")
		problem(w, http.StatusTooManyRequests, "wait before requesting another analysis")
		return
	}
	summary, err := s.loadWellness(r, p.TenantID, *p.UserID, 30)
	if err != nil {
		readError(w, r, err, "user")
		return
	}
	// Recheck account and configuration after reading; never silently switch vendors.
	if _, err = s.d.Store.GetActiveUser(r.Context(), p.TenantID, *p.UserID); err != nil {
		notFound(w, "user")
		return
	}
	current, _, err := s.wellnessSettings(r.Context(), p.TenantID)
	if err != nil || !current.Enabled || current.Revision != settings.Revision {
		problem(w, http.StatusConflict, "the AI service changed; review it and consent again")
		return
	}
	key, err := s.d.WellnessBox.OpenFor(sealed, wellness.ConfigAAD(p.TenantID.String()))
	if err != nil {
		problem(w, http.StatusServiceUnavailable, "AI credentials are unavailable")
		return
	}
	defer clear(key)
	report, err := wellness.Analyze(r.Context(), nil, wellness.AIConfig{Provider: settings.Provider, Model: settings.Model, APIKey: string(key)}, summary, true)
	if err != nil {
		problem(w, http.StatusBadGateway, "analysis could not be completed; check data coverage and AI service availability")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, report)
}
