import { describe, expect, test } from "vitest";

import { isPreviewMode } from "./preview";

describe("local preview mode", () => {
  test("only enables itself for the explicit development preview query", () => {
    expect(isPreviewMode("?preview=1", true)).toBe(true);
    expect(isPreviewMode("?preview=0", true)).toBe(false);
    expect(isPreviewMode("?preview=1", false)).toBe(false);
  });

  test("does not enable a development preview on a non-local hostname", () => {
    expect(isPreviewMode("?preview=1", true, "example.com")).toBe(false);
    expect(isPreviewMode("?preview=1", true, "127.0.0.1")).toBe(true);
    expect(isPreviewMode("?preview=1", true, "[::1]")).toBe(true);
  });
});
