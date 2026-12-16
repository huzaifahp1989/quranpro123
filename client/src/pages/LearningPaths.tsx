import { useState } from "react";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { useProgress } from "@/hooks/use-progress";

export default function LearningPaths() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const { achievements, progress } = useProgress();

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try { localStorage.setItem('theme', next); } catch {}
    try { document.documentElement.classList.toggle('dark', next === 'dark'); } catch {}
  };

  return (
    <div className="min-h-screen bg-background">
      <TopNav title="Learning Paths" subtitle="Structured Islamic curricula" theme={theme} onThemeToggle={toggleTheme} pageIcon="quran" />
      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
        <Tabs defaultValue="kids">
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="kids">Kids</TabsTrigger>
            <TabsTrigger value="adults">Adults</TabsTrigger>
          </TabsList>

          <TabsContent value="kids" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Kids Path</CardTitle>
                <CardDescription>Interactive, age-appropriate modules</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Card><CardHeader><CardTitle>Quran Recitation</CardTitle><CardDescription>Juz Amma focus with audio</CardDescription></CardHeader></Card>
                  <Card><CardHeader><CardTitle>Alphabet (Qaidah)</CardTitle><CardDescription>Arabic letters, positions, sounds</CardDescription></CardHeader></Card>
                  <Card><CardHeader><CardTitle>Duas</CardTitle><CardDescription>Daily duas with TTS</CardDescription></CardHeader></Card>
                  <Card><CardHeader><CardTitle>Activities</CardTitle><CardDescription>Matching and quiz games</CardDescription></CardHeader></Card>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Card>
                    <CardHeader><CardTitle>Achievements</CardTitle></CardHeader>
                    <CardContent>
                      {achievements.length > 0 ? (
                        <div className="grid grid-cols-2 gap-2">
                          {achievements.map(a => (
                            <div key={a.id} className="px-2 py-1 text-xs rounded border">
                              <span className="font-semibold">{a.title}</span>
                              <span className="block text-muted-foreground">{a.description}</span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">Start lessons to earn badges</p>
                      )}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader><CardTitle>Progress</CardTitle></CardHeader>
                    <CardContent>
                      <p className="text-sm">Qaidah lessons: {progress.qaidahCompletedLessons.length}</p>
                      <p className="text-sm">Practice sessions: {progress.kidsPracticeSessions}</p>
                      <p className="text-sm">Average quiz: {progress.kidsQuizScores.length ? Math.round(progress.kidsQuizScores.reduce((a,b)=>a+b,0)/progress.kidsQuizScores.length) : 0}%</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader><CardTitle>Recommendation</CardTitle></CardHeader>
                    <CardContent>
                      <p className="text-sm">{progress.qaidahCompletedLessons.length < 5 ? 'Complete 5 Qaidah lessons next' : 'Continue Juz Amma recitation daily'}</p>
                    </CardContent>
                  </Card>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="adults" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Adults Path</CardTitle>
                <CardDescription>In-depth study modules</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <Card><CardHeader><CardTitle>Quranic Studies</CardTitle><CardDescription>Tafseer and translations</CardDescription></CardHeader></Card>
                <Card><CardHeader><CardTitle>Hadith</CardTitle><CardDescription>Authentic collections</CardDescription></CardHeader></Card>
                <Card><CardHeader><CardTitle>Fiqh</CardTitle><CardDescription>Rules and jurisprudence</CardDescription></CardHeader></Card>
                <Card><CardHeader><CardTitle>History</CardTitle><CardDescription>Seerah and Islamic history</CardDescription></CardHeader></Card>
                <Card><CardHeader><CardTitle>Contemporary Issues</CardTitle><CardDescription>Modern topics and ethics</CardDescription></CardHeader></Card>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
