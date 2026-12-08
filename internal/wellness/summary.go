// SPDX-License-Identifier: AGPL-3.0-only

// Package wellness builds bounded, evidence-based wellness summaries. It does
// not diagnose disease or implement a medical monitoring or prediction device.
package wellness

import (
	"errors"
	"math"
	"slices"
	"time"
	_ "time/tzdata"
)

// Point is a canonical, already merged daily observation, never an imputed value.
type Point struct {
	Metric string  `json:"metric"`
	Date   string  `json:"date"`
	Value  float64 `json:"value"`
	Source string  `json:"source"`
}

type Metric struct {
	Name          string   `json:"name"`
	Unit          string   `json:"unit"`
	Days          int      `json:"days"`
	Coverage      float64  `json:"coverage"`
	LatestDate    string   `json:"latest_date"`
	LatestValue   *float64 `json:"latest_value"`
	RecentMean    *float64 `json:"recent_mean"`
	PreviousMean  *float64 `json:"previous_mean"`
	ChangePercent *float64 `json:"change_percent"`
	Trend         string   `json:"trend"`
	Points        []Point  `json:"points"`
}

type Estimate struct {
	Date  string  `json:"date"`
	Value float64 `json:"value"`
	Lower float64 `json:"lower"`
	Upper float64 `json:"upper"`
}

type Forecast struct {
	Metric string     `json:"metric"`
	Status string     `json:"status"`
	Method string     `json:"method"`
	Points []Estimate `json:"points"`
}

type Summary struct {
	GeneratedAt time.Time  `json:"generated_at"`
	Timezone    string     `json:"timezone"`
	Start       string     `json:"start"`
	End         string     `json:"end"`
	Metrics     []Metric   `json:"metrics"`
	Forecasts   []Forecast `json:"forecasts"`
	Limitations []string   `json:"limitations"`
}

var definitions = []struct {
	name, unit string
	max        float64
}{
	{"step_count", "count", 200000},
	{"active_energy_kcal", "kcal", 20000},
	{"sleep_hours", "h", 24},
	{"resting_heart_rate", "bpm", 300},
	{"hrv_sdnn", "ms", 3000},
	{"logged_energy_kcal", "kcal", 20000},
	{"logged_protein_g", "g", 1000},
}

var ErrInput = errors.New("wellness: invalid or duplicate daily observations")

