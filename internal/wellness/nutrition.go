// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import (
	"math"
	"time"
)

// Nutrition carries numeric diary entries only, without meal text or identifiers.
type Nutrition struct {
	At                   time.Time
	Source               string
	EnergyKcal, ProteinG *float64
}

// NutritionPoints does not claim complete intake. A day with multiple streams is
// omitted because duplicate meals cannot be resolved from numeric logs alone.
func NutritionPoints(logs []Nutrition, loc *time.Location, now time.Time) []Point {
	type day struct {
		source                string
		ambiguous             bool
		energy, protein       float64
		hasEnergy, hasProtein bool
	}
	days := map[string]*day{}
	for _, v := range logs {
		if v.At.After(now) {
			continue
		}
		date := v.At.In(loc).Format(time.DateOnly)
		d := days[date]
		if d == nil {
			d = &day{source: v.Source}
			days[date] = d
		}
		if d.source != v.Source || len(v.Source) > 128 {
			d.ambiguous = true
		}
		valid := func(p *float64, max float64) bool {
			return p != nil && !math.IsNaN(*p) && !math.IsInf(*p, 0) && *p >= 0 && *p <= max
		}
		if valid(v.EnergyKcal, 20000) {
			d.energy += *v.EnergyKcal
			d.hasEnergy = true
		}
		if valid(v.ProteinG, 1000) {
			d.protein += *v.ProteinG
			d.hasProtein = true
		}
	}
	points := []Point{}
	for date, d := range days {
		if d.ambiguous {
			continue
		}
		if d.hasEnergy && d.energy <= 20000 {
			points = append(points, Point{Metric: "logged_energy_kcal", Date: date, Value: d.energy, Source: d.source})
		}
		if d.hasProtein && d.protein <= 1000 {
			points = append(points, Point{Metric: "logged_protein_g", Date: date, Value: d.protein, Source: d.source})
		}
	}
	return points
}
