import { useState } from "react";
import { BookOpen, GraduationCap, Book, Menu, X, Moon, Sun } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetTitle,
} from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n";

interface NavItem {
  name: string;
  href: string;
  icon: React.ReactNode;
  testId: string;
}

interface TopNavProps {
  title: string;
  subtitle?: string;
  theme: 'light' | 'dark';
  onThemeToggle: () => void;
  pageIcon?: 'quran' | 'kids' | 'hadith' | 'fiqh' | 'surahs' | 'stories' | 'memorize';
}

export function TopNav({ title, subtitle, theme, onThemeToggle, pageIcon }: TopNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [location] = useLocation();
  const { t, lang, setLang } = useI18n();
  const [textSize, setTextSize] = useState<string>(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem("textSize") : null;
    return saved || "medium";
  });

  const navItems: NavItem[] = [
    { name: t("nav_quran"), href: "/", icon: <BookOpen className="w-4 h-4" />, testId: "button-nav-quran" },
    { name: t("nav_memorize"), href: "/memorize", icon: <BookOpen className="w-4 h-4" />, testId: "button-nav-memorize" },
    { name: t("nav_surahs"), href: "/surahs", icon: <BookOpen className="w-4 h-4" />, testId: "button-nav-surahs" },
    { name: t("nav_books"), href: "/books", icon: <BookOpen className="w-4 h-4" />, testId: "button-nav-books" },
    { name: t("nav_stories"), href: "/stories", icon: <BookOpen className="w-4 h-4" />, testId: "button-nav-stories" },
    { name: t("nav_fiqh"), href: "/fiqh", icon: <Book className="w-4 h-4" />, testId: "button-nav-fiqh" },
    { name: t("nav_kids"), href: "/kids", icon: <GraduationCap className="w-4 h-4" />, testId: "button-nav-kids" },
    { name: t("nav_hadith"), href: "/hadith", icon: <Book className="w-4 h-4" />, testId: "button-nav-hadith" },
    { name: t("nav_learning_paths"), href: "/paths", icon: <BookOpen className="w-4 h-4" />, testId: "button-nav-paths" },
    { name: t("nav_lectures"), href: "/lectures", icon: <GraduationCap className="w-4 h-4" />, testId: "button-nav-lectures" },
    { name: "Parental", href: "/parental", icon: <GraduationCap className="w-4 h-4" />, testId: "button-nav-parental" },
  ];

  const isActive = (href: string) => location === href || (href === "/" && location === "/");

  const getPageIcon = () => {
    switch (pageIcon) {
      case 'quran':
        return <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
      case 'kids':
        return <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
      case 'hadith':
        return <Book className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
      case 'fiqh':
        return <Book className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
      case 'surahs':
        return <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
      case 'stories':
        return <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
      case 'memorize':
        return <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
      default:
        return <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-primary-foreground" />;
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto w-full px-3 py-2.5 sm:px-6 sm:py-4">
        <div className="flex items-center justify-between gap-3 sm:gap-4">
          {/* Logo & Title */}
          <Link href="/">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 cursor-pointer hover-elevate">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-emerald-700 shadow-sm ring-1 ring-gold/40 sm:h-10 sm:w-10">
                {getPageIcon()}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-semibold leading-tight sm:text-lg">{title}</h1>
                {subtitle && <p className="truncate text-[11px] text-muted-foreground sm:text-xs">{subtitle}</p>}
              </div>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-2">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href}>
                <Button
                  variant={isActive(item.href) ? "default" : "outline"}
                  size="sm"
                  data-testid={item.testId}
                  className="gap-2"
                >
                  {item.icon}
                  <span className="hidden lg:inline">{item.name}</span>
                </Button>
              </Link>
            ))}
            <Select value={lang} onValueChange={(v) => setLang(v as any)}>
              <SelectTrigger className="w-[110px]" aria-label={t("lang_label")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">EN</SelectItem>
                <SelectItem value="ar">AR</SelectItem>
              </SelectContent>
            </Select>
            <Select value={textSize} onValueChange={(v) => {
              setTextSize(v);
              try { localStorage.setItem("textSize", v); } catch {}
              const size = v === "small" ? "15px" : v === "large" ? "18px" : "16px";
              try { document.documentElement.style.fontSize = size; } catch {}
            }}>
              <SelectTrigger className="w-[140px]" aria-label={t("text_size")}> 
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="small">{t("size_small")}</SelectItem>
                <SelectItem value="medium">{t("size_medium")}</SelectItem>
                <SelectItem value="large">{t("size_large")}</SelectItem>
              </SelectContent>
            </Select>
            <Button
              size="icon"
              variant="ghost"
              onClick={onThemeToggle}
              data-testid="button-theme-toggle"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </Button>
          </div>

          {/* Mobile Navigation */}
          <div className="md:hidden flex items-center gap-2">
            <Button
              size="icon"
              variant="ghost"
              onClick={onThemeToggle}
              data-testid="button-theme-toggle"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </Button>
            <Select value={lang} onValueChange={(v) => setLang(v as any)}>
              <SelectTrigger className="w-[64px]" aria-label={t("lang_label")}> 
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">EN</SelectItem>
                <SelectItem value="ar">AR</SelectItem>
              </SelectContent>
            </Select>

            <Link href="/menu">
              <Button
                size="icon"
                variant="outline"
                data-testid="button-menu-toggle"
                aria-label="Toggle menu"
              >
                <Menu className="w-5 h-5" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
