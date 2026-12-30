"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type ThemeMode = "light" | "dark";
export type ThemePreference = "system" | "light" | "dark";

interface ThemeContextValue {
  /** Resolved active theme ("light" | "dark") */
  theme: ThemeMode;
  /** User-chosen preference ("system" | "light" | "dark") */
  preference: ThemePreference;
  setTheme: (mode: ThemePreference) => void;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  preference: "dark",
  setTheme: () => {},
  setPreference: () => {},
  toggleTheme: () => {},
});

const STORAGE_KEY = "tasktracker-theme";

function resolveSystemTheme(): ThemeMode {
  if (typeof window === "undefined" || !window.matchMedia) return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function resolveTheme(pref: ThemePreference): ThemeMode {
  return pref === "system" ? resolveSystemTheme() : pref;
}

function applyThemeClass(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (mode === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>("dark");
  const [theme, setThemeState] = useState<ThemeMode>("dark");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const nextPref: ThemePreference =
        saved === "light" || saved === "dark" || saved === "system"
          ? saved
          : "dark";
      const nextResolved = resolveTheme(nextPref);
      setPreferenceState(nextPref);
      setThemeState(nextResolved);
      applyThemeClass(nextResolved);
    } catch {
      applyThemeClass("dark");
    }
  }, []);

  useEffect(() => {
    if (preference !== "system" || typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      const next = mq.matches ? "dark" : "light";
      setThemeState(next);
      applyThemeClass(next);
    };
    handleChange();
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, [preference]);

  const setPreference = useCallback((pref: ThemePreference) => {
    const resolved = resolveTheme(pref);
    setPreferenceState(pref);
    setThemeState(resolved);
    applyThemeClass(resolved);
    try {
      localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setPreference(theme === "dark" ? "light" : "dark");
  }, [theme, setPreference]);

  const value = useMemo(
    () => ({
      theme,
      preference,
      setTheme: setPreference,
      setPreference,
      toggleTheme,
    }),
    [theme, preference, setPreference, toggleTheme]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
