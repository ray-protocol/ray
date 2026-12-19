import { Result } from "better-result";
import { useCallback, useEffect, useState } from "react";

export type ThemeChoice = "system" | "light" | "dark";

export type Theme = "light" | "dark";

const STORAGE_KEY = "ray.theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

const isThemeChoice = (value: unknown): value is ThemeChoice =>
  value === "system" || value === "light" || value === "dark";

function savedChoice(): ThemeChoice {
  const saved = Result.try(() => localStorage.getItem(STORAGE_KEY)).unwrapOr(null);
  return isThemeChoice(saved) ? saved : "system";
}

function systemTheme(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

export function currentTheme(): Theme {
  return typeof document !== "undefined" && document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";
}

function apply(choice: ThemeChoice): Theme {
  const theme = choice === "system" ? systemTheme() : choice;
  document.documentElement.classList.toggle("dark", theme === "dark");
  return theme;
}

export function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>(savedChoice);
  const [theme, setTheme] = useState<Theme>(currentTheme);

  useEffect(() => {
    if (choice !== "system") {
      return undefined;
    }
    const media = window.matchMedia(DARK_QUERY);
    const changed = () => setTheme(apply("system"));
    media.addEventListener("change", changed);
    return () => media.removeEventListener("change", changed);
  }, [choice]);

  const choose = useCallback((next: ThemeChoice) => {
    Result.try(() => localStorage.setItem(STORAGE_KEY, next));
    setChoice(next);
    setTheme(apply(next));
  }, []);

  return { choice, theme, choose };
}
