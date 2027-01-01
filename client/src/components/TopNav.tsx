import { useState } from "react";
import {
  BookOpen,
  Bookmark,
  Brain,
  GraduationCap,
  Headphones,
  History,
  Languages,
  Layers,
  Library,
  Menu as MenuIcon,
  Mic2,
  Moon,
  Scroll,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Sun,
  Target,
  Baby,
  BookKey,
  Video,
  CloudDownload,
  ChevronRight,
  Users,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

interface TopNavProps {
  title: string;
  subtitle?: string;
  theme: 'light' | 'dark';
  onThemeToggle: () => void;
  pageIcon?: 'quran' | 'kids' | 'hadith' | 'fiqh' | 'surahs' | 'stories' | 'memorize' | 'audio' | 'reciters' | 'bookmarks' | 'juz' | 'translations' | 'history' | 'goals' | 'reminders' | 'assistant' | 'about';
}

const primaryNav = [
  { name: "Home", href: "/" },
  { name: "Read Quran", href: "/read" },
  { name: "Listen", href: "/listen" },
  { name: "Surahs", href: "/surahs" },
  { name: "Reciters", href: "/reciters" },
  { name: "Bookmarks", href: "/bookmarks" },
];

const moreNav = [
  { name: "Listen & Follow", href: "/listen-sync", icon: Headphones, description: "Follow the recitation ayah by ayah with the Quran text" },
  { name: "Offline Downloads", href: "/offline", icon: CloudDownload, description: "Save the full Quran for offline reading & listening" },
  { name: "30 Juz", href: "/juz", icon: Layers, description: "Browse the Quran by its 30 parts" },
  { name: "Translations", href: "/translations", icon: Languages, description: "Explore Quran translations" },
  { name: "Reading Goals", href: "/goals", icon: Target, description: "Track your goals and completion" },
  { name: "Reading History", href: "/history", icon: History, description: "Your recent reading activity" },
  { name: "Reminders", href: "/reminders", icon: Sparkles, description: "Daily Quranic reminders" },
  { name: "Memorize", href: "/memorize", icon: Brain, description: "Practice and strengthen your hifz" },
  { name: "Hifz Planner", href: "/hifz", icon: Target, description: "Plan and review your memorisation" },
  { name: "Notes", href: "/notes", icon: StickyNote, description: "Your ayah notes and reflections" },
  { name: "Quranic Stories", href: "/stories", icon: Scroll, description: "Stories of the prophets" },
  { name: "Kids Learning", href: "/kids", icon: Baby, description: "Playful Quran learning for children" },
  { name: "Hadith", href: "/hadith", icon: BookOpen, description: "Authentic hadith collections" },
  { name: "AI Assistant", href: "/assistant", icon: Sparkles, description: "Ask questions about the Quran and Hadith" },
  { name: "Fiqh & Laws", href: "/fiqh", icon: BookKey, description: "Islamic rulings and guidance" },
  { name: "Books", href: "/books", icon: Library, description: "Islamic library" },
  { name: "Learning Paths", href: "/paths", icon: GraduationCap, description: "Guided study journeys" },
  { name: "Learning Center", href: "/learn", icon: GraduationCap, description: "Games, vocabulary, tajweed & daily challenges" },
  { name: "Lectures", href: "/lectures", icon: Video, description: "Watch and learn" },
  { name: "Dictionary", href: "/dictionary", icon: Search, description: "Quranic word meanings" },
  { name: "Parental Controls", href: "/parental", icon: ShieldCheck, description: "Keep young readers safe" },
  { name: "About Us", href: "/about", icon: Users, description: "Why Quran Pro exists and how it helps you" },
];

const pageIconMap: Record<string, React.ReactNode> = {
  quran: <BookOpen className="h-5 w-5 text-white" />,
  kids: <GraduationCap className="h-5 w-5 text-white" />,
  hadith: <BookOpen className="h-5 w-5 text-white" />,
  fiqh: <BookKey className="h-5 w-5 text-white" />,
  surahs: <Layers className="h-5 w-5 text-white" />,
  stories: <Scroll className="h-5 w-5 text-white" />,
  memorize: <Brain className="h-5 w-5 text-white" />,
  audio: <Headphones className="h-5 w-5 text-white" />,
  reciters: <Mic2 className="h-5 w-5 text-white" />,
  bookmarks: <Bookmark className="h-5 w-5 text-white" />,
  juz: <Layers className="h-5 w-5 text-white" />,
  translations: <Languages className="h-5 w-5 text-white" />,
  history: <History className="h-5 w-5 text-white" />,
  goals: <Target className="h-5 w-5 text-white" />,
  reminders: <Sparkles className="h-5 w-5 text-white" />,
  assistant: <Sparkles className="h-5 w-5 text-white" />,
  about: <Users className="h-5 w-5 text-white" />,
};

export function TopNav({ title, subtitle, theme, onThemeToggle, pageIcon }: TopNavProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [location] = useLocation();
  const { t, lang, setLang } = useI18n();
  const [textSize, setTextSize] = useState<string>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("textSize") : null;
    return saved || "medium";
  });

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location === href || location.startsWith(`${href}/`);

  const tagline = subtitle || title || "Read • Listen • Learn";

  const themeToggle = (
    <Button
      size="icon"
      variant="ghost"
      onClick={onThemeToggle}
      data-testid="button-theme-toggle"
      aria-label="Toggle theme"
      className="h-10 w-10 rounded-full"
    >
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );

  const langSelect = (
    <Select value={lang} onValueChange={(v) => setLang(v as "en" | "ar")}>
      <SelectTrigger
        className="h-10 w-[68px] rounded-full border-border/70 bg-transparent"
        aria-label={t("lang_label")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="en">EN</SelectItem>
        <SelectItem value="ar">AR</SelectItem>
      </SelectContent>
    </Select>
  );

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 glass">
      <div className="page-shell">
        <div className="flex h-16 items-center gap-3">
          {/* Brand */}
          <Link href="/">
            <div className="flex shrink-0 cursor-pointer items-center gap-2.5">
              <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gradient shadow-card ring-1 ring-gold/40">
                {pageIconMap[pageIcon ?? "quran"] ?? <BookOpen className="h-5 w-5 text-white" />}
                <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-gold ring-2 ring-background" />
              </div>
              <div className="min-w-0">
                <p className="font-display text-base font-bold leading-none tracking-tight">
                  Quran <span className="text-gradient-brand">Pro</span>
                </p>
                <p className="mt-1 max-w-[46vw] truncate text-[11px] leading-none text-muted-foreground sm:max-w-[240px]">
                  {tagline}
                </p>
              </div>
            </div>
          </Link>

          {/* Desktop navigation */}
          <nav className="ml-3 hidden flex-1 items-center gap-0.5 lg:flex" aria-label="Primary">
            {primaryNav.map((item) => {
              const active = isActive(item.href);
              return (
                <Link key={item.href} href={item.href}>
                  <button
                    type="button"
                    data-testid={`button-nav-${item.name.toLowerCase().replace(/\s+/g, "-")}`}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative rounded-full px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "text-primary"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                    )}
                  >
                    {item.name}
                    {active && (
                      <span className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded-full bg-gold" />
                    )}
                  </button>
                </Link>
              );
            })}
          </nav>

          {/* Actions */}
          <div className="ml-auto flex items-center gap-1.5">
            <div className="hidden sm:block">{langSelect}</div>
            {themeToggle}

            {/* More (desktop) */}
            <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
              <SheetTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="More sections"
                  className="hidden h-10 w-10 rounded-full lg:inline-flex"
                >
                  <MenuIcon className="h-4 w-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-full max-w-sm overflow-y-auto">
                <SheetHeader>
                  <SheetTitle className="font-display">Explore Quran Pro</SheetTitle>
                </SheetHeader>
                <div className="mt-5 space-y-1.5">
                  {moreNav.map((item) => (
                    <Link key={item.href} href={item.href} onClick={() => setMoreOpen(false)}>
                      <div className="group flex cursor-pointer items-center gap-3 rounded-xl p-3 transition-colors hover:bg-accent">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <item.icon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">{item.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {item.description}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </Link>
                  ))}
                </div>
                <div className="mt-5 border-t border-border pt-5">
                  <Link href="/settings" onClick={() => setMoreOpen(false)}>
                    <div className="flex cursor-pointer items-center gap-3 rounded-xl p-3 transition-colors hover:bg-accent">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Settings2 className="h-5 w-5" />
                      </span>
                      <span className="text-sm font-semibold">Settings</span>
                    </div>
                  </Link>
                </div>
              </SheetContent>
            </Sheet>

            {/* Hamburger (mobile / tablet) */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  size="icon"
                  variant="outline"
                  data-testid="button-menu-toggle"
                  aria-label="Open menu"
                  className="h-10 w-10 rounded-full lg:hidden"
                >
                  <MenuIcon className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-full max-w-sm overflow-y-auto">
                <SheetHeader>
                  <SheetTitle className="font-display">Quran Pro</SheetTitle>
                </SheetHeader>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  {primaryNav.map((item) => (
                    <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}>
                      <div
                        className={cn(
                          "cursor-pointer rounded-xl border p-3 text-sm font-semibold transition-colors",
                          isActive(item.href)
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-border hover:bg-accent"
                        )}
                      >
                        {item.name}
                      </div>
                    </Link>
                  ))}
                </div>

                <div className="mt-6 space-y-1.5">
                  {moreNav.map((item) => (
                    <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)}>
                      <div className="flex cursor-pointer items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-accent">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <item.icon className="h-4 w-4" />
                        </span>
                        <span className="text-sm font-medium">{item.name}</span>
                      </div>
                    </Link>
                  ))}
                </div>

                <div className="mt-6 space-y-3 border-t border-border pt-5">
                  <Link href="/settings" onClick={() => setMobileOpen(false)}>
                    <div className="flex cursor-pointer items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-accent">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Settings2 className="h-4 w-4" />
                      </span>
                      <span className="text-sm font-medium">Settings</span>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2">
                    <Select value={lang} onValueChange={(v) => setLang(v as "en" | "ar")}>
                      <SelectTrigger className="h-10 flex-1" aria-label={t("lang_label")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">English</SelectItem>
                        <SelectItem value="ar">العربية</SelectItem>
                      </SelectContent>
                    </Select>

                    <Select
                      value={textSize}
                      onValueChange={(v) => {
                        setTextSize(v);
                        try {
                          localStorage.setItem("textSize", v);
                        } catch {}
                        const size = v === "small" ? "15px" : v === "large" ? "18px" : "16px";
                        try {
                          document.documentElement.style.fontSize = size;
                        } catch {}
                      }}
                    >
                      <SelectTrigger className="h-10 flex-1" aria-label={t("text_size")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="small">{t("size_small")}</SelectItem>
                        <SelectItem value="medium">{t("size_medium")}</SelectItem>
                        <SelectItem value="large">{t("size_large")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}
