import { Link } from "wouter";
import { BookOpen, GraduationCap, Book, Bookmark, Headphones, Home, Library, Mic2, Scroll, Brain, Baby, BookKey, Video, ShieldCheck, Search, Target, StickyNote, Settings2, ChevronRight, Layers, Languages, History, Sparkles, CloudDownload, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TopNav } from "@/components/TopNav";
import { useState, useEffect } from "react";

export default function Menu() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (savedTheme) {
      setTheme(savedTheme);
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark');
      document.documentElement.classList.add('dark');
    }
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  const menuItems = [
    { name: "Read Quran", href: "/read", icon: Home, description: "Read the Noble Quran with translation and audio" },
    { name: "Listen", href: "/listen", icon: Headphones, description: "Continuous recitation with a full player" },
    { name: "Listen & Follow", href: "/listen-sync", icon: Sparkles, description: "Follow the recitation ayah by ayah with the Quran text" },
    { name: "Offline Downloads", href: "/offline", icon: CloudDownload, description: "Save the full Quran for offline reading & listening" },
    { name: "All Surahs", href: "/surahs", icon: Library, description: "Browse all 114 Surahs of the Quran" },
    { name: "30 Juz", href: "/juz", icon: Layers, description: "Read the Quran part by part" },
    { name: "Translations", href: "/translations", icon: Languages, description: "Explore Quran translations in many languages" },
    { name: "Reading Goals", href: "/goals", icon: Target, description: "Track your goals and Quran completion" },
    { name: "Reading History", href: "/history", icon: History, description: "Your recent reading activity" },
    { name: "Reminders", href: "/reminders", icon: Sparkles, description: "Daily Quranic reminders" },
    { name: "Reciters", href: "/reciters", icon: Mic2, description: "Discover world-class Quran reciters" },
    { name: "Bookmarks", href: "/bookmarks", icon: Bookmark, description: "Your saved ayahs, ready to resume" },
    { name: "Memorize", href: "/memorize", icon: Brain, description: "Tools to help you memorize the Quran" },
    { name: "Hifz Planner", href: "/hifz", icon: Target, description: "Plan, track and review your memorization" },
    { name: "Notes & Bookmarks", href: "/notes", icon: StickyNote, description: "Your ayah notes, tags and bookmarks" },
    { name: "Settings", href: "/settings", icon: Settings2, description: "Personalize theme, fonts and reading" },
    { name: "Quranic Stories", href: "/stories", icon: Scroll, description: "Read stories from the Quran" },
    { name: "Kids Learning", href: "/kids", icon: Baby, description: "Interactive Islamic learning for kids" },
    { name: "Hadith Browser", href: "/hadith", icon: Book, description: "Explore authentic Hadith collections" },
    { name: "Fiqh & Laws", href: "/fiqh", icon: BookOpen, description: "Learn about Islamic jurisprudence" },
    { name: "Islamic Books", href: "/books", icon: BookKey, description: "Library of Islamic literature" },
    { name: "Learning Paths", href: "/paths", icon: GraduationCap, description: "Structured courses and paths" },
    { name: "Learning Center", href: "/learn", icon: Brain, description: "Games, vocabulary, tajweed and daily challenges" },
    { name: "Lectures", href: "/lectures", icon: Video, description: "Watch Islamic lectures and talks" },
    { name: "Quran Dictionary", href: "/dictionary", icon: Search, description: "Understand Quranic vocabulary" },
    { name: "Parental Controls", href: "/parental", icon: ShieldCheck, description: "Manage content settings" },
    { name: "About Us", href: "/about", icon: Users, description: "Why Quran Pro exists and how it helps you" },
  ];

  return (
    <div className="min-h-full bg-background pb-6">
      <TopNav title="Menu" subtitle="All Features" theme={theme} onThemeToggle={toggleTheme} pageIcon="quran" />

      <main className="w-full px-4 py-5">
        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Explore</p>

        <div className="grid grid-cols-1 gap-3">
          {menuItems.map((item) => (
            <Link key={item.href} href={item.href}>
              <Card className="flex cursor-pointer items-center gap-4 border-border/70 p-4 transition-colors hover:bg-accent/60 active:bg-accent">
                <div className="shrink-0 rounded-xl bg-primary/10 p-3 text-primary">
                  <item.icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-semibold">{item.name}</h3>
                  <p className="truncate text-xs text-muted-foreground">{item.description}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Card>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
