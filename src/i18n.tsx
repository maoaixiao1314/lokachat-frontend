/**
 * Two languages. The twin follows the browser language on a first visit. Text is written in place as tr("中文", "English") so each
 * string and its translation sit side by side; there is no key table to keep in sync.
 *
 * The choice is kept in localStorage. Switching re-renders from the root (LangRoot), so state
 * already on screen -- a conversation, a selected node -- survives the switch.
 */
import React, { useSyncExternalStore } from "react";

export type Lang = "en" | "zh";

const KEY = "loka.lang";

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "en" || saved === "zh") return saved;
  } catch {
    /* A blocked storage area still defaults cleanly to English. */
  }
  return "en";
}

let current: Lang = initial();
const listeners = new Set<() => void>();

function apply(lang: Lang) {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
}
apply(current);

export function lang(): Lang {
  return current;
}

export function setLang(next: Lang) {
  if (next === current) return;
  current = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* the switch still works for this visit */
  }
  apply(next);
  listeners.forEach((fn) => fn());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
  );
}

/** The string for the current language. */
export function tr(zh: string, en: string): string {
  return current === "zh" ? zh : en;
}

/**
 * A lookup table whose values follow the current language: bi({ person: ["人", "Person"] })
 * reads like a plain Record<string, string> at every call site.
 */
export function bi<K extends string>(table: Record<K, [string, string]>): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const key of Object.keys(table) as K[]) {
    Object.defineProperty(out, key, {
      enumerable: true,
      get: () => tr(table[key][0], table[key][1]),
    });
  }
  return out;
}

/** Dates in the current language. */
export function dateLocale(): string {
  return current === "zh" ? "zh-CN" : "en-US";
}

/** Re-renders everything under it when the language changes. */
export function LangRoot({ children }: { children: () => React.ReactNode }) {
  useLang();
  return <>{children()}</>;
}

export function LangSwitch({ className = "" }: { className?: string }) {
  const l = useLang();
  return (
    <button
      type="button"
      className={`lang-switch ${className}`.trim()}
      onClick={() => setLang(l === "en" ? "zh" : "en")}
      aria-label={l === "en" ? "切换到中文" : "Switch to English"}
      title={l === "en" ? "切换到中文" : "Switch to English"}
    >
      {l === "en" ? "中文" : "EN"}
    </button>
  );
}
