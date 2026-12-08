import { useSyncExternalStore } from "react";

import zh from "./zh-CN.json";
import { readPref, writePref } from "./prefs";

export type Locale = "en" | "zh-CN";

export function resolveLocale(saved: string | null, languages: readonly string[]): Locale {
  if (saved === "en" || saved === "zh-CN") return saved;
  return languages[0]?.toLowerCase().startsWith("zh") ? "zh-CN" : "en";
}

let locale = resolveLocale(readPref("language"), typeof navigator === "undefined" ? [] : navigator.languages);
const listeners = new Set<() => void>();
const messages: Readonly<Record<string, string>> = zh;

export function getLocale(): Locale {
  return locale;
}

export function applyLocale(): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.title = translate("Open Health Sync console");
}

function updateLocale(next: Locale): void {
  if (locale === next) { applyLocale(); return; }
  locale = next;
  applyLocale();
  listeners.forEach((listener) => { listener(); });
}

export function setLocale(next: string): void {
  if (next !== "en" && next !== "zh-CN") return;
  writePref("language", next);
  updateLocale(next);
}

function onStorage(event: StorageEvent): void {
  if (event.key === "ohs.console.language" || event.key === null) {
    updateLocale(resolveLocale(readPref("language"), navigator.languages));
  }
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** Subscribe without remounting forms or discarding the current session. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, () => "en");
}

/** Only UI messages opt in; identifiers, API values and user content stay intact. */
export function translate(message: string | null | undefined, values: readonly (string | number | boolean | null | undefined)[] = []): string {
  const source = message ?? "";
  const text = locale === "zh-CN" && Object.hasOwn(messages, source) ? (messages[source] ?? source) : source;
  return text.replace(/\{(\d+)\}/g, (placeholder: string, index: string) => {
    const value = values[Number(index)];
    return value === undefined ? placeholder : String(value);
  });
}
