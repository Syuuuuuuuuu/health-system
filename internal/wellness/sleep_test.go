// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import (
	"testing"
	"time"
)

func TestSleepUsesWakeDayAndLongestSessionNotOverlappingSources(t *testing.T) {
	start := time.Date(2026, 12, 1, 14, 0, 0, 0, time.UTC)
	end := start.Add(8 * time.Hour)
	seconds := 7 * 3600
	points := SleepPoints([]Sleep{{Start: start, End: &end, Seconds: &seconds, Source: "watch"}, {Start: start, End: &end, Seconds: &seconds, Source: "phone"}}, time.FixedZone("test", 8*3600), end.Add(time.Hour))
	if len(points) != 1 || points[0].Date != "2026-12-02" || points[0].Value != 7 {
		t.Fatalf("expected one seven-hour main sleep on local wake date")
	}
}

func TestSleepDoesNotInferMissingOrFutureDuration(t *testing.T) {
	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	later := now.Add(time.Hour)
	seconds := 3600
	points := SleepPoints([]Sleep{{Start: now.Add(-time.Hour), End: &now}, {Start: now, End: &later, Seconds: &seconds}}, time.UTC, now)
	if len(points) != 0 {
		t.Fatal("missing and future sleep must not become observations")
	}
}
