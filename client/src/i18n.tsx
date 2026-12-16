import { createContext, useContext, useEffect, useMemo, useState } from "react";

type Language = "en" | "ar";

type Dictionary = Record<string, Record<Language, string>>;

const dict: Dictionary = {
  nav_quran: { en: "Quran", ar: "القرآن" },
  nav_memorize: { en: "Memorize", ar: "حفظ" },
  nav_surahs: { en: "Surahs", ar: "السور" },
  nav_books: { en: "Books", ar: "الكتب" },
  nav_stories: { en: "Stories", ar: "قصص" },
  nav_fiqh: { en: "Fiqh", ar: "فقه" },
  nav_kids: { en: "Kids", ar: "الأطفال" },
  nav_hadith: { en: "Hadith", ar: "الحديث" },
  nav_learning_paths: { en: "Learning Paths", ar: "مسارات التعلم" },
  nav_lectures: { en: "Lectures", ar: "محاضرات" },
  lang_label: { en: "Language", ar: "اللغة" },
  text_size: { en: "Text Size", ar: "حجم النص" },
  size_small: { en: "Small", ar: "صغير" },
  size_medium: { en: "Medium", ar: "متوسط" },
  size_large: { en: "Large", ar: "كبير" },
};

interface I18nContextValue {
  lang: Language;
  setLang: (l: Language) => void;
  t: (key: keyof typeof dict) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("lang") : null;
    return (saved === "ar" ? "ar" : "en");
  });

  useEffect(() => {
    try { localStorage.setItem("lang", lang); } catch {}
    if (typeof document !== "undefined") {
      document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
      document.documentElement.lang = lang === "ar" ? "ar" : "en";
    }
  }, [lang]);

  const setLang = (l: Language) => setLangState(l);

  const t = useMemo(() => {
    return (key: keyof typeof dict) => dict[key]?.[lang] ?? key;
  }, [lang]);

  const value: I18nContextValue = { lang, setLang, t };
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("I18nProvider missing");
  return ctx;
}
