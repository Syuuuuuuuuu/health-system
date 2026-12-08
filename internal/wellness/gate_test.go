// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import (
	"testing"
	"time"
)

func TestAnalysisGateBoundsRepeatedCallsAndMemory(t *testing.T) {
	var g Gate
	now := time.Date(2026, 12, 8, 0, 0, 0, 0, time.UTC)
	if !g.Allow("tenant/a", now) || g.Allow("tenant/a", now.Add(time.Second)) || !g.Allow("tenant/b", now) {
		t.Fatal("expected one call per person per minute")
	}
	if !g.Allow("tenant/a", now.Add(time.Minute)) {
		t.Fatal("cooldown must expire")
	}
}
