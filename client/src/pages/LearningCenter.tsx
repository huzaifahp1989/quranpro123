import { useState } from "react";
import { Brain, Languages, ScrollText, Sparkles, Trophy } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useSettings } from "@/lib/settings";
import { useUserSession } from "@/hooks/use-user-session";
import { useLearningSummary } from "@/hooks/use-learning";
import { CompleteAyahGame } from "@/components/learning/CompleteAyahGame";
import { VocabTrainer } from "@/components/learning/VocabTrainer";
import { TajweedTrainer } from "@/components/learning/TajweedTrainer";
import { LearningChallenge, type LearningTab } from "@/components/learning/LearningChallenge";

const TABS: { value: LearningTab; label: string; icon: typeof Brain }[] = [
  { value: "ayah", label: "Complete the Ayah", icon: ScrollText },
  { value: "vocab", label: "Vocabulary", icon: Languages },
  { value: "tajweed", label: "Tajweed", icon: Sparkles },
  { value: "challenge", label: "Challenge", icon: Trophy },
];

export default function LearningCenter() {
  const { settings, toggleTheme } = useSettings();
  const { userId } = useUserSession();
  const { data: summary } = useLearningSummary(userId);
  const [tab, setTab] = useState<LearningTab>("ayah");

  return (
    <div className="pb-8">
      <TopNav
        title="Learning Center"
        subtitle="Grow your Quran knowledge, one step at a time"
        theme={settings.theme}
        onThemeToggle={toggleTheme}
        pageIcon="memorize"
      />

      <section className="page-shell py-8 sm:py-10">
        <div className="animate-fade-up text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient shadow-card ring-1 ring-gold/40">
            <Brain className="h-7 w-7 text-white" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Learning Center
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Play quick games, build your Quranic vocabulary, master tajweed and keep a daily streak.
          </p>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as LearningTab)} className="mt-8">
          <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 bg-muted p-1">
            {TABS.map((item) => {
              const Icon = item.icon;
              return (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  data-testid={`tab-${item.value}`}
                  className="min-h-11 flex-1 gap-2 px-3 text-xs sm:text-sm"
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">{item.label}</span>
                </TabsTrigger>
              );
            })}
          </TabsList>

          <TabsContent value="ayah" className="mt-5">
            <CompleteAyahGame userId={userId} onScored={() => setTab("challenge")} />
          </TabsContent>

          <TabsContent value="vocab" className="mt-5">
            <VocabTrainer userId={userId} onScored={() => setTab("challenge")} />
          </TabsContent>

          <TabsContent value="tajweed" className="mt-5">
            <TajweedTrainer userId={userId} onScored={() => setTab("challenge")} />
          </TabsContent>

          <TabsContent value="challenge" className="mt-5">
            <LearningChallenge summary={summary} onGoTo={setTab} />
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
