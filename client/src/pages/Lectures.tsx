import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GraduationCap, MessageSquare } from "lucide-react";

type Lecture = {
  id: string;
  title: string;
  description: string;
  speaker: string;
  videoUrl: string; // embeddable URL
  tags?: string[];
};

type QnaSession = {
  id: string;
  topic: string;
  startsAt: string; // ISO
  endsAt: string; // ISO
  status: "upcoming" | "live" | "ended";
};

type Question = {
  id: string;
  sessionId: string;
  name: string;
  question: string;
  createdAt: string;
  answered?: boolean;
  hidden?: boolean;
  answer?: string;
};

export default function Lectures() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [tab, setTab] = useState("lectures");
  const [filterTag, setFilterTag] = useState<string>("all");
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const qc = useQueryClient();

  useEffect(() => {
    const saved = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (saved) setTheme(saved);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try { localStorage.setItem('theme', next); } catch {}
    try { document.documentElement.classList.toggle('dark', next === 'dark'); } catch {}
  };

  const { data: lectures } = useQuery<Lecture[]>({ queryKey: ['/api/lectures'] });
  const allTags = useMemo(() => {
    const s = new Set<string>();
    (lectures || []).forEach(l => (l.tags || []).forEach(t => s.add(t)));
    return ['all', ...Array.from(s)];
  }, [lectures]);

  const filteredLectures = useMemo(() => {
    if (!lectures) return [];
    if (filterTag === 'all') return lectures;
    return lectures.filter(l => (l.tags || []).includes(filterTag));
  }, [lectures, filterTag]);

  const { data: sessions } = useQuery<QnaSession[]>({ queryKey: ['/api/qna/sessions'] });
  useEffect(() => {
    if (sessions && sessions.length && !selectedSessionId) {
      setSelectedSessionId(sessions[0].id);
    }
  }, [sessions, selectedSessionId]);

  const { data: questions } = useQuery<Question[]>({
    queryKey: ['/api/qna/questions', selectedSessionId],
    enabled: !!selectedSessionId,
  });

  const askMutation = useMutation({
    mutationFn: async (payload: { sessionId: string; name: string; question: string }) => {
      const res = await fetch('/api/qna/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error('Failed to submit question');
      return await res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['/api/qna/questions', selectedSessionId] });
    }
  });

  const [name, setName] = useState('');
  const [qtext, setQtext] = useState('');

  const moderateMutation = useMutation({
    mutationFn: async (payload: { id: number; answered?: boolean; hidden?: boolean; answer?: string }) => {
      const res = await fetch(`/api/qna/moderate/${payload.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answered: payload.answered, hidden: payload.hidden, answer: payload.answer }),
      });
      if (!res.ok) throw new Error('Failed to moderate question');
      return await res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['/api/qna/questions', selectedSessionId] });
    }
  });

  const [moderatorMode, setModeratorMode] = useState(false);

  const submitQuestion = () => {
    if (!selectedSessionId || !qtext.trim()) return;
    askMutation.mutate({ sessionId: selectedSessionId, name: name || 'Guest', question: qtext.trim() });
    setQtext('');
  };

  return (
    <div className="min-h-screen bg-background">
      <TopNav title="Lectures & Live Q&A" subtitle="Learn and ask questions" theme={theme} onThemeToggle={toggleTheme} pageIcon="kids" />
      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid w-full grid-cols-2 mb-6">
            <TabsTrigger value="lectures">
              <GraduationCap className="w-4 h-4 mr-2" /> Lectures
            </TabsTrigger>
            <TabsTrigger value="qna">
              <MessageSquare className="w-4 h-4 mr-2" /> Live Q&A
            </TabsTrigger>
          </TabsList>

          <TabsContent value="lectures" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Video Lectures</CardTitle>
                <CardDescription>Curated talks on Quran, Hadith, Fiqh, and Seerah</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium mb-2 block">Filter by Topic</label>
                    <Select value={filterTag} onValueChange={setFilterTag}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {allTags.map(t => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredLectures.map(l => (
                    <Card key={l.id}>
                      <CardHeader>
                        <CardTitle className="text-base">{l.title}</CardTitle>
                        <CardDescription>{l.speaker}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="aspect-video w-full overflow-hidden rounded-lg">
                          <iframe 
                            src={l.videoUrl}
                            title={l.title}
                            className="w-full h-full"
                            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                          />
                        </div>
                        <p className="text-sm text-muted-foreground">{l.description}</p>
                        {l.tags && (
                          <div className="flex flex-wrap gap-2">
                            {l.tags.map(tag => (
                              <span key={tag} className="px-2 py-1 text-xs rounded border">{tag}</span>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="qna" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Live Q&A Sessions</CardTitle>
                <CardDescription>Join upcoming sessions and submit questions</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-end">
                  <Button variant={moderatorMode ? 'default' : 'outline'} onClick={() => setModeratorMode(v => !v)}>
                    {moderatorMode ? 'Moderator Mode On' : 'Moderator Mode Off'}
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium mb-2 block">Select Session</label>
                    <Select value={selectedSessionId} onValueChange={setSelectedSessionId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(sessions || []).map(s => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.topic} ({s.status})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Ask a Question</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <Input placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
                      <Textarea placeholder="Type your question" value={qtext} onChange={(e) => setQtext(e.target.value)} />
                      <Button onClick={submitQuestion} disabled={!selectedSessionId || askMutation.isPending}>Submit</Button>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Submitted Questions</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {(questions || []).length === 0 ? (
                        <p className="text-sm text-muted-foreground">No questions yet.</p>
                      ) : (
                        (questions || []).filter(q => !q.hidden).map(q => (
                          <div key={q.id} className="p-2 rounded border space-y-2">
                            <p className="text-xs text-muted-foreground">{q.name} • {new Date(q.createdAt).toLocaleString()}</p>
                            <p className="text-sm">{q.question}</p>
                            {q.answer && (
                              <div className="p-2 rounded bg-muted/40">
                                <p className="text-xs font-medium">Answer</p>
                                <p className="text-sm">{q.answer}</p>
                              </div>
                            )}
                            {moderatorMode && (
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                <Button size="sm" variant={q.answered ? 'default' : 'outline'} onClick={() => moderateMutation.mutate({ id: Number(q.id), answered: !q.answered })}>
                                  {q.answered ? 'Mark Unanswered' : 'Mark Answered'}
                                </Button>
                                <Button size="sm" variant={q.hidden ? 'default' : 'outline'} onClick={() => moderateMutation.mutate({ id: Number(q.id), hidden: !q.hidden })}>
                                  {q.hidden ? 'Unhide' : 'Hide'}
                                </Button>
                                <div className="space-y-2 md:col-span-3">
                                  <Textarea placeholder="Add answer" defaultValue={q.answer || ''} onBlur={(e) => moderateMutation.mutate({ id: Number(q.id), answer: e.target.value })} />
                                </div>
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </CardContent>
                  </Card>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
