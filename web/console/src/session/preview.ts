import type { ConsoleSession } from "../api/types";

/** Local-only switch for inspecting the console shell without a running API. */
export function isPreviewMode(
  search = typeof window === "undefined" ? "" : window.location.search,
  dev = import.meta.env.DEV,
  hostname = typeof window === "undefined" ? "" : window.location.hostname,
): boolean {
  return dev && ["localhost", "127.0.0.1", "[::1]"].includes(hostname) && new URLSearchParams(search).get("preview") === "1";
}

/** Synthetic session used only by the explicit local preview URL. */
export const PREVIEW_SESSION: ConsoleSession = {
  csrf_token: "preview-only",
  tenant: { id: "11111111-1111-4111-8111-111111111111", name: "Preview workspace", admin: true },
  acting_tenant: { id: "11111111-1111-4111-8111-111111111111", name: "Preview workspace", admin: true },
  key_prefix: "preview",
  key_scopes: ["*"],
  read_only: true,
  expires_at: "2099-01-01T00:00:00Z",
};
