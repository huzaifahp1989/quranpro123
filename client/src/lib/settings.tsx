import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type ReaderBg = "default" | "sepia" | "night";

export interface AppSettings {
  theme: "light" | "dark";
  readerBg: ReaderBg;
  arabicFontScale: number; // 0.8 - 2.0
  translationFontScale: number; // 0.8 - 1.6
  lineHeight: number; // 1.8 - 3.5 (Arabic verse line height)
  showUrdu: boolean;
  showEnglish: boolean;
  // Colour-code the Arabic text with its tajweed rules (alquran.cloud edition).
  showTajweed: boolean;
  // Group the reader by printed Madani Mushaf page.
  mushafMode: boolean;
  defaultReciter: string;
  defaultTafsir: string;
  autoScrollToPlaying: boolean;
  dailyGoal: number; // ayahs per day
  // QuranEnc translation edition ("" keeps the default Sahih + Jalandhry view).
  quranEncTranslation: string;
}

export const defaultSettings: AppSettings = {
  theme: "dark",
  readerBg: "default",
  arabicFontScale: 1,
  translationFontScale: 1,
  lineHeight: 2.5,
  showUrdu: true,
  showEnglish: true,
  showTajweed: false,
  mushafMode: false,
  defaultReciter: "ar.alafasy",
  defaultTafsir: "en-tafisr-ibn-kathir",
  autoScrollToPlaying: true,
  dailyGoal: 10,
  quranEncTranslation: "",
};

const STORAGE_KEY = "appSettings";

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Preserve an existing theme choice made before settings existed
      const legacyTheme = localStorage.getItem("theme");
      if (legacyTheme === "dark" || legacyTheme === "light") {
        return { ...defaultSettings, theme: legacyTheme };
      }
      return defaultSettings;
    }
    const parsed = JSON.parse(raw);
    return { ...defaultSettings, ...parsed } as AppSettings;
  } catch {
    return defaultSettings;
  }
}

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
  toggleTheme: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  // Persist + apply theme classes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      // keep legacy key in sync for components that still read it
      localStorage.setItem("theme", settings.theme);
    } catch {}
    const root = document.documentElement;
    root.classList.toggle("dark", settings.theme === "dark");
  }, [settings]);

  const value = useMemo<SettingsContextValue>(() => {
    const updateSettings = (patch: Partial<AppSettings>) =>
      setSettings((prev) => ({ ...prev, ...patch }));
    const resetSettings = () => setSettings({ ...defaultSettings });
    const toggleTheme = () =>
      setSettings((prev) => ({ ...prev, theme: prev.theme === "dark" ? "light" : "dark" }));
    return { settings, updateSettings, resetSettings, toggleTheme };
  }, [settings]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("SettingsProvider missing");
  return ctx;
}

// Returns className to apply a reading background to a container
export function readerBgClass(bg: ReaderBg): string {
  switch (bg) {
    case "sepia":
      return "bg-[#f6ecd9] dark:bg-[#2a2318]";
    case "night":
      return "bg-[#0b1a3a] text-slate-100 dark:bg-[#070d1c]";
    default:
      return "bg-background";
  }
}
