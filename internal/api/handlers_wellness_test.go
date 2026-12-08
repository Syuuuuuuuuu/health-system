// SPDX-License-Identifier: AGPL-3.0-only

package api

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/soma-intelligence/open-health-sync/internal/api/read"
	"github.com/soma-intelligence/open-health-sync/internal/auth"
)

func TestWellnessRejectsAnotherUsersTokenBeforeReading(t *testing.T) {
	one, other := uuid.New(), uuid.New()
	r := httptest.NewRequest("GET", "/", nil)
	r.SetPathValue("id", other.String())
	r = r.WithContext(auth.WithPrincipal(r.Context(), auth.Principal{TenantID: uuid.New(), UserID: &one}))
	w := httptest.NewRecorder()
	_, _, ok := wellnessUser(w, r)
	if ok || w.Code != 404 {
		t.Fatal("a user token must not read another user's health")
	}
}

func TestWellnessDailyKeepsZeroAndPerMetricSource(t *testing.T) {
	zero := 0
	points := dailyWellnessPoints([]read.DailySummary{{Date: "2026-12-01", StepCount: &zero, Sources: map[string]string{"step_count": "watch"}}})
	if len(points) != 1 || points[0].Value != 0 || points[0].Source != "watch" {
		t.Fatal("missing values must stay missing and zero must keep its source")
	}
}

func TestWellnessAIRequiresUserReadCredentialAndExplicitConsent(t *testing.T) {
	id := uuid.New()
	for _, tc := range []struct {
		name, method, path, body string
		p                        auth.Principal
		want                     int
	}{
		{"admin cannot consent", "POST", "/v1/me/wellness/analysis", `{"consent":true,"revision":"x"}`, auth.Principal{TenantID: uuid.New()}, 403},
		{"upload is not read", "GET", "/v1/me/wellness", "", auth.Principal{TenantID: uuid.New(), UserID: &id, Scopes: []string{"upload"}}, 403},
		{"user cannot configure tenant AI", "PUT", "/v1/wellness/ai", `{}`, auth.Principal{TenantID: uuid.New(), UserID: &id, Scopes: []string{"read"}}, 403},
		{"consent absent", "POST", "/v1/me/wellness/analysis", `{"revision":"x"}`, auth.Principal{TenantID: uuid.New(), UserID: &id, Scopes: []string{"read"}}, 400},
	} {
		t.Run(tc.name, func(t *testing.T) {
			s := &server{lookup: func(context.Context, string) (auth.Principal, error) { return tc.p, nil }}
			mux := http.NewServeMux()
			s.mountWellnessAI(mux)
			r := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			prefix := "ohs_ut_"
			if tc.p.UserID == nil {
				prefix = "ohs_sk_"
			}
			r.Header.Set("Authorization", "Bearer "+prefix+strings.Repeat("a", 43))
			r.Header.Set("Content-Type", "application/json")
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, r)
			if w.Code != tc.want {
				t.Fatalf("got %d, want %d", w.Code, tc.want)
			}
		})
	}
}
