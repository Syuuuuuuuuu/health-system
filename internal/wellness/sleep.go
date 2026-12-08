// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import "time"

// Sleep is a merged session with a provider-reported duration, not time in bed.
type Sleep struct {
	Start   time.Time
	End     *time.Time
	Seconds *int
	Source  string
}

// SleepPoints selects the longest recorded sleep per local wake date. It does
// not add overlapping sessions or claim to measure a complete day's sleep.
func SleepPoints(sessions []Sleep, loc *time.Location, now time.Time) []Point {
	byDay := map[string]Point{}
	for _, s := range sessions {
		if s.End == nil || s.Seconds == nil || s.End.After(now) || !s.End.After(s.Start) || *s.Seconds < 0 || *s.Seconds > 86400 || float64(*s.Seconds) > s.End.Sub(s.Start).Seconds() {
			continue
		}
		day := s.End.In(loc).Format(time.DateOnly)
		p := Point{Metric: "sleep_hours", Date: day, Value: float64(*s.Seconds) / 3600, Source: s.Source}
		old, ok := byDay[day]
		if !ok || p.Value > old.Value || (p.Value == old.Value && p.Source < old.Source) {
			byDay[day] = p
		}
	}
	points := make([]Point, 0, len(byDay))
	for _, p := range byDay {
		points = append(points, p)
	}
	return points
}
