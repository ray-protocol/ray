import { panic } from "better-result";
import { createContext, use } from "react";
import type { ReactNode } from "react";
import { useTheme } from "@/lib/theme";

type ThemeState = ReturnType<typeof useTheme>;

const ThemeContext = createContext<ThemeState | undefined>(undefined);

export function ThemeProvider({ children }: { readonly children: ReactNode }) {
  return <ThemeContext value={useTheme()}>{children}</ThemeContext>;
}

export function useThemeState(): ThemeState {
  return use(ThemeContext) ?? panic("useThemeState runs only inside ThemeProvider");
}
