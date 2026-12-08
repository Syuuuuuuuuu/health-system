import { act, fireEvent, render, screen, cleanup } from "@testing-library/react";

import { LanguageControl } from "../shell/LanguageControl";
import { resolveLocale, setLocale, translate, useLocale } from "./i18n";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  act(() => { setLocale("en"); });
  window.localStorage.clear();
});

it("prefers a saved language, otherwise detects Chinese and falls back to English", () => {
  expect(resolveLocale("en", ["zh-CN"])).toBe("en");
  expect(resolveLocale("zh-CN", ["en-US"])).toBe("zh-CN");
  expect(resolveLocale(null, ["zh-TW", "en"])).toBe("zh-CN");
  expect(resolveLocale("invalid", ["fr-FR"])).toBe("en");
});

it("switches text and document language immediately and saves only the preference", () => {
  function Example() {
    useLocale();
    return <><LanguageControl /><h1>{translate("Overview")}</h1><input aria-label="draft" defaultValue="keep my input" /></>;
  }
  setLocale("en");
  render(<Example />);
  fireEvent.change(screen.getByRole("combobox", { name: "Language" }), { target: { value: "zh-CN" } });
  expect(screen.getByRole("heading", { name: "概览" })).toBeInTheDocument();
  expect(screen.getByLabelText("draft")).toHaveValue("keep my input");
  expect(document.documentElement.lang).toBe("zh-CN");
  expect(window.localStorage.getItem("ohs.console.language")).toBe("zh-CN");
  fireEvent.change(screen.getByRole("combobox", { name: "语言" }), { target: { value: "en" } });
  expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument();
});

it("interpolates values literally and falls back for unknown messages", () => {
  setLocale("zh-CN");
  expect(translate("Acting as {0}", ["<script>$&{1}</script>"])).toBe("当前操作租户：<script>$&{1}</script>");
  expect(translate("Unknown provider text")).toBe("Unknown provider text");
  setLocale("en");
  expect(translate("Acting as {0}", ["Example"])).toBe("Acting as Example");
});

it("keeps switching when browser storage is unavailable", () => {
  vi.stubGlobal("localStorage", { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
  expect(() => { setLocale("zh-CN"); }).not.toThrow();
  expect(translate("Sign in")).toBe("登录");
});
