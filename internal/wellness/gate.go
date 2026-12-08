// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import (
	"sync"
	"time"
)

// Gate limits explicitly requested analyses to one per person per minute per
// process. It is not a tenant billing budget or a cross-replica rate limiter.
type Gate struct {
	mu   sync.Mutex
	last map[string]time.Time
}

func (g *Gate) Allow(person string, now time.Time) bool {
	g.mu.Lock()
	defer g.mu.Unlock()
	if g.last == nil {
		g.last = map[string]time.Time{}
	}
	for key, at := range g.last {
		if !now.Before(at.Add(time.Minute)) {
			delete(g.last, key)
		}
	}
	if _, ok := g.last[person]; ok || len(g.last) >= 1024 {
		return false
	}
	g.last[person] = now
	return true
}

// ConfigAAD binds a stored model credential to its tenant and purpose.
func ConfigAAD(tenant string) []byte { return []byte("wellness-ai|" + tenant) }
