// SPDX-License-Identifier: AGPL-3.0-only

package api

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/soma-intelligence/open-health-sync/internal/api/read"
	"github.com/soma-intelligence/open-health-sync/internal/auth"
	"github.com/soma-intelligence/open-health-sync/internal/tenant"
	"github.com/soma-intelligence/open-health-sync/internal/wellness"
)

func (s *server) mountWellness(mux *http.ServeMux) {
	mux.Handle("GET /v1/users/{id}/wellness", auth.MiddlewareAny(s.lookup, auth.TenantKey, auth.UserRead)(http.HandlerFunc(s.getWellness)))
}

// wellnessUser checks ownership before any user lookup, including for reads.
func wellnessUser(w http.ResponseWriter, r *http.Request) (auth.Principal, uuid.UUID, bool) {
	p, id, ok := pathUser(w, r)
	if !ok {
		return p, id, false
	}
	if p.UserID != nil && *p.UserID != id {
		notFound(w, "user")
		return p, id, false
	}
	return p, id, true
}

func (s *server) getWellness(w http.ResponseWriter, r *http.Request) {
	p, id, ok := wellnessUser(w, r)
	if !ok {
		return
	}
	days := 30
	if v := r.URL.Query().Get("days"); v != "" && v != "30" {
		if v != "7" {
			badRequest(w, "days must be 7 or 30")
			return
		}
		days = 7
	}
	summary, err := s.loadWellness(r, p.TenantID, id, days)
	if err != nil {
		readError(w, r, err, "user")
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, summary)
}

func (s *server) loadWellness(r *http.Request, tenantID, userID uuid.UUID, days int) (wellness.Summary, error) {
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	r = r.WithContext(ctx)
	u, err := s.d.Store.GetActiveUser(ctx, tenantID, userID)
	if errors.Is(err, tenant.ErrNotFound) {
		return wellness.Summary{}, read.ErrNotFound
	}
	if err != nil {
		return wellness.Summary{}, err
	}
	zone := u.Timezone
	if zone == "" {
		zone = "UTC"
	}
	loc, err := time.LoadLocation(zone)
	if err != nil {
		return wellness.Summary{}, err
	}
	now := time.Now()
	local := now.In(loc)
	today := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, loc)
	start, end := today.AddDate(0, 0, 1-days), today.AddDate(0, 0, 1)
	q := read.Query{Start: start, End: end, Limit: 1000}
	s.mergePolicy(r, tenantID, userID, &q)
	// Daily reads compare UTC date labels, while sample/sleep reads use instants.
	dq := q
	dq.Start, _ = time.Parse(time.DateOnly, start.Format(time.DateOnly))
	dq.End, _ = time.Parse(time.DateOnly, end.Format(time.DateOnly))
	daily, err := read.Daily(ctx, s.d.Pool, tenantID, userID, dq)
	if err != nil {
		return wellness.Summary{}, err
	}
	points := dailyWellnessPoints(daily.Records)
	seen := map[string]bool{}
	for _, p := range points {
		seen[p.Metric+"/"+p.Date] = true
	}
	truncated := daily.NextCursor != ""
	for _, metric := range []string{"resting_heart_rate", "hrv_sdnn"} {
		stats, err := read.SampleStats(ctx, s.d.Pool, tenantID, userID, read.StatsQuery{Type: metric, Interval: read.IntervalDay, Start: start, End: now, Location: loc, View: q.View, Policy: q.Policy})
		if err != nil {
			return wellness.Summary{}, err
		}
		if stats.Truncated {
			truncated = true
			continue
		}
		for _, b := range stats.Buckets {
			date := b.Start.In(loc).Format(time.DateOnly)
			key := metric + "/" + date
			if b.Count > 0 && !seen[key] {
				points = append(points, wellness.Point{Metric: metric, Date: date, Value: b.Avg, Source: b.Provider})
				seen[key] = true
			}
		}
	}
	q.Start = start.AddDate(0, 0, -1)
	q.End = now
	sleep, err := read.Sleep(ctx, s.d.Pool, tenantID, userID, q)
	if err != nil {
		return wellness.Summary{}, err
	}
	if sleep.NextCursor != "" {
		truncated = true
	} else {
		sessions := make([]wellness.Sleep, 0, len(sleep.Records))
		for _, v := range sleep.Records {
			sessions = append(sessions, wellness.Sleep{Start: v.BedtimeStart, End: v.BedtimeEnd, Seconds: v.TotalSleepSeconds, Source: v.Provider})
		}
		for _, p := range wellness.SleepPoints(sessions, loc, now) {
			if p.Date >= start.Format(time.DateOnly) {
				points = append(points, p)
			}
		}
	}
	q.Start = start
	logs, err := read.Nutrition(ctx, s.d.Pool, tenantID, userID, q)
	if err != nil {
		return wellness.Summary{}, err
	}
	if logs.NextCursor != "" {
		truncated = true
	} else {
		entries := make([]wellness.Nutrition, 0, len(logs.Records))
		for _, v := range logs.Records {
			source := v.Provider
			if v.Source != nil && *v.Source != "" {
				source += "/" + *v.Source
			}
			entries = append(entries, wellness.Nutrition{At: v.StartDate, Source: source, EnergyKcal: v.EnergyKcal, ProteinG: v.ProteinG})
		}
		points = append(points, wellness.NutritionPoints(entries, loc, now)...)
	}
	result, err := wellness.Build(points, now, zone, days)
	if err != nil {
		return wellness.Summary{}, err
	}
	result.Limitations = append(result.Limitations, "Sleep is the longest recorded session per local wake date, not total daily sleep. Heart rate and HRV are daily observations, not live vital signs.")
	if u.Timezone == "" {
		result.Limitations = append(result.Limitations, "No user timezone is set; calendar days use UTC.")
	}
	if truncated {
		result.Forecasts = []wellness.Forecast{}
		result.Limitations = append(result.Limitations, "Some source queries exceeded the read limit; incomplete sleep, nutrition or sample statistics were omitted and forecasts are disabled.")
	}
	return result, nil
}

func dailyWellnessPoints(rows []read.DailySummary) []wellness.Point {
	points := []wellness.Point{}
	for _, d := range rows {
		add := func(metric, field string, value *float64) {
			if value == nil {
				return
			}
			source := d.Sources[field]
			if source == "" {
				source = d.Provider
			}
			points = append(points, wellness.Point{Metric: metric, Date: d.Date, Value: *value, Source: source})
		}
		if d.StepCount != nil {
			value := float64(*d.StepCount)
			add("step_count", "step_count", &value)
		}
		add("active_energy_kcal", "active_kcal", d.ActiveKcal)
		add("resting_heart_rate", "resting_hr", d.RestingHR)
		// A provider's generic HRV average may be RMSSD: never label it SDNN.
	}
	return points
}
