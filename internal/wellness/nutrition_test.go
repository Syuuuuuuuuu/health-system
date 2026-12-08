// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import (
	"testing"
	"time"
)

func TestNutritionSumsOnlyRecordedValuesAndOmitsAmbiguousSources(t *testing.T) {
	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	energy, protein, zero := 400.0, 20.0, 0.0
	points := NutritionPoints([]Nutrition{{At: now, Source: "diary", EnergyKcal: &energy}, {At: now, Source: "diary", EnergyKcal: &zero, ProteinG: &protein}}, time.UTC, now)
	if len(points) != 2 {
		t.Fatal("expected recorded energy and protein")
	}
	values := map[string]float64{}
	for _, p := range points {
		values[p.Metric] = p.Value
	}
	if values["logged_energy_kcal"] != 400 || values["logged_protein_g"] != 20 {
		t.Fatal("recorded values were lost or duplicated")
	}
	points = NutritionPoints([]Nutrition{{At: now, Source: "diary", EnergyKcal: &energy}, {At: now, Source: "import", EnergyKcal: &energy}}, time.UTC, now)
	if len(points) != 0 {
		t.Fatal("potential duplicate sources must not become total intake")
	}
	points = NutritionPoints([]Nutrition{{At: now, Source: "diary", ProteinG: &zero}}, time.UTC, now)
	if len(points) != 1 || points[0].Metric != "logged_protein_g" || points[0].Value != 0 {
		t.Fatal("missing energy must not become zero")
	}
}
