import { Link } from "wouter";
import {
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  Headphones,
  Languages,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  WifiOff,
} from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { useSettings } from "@/lib/settings";

const benefits = [
  {
    icon: BookOpen,
    title: "The whole Quran, always with you",
    text: "Read the complete Uthmani text with multiple translations side by side, on any device, in a layout built for comfortable reading.",
  },
  {
    icon: Headphones,
    title: "Listen to world-class reciters",
    text: "Stream beautiful recitations with a full-featured player — play, repeat ayahs, adjust speed and follow along verse by verse.",
  },
  {
    icon: WifiOff,
    title: "Works offline",
    text: "Install Quran Pro as an app and keep reading and listening even without an internet connection. Your saved surahs stay available anywhere.",
  },
  {
    icon: Brain,
    title: "Learn the Quran word by word",
    text: "Build real understanding with a vocabulary trainer that uses spaced repetition to help new words stick, and a dictionary for every term.",
  },
  {
    icon: Sparkles,
    title: "Master tajweed",
    text: "Colour-coded tajweed text and a dedicated trainer help you recognise and apply the rules of correct recitation.",
  },
  {
    icon: Trophy,
    title: "Build a lasting habit",
    text: "Reading goals, streaks, daily challenges and achievement badges turn small, consistent steps into lifelong progress.",
  },
  {
    icon: GraduationCap,
    title: "Memorise with confidence",
    text: "Plan and review your hifz with guided tools and spaced-repetition review so what you memorise is what you keep.",
  },
  {
    icon: ScrollText,
    title: "Understand the context",
    text: "Explore tafseer, the stories of the prophets, authentic hadith, fiqh and a library of Islamic books — all in one place.",
  },
];

const highlights = [
  "Full Quran with multiple translations",
  "Audio recitation and offline downloads",
  "Word-by-word vocabulary with spaced repetition",
  "Tajweed colour-coding and a rules trainer",
  "Hifz planner and memorisation tools",
  "Bookmarks, notes and reading history",
  "Reading goals, streaks and daily challenges",
  "Kids learning activities",
  "Quran dictionary and AI assistant",
];

export default function About() {
  const { settings, toggleTheme } = useSettings();

  return (
    <div className="pb-8">
      <TopNav
        title="About Us"
        subtitle="Why Quran Pro exists and how it helps you"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="about"
      />

      <section className="page-shell py-10 sm:py-12">
        <div className="animate-fade-up text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient shadow-card ring-1 ring-gold/40">
            <Users className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            About Quran Pro
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            A free, distraction-free companion for reading, listening, understanding and memorising
            the Holy Quran.
          </p>
        </div>
      </section>

      <section className="page-shell">
        <div className="rounded-3xl border border-gold/25 bg-hero-gradient p-6 text-white shadow-lift islamic-pattern sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/70">Our mission</p>
          <h2 className="mt-2 font-display text-xl font-bold sm:text-2xl">
            Make the Quran easy to read, understand and live by — for everyone.
          </h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/85">
            Quran Pro brings reading, listening, translation, learning and memorisation together in
            one calm, respectful space. Whether you are opening the Quran for the first time or
            reviewing a portion you have memorised, the app is designed to remove friction so that
            the only thing between you and the Book is yourself.
          </p>
        </div>
      </section>

      <section className="page-shell pt-10">
        <h2 className="font-display text-lg font-semibold tracking-tight sm:text-xl">
          The benefits of using Quran Pro
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {benefits.map((benefit) => {
            const Icon = benefit.icon;
            return (
              <div
                key={benefit.title}
                className="flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-card transition-all duration-200 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-card">
                  <Icon className="h-5 w-5" />
                </span>
                <p className="mt-3 font-display text-base font-semibold">{benefit.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{benefit.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="page-shell pt-10">
        <h2 className="font-display text-lg font-semibold tracking-tight sm:text-xl">
          Everything inside the app
        </h2>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {highlights.map((item) => (
            <div
              key={item}
              className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-card"
            >
              <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
              <span className="text-sm">{item}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="page-shell pt-10">
        <div className="rounded-3xl border border-gold/25 bg-gold-gradient p-6 text-center shadow-card sm:p-8">
          <p dir="rtl" className="font-arabic text-2xl leading-loose sm:text-3xl">
            رَبِّ زِدْنِي عِلْمًا
          </p>
          <p className="mt-2 text-sm font-medium">
            “My Lord, increase me in knowledge.” — Surah Ta-Ha, 20:114
          </p>
        </div>
      </section>

      <section className="page-shell pt-10">
        <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-card sm:p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <h2 className="mt-3 font-display text-lg font-semibold sm:text-xl">
            Free, private and built to help
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Quran Pro needs no account and shows no ads. Your reading progress and preferences stay
            on your device, and your Quranic goal is the only thing we are here for.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/read">
              <span className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-brand-gradient px-6 py-3 text-sm font-semibold text-white shadow-card transition-transform active:scale-[0.98]">
                Start reading <ChevronRight className="h-4 w-4" />
              </span>
            </Link>
            <Link href="/learn">
              <span className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-6 py-3 text-sm font-semibold shadow-card transition-transform active:scale-[0.98]">
                <Languages className="h-4 w-4" /> Explore the Learning Center
              </span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