// Build summarizes 7 or 30 local calendar days. Today remains visible but is
// excluded from week-on-week comparisons and the activity extrapolation.
func Build(points []Point, now time.Time, timezone string, days int) (Summary, error) {
	loc, err := time.LoadLocation(timezone)
	if err != nil || (days != 7 && days != 30) || len(points) > days*len(definitions) {
		return Summary{}, ErrInput
	}
	local := now.In(loc)
	today := time.Date(local.Year(), local.Month(), local.Day(), 0, 0, 0, 0, loc)
	start := today.AddDate(0, 0, 1-days).Format(time.DateOnly)
	last := today.Format(time.DateOnly)
	s := Summary{GeneratedAt: now.UTC(), Timezone: timezone, Start: start, End: today.AddDate(0, 0, 1).Format(time.DateOnly), Metrics: []Metric{}, Forecasts: []Forecast{}, Limitations: []string{
		"Wellness information only; not a medical device, diagnosis, or emergency monitor.",
		"Today may be incomplete. Missing readings are not zero. Update frequency depends on the source.",
		"Activity estimates are exploratory linear extrapolations with heuristic ranges, not calibrated probabilities or disease predictions.",
		"Nutrition values cover recorded entries only, not complete daily intake. Days with multiple nutrition streams are omitted to avoid double counting; missing or invalid nutrients are omitted. Dietary adequacy and individual meal plans cannot be inferred from these records.",
	}}
	grouped := map[string][]Point{}
	seen := map[string]bool{}
	for _, p := range points {
		i := slices.IndexFunc(definitions, func(d struct {
			name, unit string
			max        float64
		}) bool {
			return d.name == p.Metric
		})
		_, dateErr := time.Parse(time.DateOnly, p.Date)
		if i < 0 || dateErr != nil || p.Date > last || math.IsNaN(p.Value) || math.IsInf(p.Value, 0) || p.Value < 0 || p.Value > definitions[i].max || len(p.Source) > 128 {
			return Summary{}, ErrInput
		}
		if p.Date < start {
			continue
		}
		key := p.Metric + "/" + p.Date
		if seen[key] {
			return Summary{}, ErrInput
		}
		seen[key] = true
		grouped[p.Metric] = append(grouped[p.Metric], p)
	}
	for _, d := range definitions {
		ps := grouped[d.name]
		if ps == nil {
			ps = []Point{}
		}
		slices.SortFunc(ps, func(a, b Point) int {
			if a.Date < b.Date {
				return -1
			}
			if a.Date > b.Date {
				return 1
			}
			return 0
		})
		m := Metric{Name: d.name, Unit: d.unit, Days: len(ps), Coverage: float64(len(ps)) / float64(days), Trend: "insufficient_data", Points: ps}
		if len(ps) > 0 {
			p := ps[len(ps)-1]
			m.LatestDate = p.Date
			m.LatestValue = &p.Value
		}
		m.RecentMean = average(ps, today.AddDate(0, 0, -7).Format(time.DateOnly), last)
		m.PreviousMean = average(ps, today.AddDate(0, 0, -14).Format(time.DateOnly), today.AddDate(0, 0, -7).Format(time.DateOnly))
		if m.RecentMean != nil && m.PreviousMean != nil && *m.PreviousMean != 0 {
			change := (*m.RecentMean - *m.PreviousMean) / *m.PreviousMean * 100
			m.ChangePercent = &change
			m.Trend = "stable"
			if change > 5 {
				m.Trend = "up"
			}
			if change < -5 {
				m.Trend = "down"
			}
		}
		s.Metrics = append(s.Metrics, m)
		if d.name == "step_count" {
			if f := forecastSteps(ps, today); f != nil {
				s.Forecasts = append(s.Forecasts, *f)
			}
		}
	}
	return s, nil
}

func average(ps []Point, start, end string) *float64 {
	var total float64
	n := 0
	for _, p := range ps {
		if p.Date >= start && p.Date < end {
			total += p.Value
			n++
		}
	}
	if n < 3 {
		return nil
	}
	x := total / float64(n)
	return &x
}

func forecastSteps(ps []Point, today time.Time) *Forecast {
	byDate := map[string]float64{}
	for _, p := range ps {
		byDate[p.Date] = p.Value
	}
	values := make([]float64, 14)
	var sum float64
	for i := range values {
		y, ok := byDate[today.AddDate(0, 0, i-14).Format(time.DateOnly)]
		if !ok {
			return nil
		}
		values[i] = y
		sum += y
	}
	mean := sum / 14
	var numerator, denominator float64
	for i, y := range values {
		x := float64(i) - 6.5
		numerator += x * (y - mean)
		denominator += x * x
	}
	slope := numerator / denominator
	var residual float64
	for i, y := range values {
		residual += math.Pow(y-(mean+slope*(float64(i)-6.5)), 2)
	}
	spread := 2 * math.Sqrt(residual/12)
	f := &Forecast{Metric: "step_count", Status: "exploratory", Method: "linear_14_complete_days_heuristic_range", Points: []Estimate{}}
	for i := 0; i < 3; i++ {
		x := math.Max(0, math.Min(200000, mean+slope*(float64(14+i)-6.5)))
		width := math.Max(spread, math.Max(500, x*.2)) * float64(i+1)
		f.Points = append(f.Points, Estimate{Date: today.AddDate(0, 0, i).Format(time.DateOnly), Value: x, Lower: math.Max(0, x-width), Upper: math.Min(200000, x+width)})
	}
	return f
}
