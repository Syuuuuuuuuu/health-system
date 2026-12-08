-- SPDX-License-Identifier: AGPL-3.0-only
-- Credentials only; no health observations or model reports are stored here.
CREATE TABLE ohs_core.wellness_ai (
    tenant_id uuid PRIMARY KEY REFERENCES ohs_core.tenants(id) ON DELETE CASCADE,
    provider text NOT NULL CHECK (provider = 'openai'),
    model text NOT NULL CHECK (char_length(model) BETWEEN 1 AND 128),
    ai_key_sealed bytea NOT NULL,
    enabled boolean NOT NULL DEFAULT false,
    revision uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
