import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Bot, Loader2, Send, Sparkles, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { TopNav } from "@/components/TopNav";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";

interface Source {
  type: "quran" | "hadith" | "article";
  label: string;
  href: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
}

interface AssistantStatus {
  configured: boolean;
  model: string;
}

const SUGGESTIONS = [
  "What does the Quran say about patience?",
  "Find hadiths about the intention behind actions.",
  "Which verses mention gratitude?",
  "What is the reward for seeking knowledge?",
];

export default function Assistant() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    if (savedTheme) setTheme(savedTheme);
  }, []);

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    localStorage.setItem("theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const { data: status } = useQuery<AssistantStatus>({
    queryKey: ["assistant-status"],
    queryFn: async () => {
      const res = await fetch("/api/assistant/status");
      if (!res.ok) throw new Error("Failed to load assistant status");
      return (await res.json()) as AssistantStatus;
    },
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, isSending]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || isSending) return;

    const next: ChatMessage[] = [...messages, { role: "user", content: question }];
    setMessages(next);
    setInput("");
    setIsSending(true);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || "The assistant is unavailable right now.");
      }

      const data = (await res.json()) as { reply: string; sources?: Source[] };
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply, sources: data.sources }]);
    } catch (err: any) {
      toast({
        title: "Assistant unavailable",
        description: err?.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
      setMessages((prev) => [...prev, { role: "assistant", content: err?.message || "Something went wrong." }]);
    } finally {
      setIsSending(false);
    }
  };

  const configured = status?.configured !== false;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopNav
        title="AI Assistant"
        subtitle="Ask about the Quran and Hadith"
        theme={theme}
        onThemeToggle={toggleTheme}
        pageIcon="assistant"
      />

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-3 py-5 sm:px-6">
          {messages.length === 0 ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient shadow-card ring-1 ring-gold/40">
                <Sparkles className="h-6 w-6 text-white" />
              </div>
              <h1 className="font-display text-xl font-bold">Islamic Q&A assistant</h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
                Ask a question and the assistant will answer using the Quran and authentic hadith, with references you
                can open in the app.
              </p>

              {!configured && (
                <div className="mx-auto mt-5 max-w-md rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-left text-xs text-amber-700 dark:text-amber-300">
                  The assistant is not configured yet. Set the <code className="font-mono">OPENAI_API_KEY</code>{" "}
                  environment variable to enable it.
                </div>
              )}

              <div className="mx-auto mt-6 grid max-w-xl gap-2 sm:grid-cols-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    disabled={!configured}
                    data-testid="button-suggestion"
                    className="min-h-11 rounded-xl border border-border bg-card p-3 text-left text-sm transition-colors hover:bg-accent disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {messages.map((m, i) => (
                <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
                  <div
                    className={cn(
                      "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                      m.role === "user" ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"
                    )}
                  >
                    {m.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div className={cn("min-w-0 max-w-[85%]", m.role === "user" && "text-right")}>
                    <div
                      data-testid={m.role === "assistant" ? "text-assistant-reply" : undefined}
                      className={cn(
                        "whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed",
                        m.role === "user"
                          ? "bg-primary text-primary-foreground"
                          : "border border-border bg-card text-foreground"
                      )}
                    >
                      {m.content}
                    </div>

                    {m.role === "assistant" && m.sources && m.sources.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.sources.map((src) => {
                          const chip = (
                            <Badge
                              variant="outline"
                              className="cursor-pointer gap-1 hover:bg-accent"
                              data-testid="badge-source"
                            >
                              {src.type === "quran" ? (
                                <BookOpen className="h-3 w-3" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                              {src.label}
                            </Badge>
                          );
                          return src.href.startsWith("http") ? (
                            <a
                              key={`${src.type}-${src.label}`}
                              href={src.href}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {chip}
                            </a>
                          ) : (
                            <Link key={`${src.type}-${src.label}`} href={src.href}>
                              {chip}
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isSending && (
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                  Searching the Quran and Hadith…
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 border-t border-border bg-background/95 backdrop-blur">
        <div className="mx-auto w-full max-w-3xl px-3 py-3 sm:px-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex items-end gap-2"
          >
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              placeholder={configured ? "Ask a question about the Quran or Hadith…" : "Assistant not configured"}
              disabled={!configured || isSending}
              rows={1}
              aria-label="Your question"
              data-testid="input-assistant"
              className="min-h-11 resize-none"
            />
            <Button
              type="submit"
              size="icon"
              disabled={!configured || isSending || input.trim().length === 0}
              aria-label="Send question"
              data-testid="button-assistant-send"
              className="h-11 w-11 shrink-0"
            >
              {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
