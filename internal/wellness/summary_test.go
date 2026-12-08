// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import (
	"math"
	"testing"
	"time"
)

func TestSummaryKeepsZeroButDoesNotInventMissingDays(t *testing.T) {
	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	s, err := Build([]Point{{Metric: "step_count", Date: "2026-12-07", Value: 0, Source: "apple_health"}}, now, "Asia/Shanghai", 7)
	if err != nil {
		t.Fatal(err)
	}
	m := s.Metrics[0]
	if m.Days != 1 || m.LatestValue == nil || *m.LatestValue != 0 || m.Coverage != 1.0/7 || m.ChangePercent != nil || m.Trend != "insufficient_data" {
		t.Fatal("zero, missing data, or insufficient baseline was misrepresented")
	}
	if len(m.Points) != 1 || len(s.Forecasts) != 0 {
		t.Fatal("missing days must not become invented measurements")
	}
}

func TestSummaryUsesCalendarDaysAndExcludesTodayFromComparison(t *testing.T) {
	now := time.Date(2026, 12, 8, 23, 30, 0, 0, time.UTC) // December 9 in Shanghai.
	points := []Point{{Metric: "step_count", Date: "2026-12-09", Value: 1}}
	for day := 1; day <= 14; day++ {
		value := 2000.0
		if day > 7 {
			value = 1000
		}
		points = append(points, Point{Metric: "step_count", Date: now.In(mustZone(t, "Asia/Shanghai")).AddDate(0, 0, -day).Format(time.DateOnly), Value: value})
	}
	s, err := Build(points, now, "Asia/Shanghai", 30)
	if err != nil {
		t.Fatal(err)
	}
	m := s.Metrics[0]
	if s.End != "2026-12-10" || m.RecentMean == nil || *m.RecentMean != 2000 || m.PreviousMean == nil || *m.PreviousMean != 1000 || m.ChangePercent == nil || *m.ChangePercent != 100 {
		t.Fatal("comparison must use the previous two completed local weeks")
	}
	if m.LatestDate != "2026-12-09" {
		t.Fatal("today's partial observation must remain visible")
	}
}

func TestForecastIsOnlyExploratoryActivityWithFreshCompleteHistory(t *testing.T) {
	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	var points []Point
	for i := 14; i >= 1; i-- {
		points = append(points, Point{Metric: "step_count", Date: now.AddDate(0, 0, -i).Format(time.DateOnly), Value: float64(1500 - i*10)})
		points = append(points, Point{Metric: "resting_heart_rate", Date: now.AddDate(0, 0, -i).Format(time.DateOnly), Value: 65})
	}
	s, err := Build(points, now, "UTC", 30)
	if err != nil {
		t.Fatal(err)
	}
	if len(s.Forecasts) != 1 || s.Forecasts[0].Metric != "step_count" || s.Forecasts[0].Status != "exploratory" || len(s.Forecasts[0].Points) != 3 {
		t.Fatal("must not forecast disease or physiological measurements")
	}
	if math.Abs(s.Forecasts[0].Points[0].Value-1500) > .001 {
		t.Fatal("unexpected activity extrapolation")
	}
	stale, err := Build(points, now.AddDate(0, 0, 3), "UTC", 30)
	if err != nil || len(stale.Forecasts) != 0 {
		t.Fatal("stale history must not produce a forecast")
	}
}

func TestSummaryRejectsAmbiguousOrInvalidMeasurements(t *testing.T) {
	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	for _, points := range [][]Point{
		{{Metric: "step_count", Date: "2026-12-07", Value: math.NaN()}},
		{{Metric: "step_count", Date: "2026-12-07", Value: -1}},
		{{Metric: "step_count", Date: "2026-12-09", Value: 10}},
		{{Metric: "unknown", Date: "2026-12-07", Value: 1}},
		{{Metric: "step_count", Date: "2026-12-07", Value: 10}, {Metric: "step_count", Date: "2026-12-07", Value: 20}},
	} {
		if _, err := Build(points, now, "UTC", 30); err == nil {
			t.Fatal("unsafe input accepted")
		}
	}
	if _, err := Build(nil, now, "invalid/zone", 30); err == nil {
		t.Fatal("invalid timezone accepted")
	}
	if _, err := Build(nil, now, "UTC", 3650); err == nil {
		t.Fatal("unbounded window accepted")
	}
}

func mustZone(t *testing.T, name string) *time.Location {
	t.Helper()
	zone, err := time.LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return zone
}
