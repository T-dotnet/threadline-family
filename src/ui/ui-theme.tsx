import { createContext, useContext, type ReactNode } from "react";

type UiTheme = "monitor" | "family";
const UiThemeContext = createContext<UiTheme>("monitor");

export function UiThemeProvider({ value, children }: { value: UiTheme; children: ReactNode }) {
  return <UiThemeContext.Provider value={value}>{children}</UiThemeContext.Provider>;
}

export function useUiTheme() { return useContext(UiThemeContext); }
