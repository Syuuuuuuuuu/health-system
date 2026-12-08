// SPDX-License-Identifier: AGPL-3.0-only

package wellness

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func analysisEvidence(t *testing.T) Summary {
	t.Helper()
	now := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	s, err := Build([]Point{{Metric: "step_count", Date: "2026-12-05", Value: 1000, Source: "private source name"}, {Metric: "step_count", Date: "2026-12-06", Value: 1100}, {Metric: "step_count", Date: "2026-12-07", Value: 1200}}, now, "UTC", 30)
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func TestAnalysisRequiresConsentAndEvidenceBeforeSending(t *testing.T) {
	calls := 0
	client := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) { calls++; return nil, nil })}
	cfg := AIConfig{Provider: "openai", Model: "test-model", APIKey: "synthetic-key"}
	for _, v := range []struct {
		s       Summary
		consent bool
	}{{analysisEvidence(t), false}, {Summary{}, true}} {
		if _, err := Analyze(context.Background(), client, cfg, v.s, v.consent); err == nil {
			t.Fatal("unconsented or empty data must not be sent")
		}
	}
	if calls != 0 {
		t.Fatal("refused requests reached the provider")
	}
}

func TestAnalysisSendsMinimizedSummaryAndDoesNotStoreAtProvider(t *testing.T) {
	client := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
		if r.URL.String() != "https://api.openai.com/v1/chat/completions" || r.Header.Get("Authorization") != "Bearer synthetic-key" {
			t.Fatal("unexpected destination or authorization")
		}
		body, _ := io.ReadAll(r.Body)
		var payload map[string]any
		if json.Unmarshal(body, &payload) != nil || payload["store"] != false {
			t.Fatal("storage must be disabled explicitly")
		}
		if strings.Contains(string(body), "private source name") {
			t.Fatal("source identifiers must not be shared")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"choices":[{"finish_reason":"stop","message":{"content":"Test wellness summary"}}]}`)), Header: make(http.Header)}, nil
	})}
	r, err := Analyze(context.Background(), client, AIConfig{Provider: "openai", Model: "test-model", APIKey: "synthetic-key"}, analysisEvidence(t), true)
	if err != nil || r.Text != "Test wellness summary" {
		t.Fatal("complete response was not returned")
	}
}

func TestAnalysisRefusesTruncatedUnsafeAndErrorResponses(t *testing.T) {
	for _, body := range []string{`{"choices":[{"finish_reason":"length","message":{"content":"partial"}}]}`, `{"choices":[{"finish_reason":"stop","message":{"refusal":"refused","content":"ignored"}}]}`, `{"error":"synthetic-secret"}`, strings.Repeat("x", 65537)} {
		client := &http.Client{Transport: roundTripFunc(func(r *http.Request) (*http.Response, error) {
			return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
		})}
		_, err := Analyze(context.Background(), client, AIConfig{Provider: "openai", Model: "test-model", APIKey: "synthetic-key"}, analysisEvidence(t), true)
		if err == nil || strings.Contains(err.Error(), "synthetic-secret") {
			t.Fatal("invalid output must be rejected without leaking response data")
		}
	}
}
