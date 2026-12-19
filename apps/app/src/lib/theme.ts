import { Result } from "better-result";
import { useSyncExternalStore } from "react";

export type ThemeChoice = "system" | "light" | "dark";

export type Theme = "light" | "dark";

const STORAGE_KEY = "ray.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

const isThemeChoice = (value: unknown): value is ThemeChoice =>
  value === "system" || value === "light" || value === "dark";

function savedChoice(): ThemeChoice {
  const saved = Result.try(() => localStorage.getItem(STORAGE_KEY)).unwrapOr(null);
  return isThemeChoice(saved) ? saved : "system";
}

export function currentTheme(): Theme {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";
}

function apply(choice: ThemeChoice): void {
  const dark = choice === "dark" || (choice === "system" && window.matchMedia(DARK_QUERY).matches);
  document.documentElement.classList.toggle("dark", dark);
  listeners.forEach((listener) => listener());
}

function followSystem(): void {
  apply(savedChoice());
}

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(DARK_QUERY);
  const changed = followSystem;
  listeners.add(listener);
  media.addEventListener("change", changed);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", changed);
  };
}

function choose(next: ThemeChoice): void {
  Result.try(() => localStorage.setItem(STORAGE_KEY, next));
  apply(next);
}

export function useTheme() {
  const choice = useSyncExternalStore(subscribe, savedChoice, () => "system" as const);
  const theme = useSyncExternalStore(subscribe, currentTheme, () => "light" as const);
  return { choice, theme, choose };
}
