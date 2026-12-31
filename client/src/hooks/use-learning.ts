import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export interface VocabRow {
  id: number;
  userId: number;
  wordId: string;
  arabic: string;
  transliteration: string;
  meaning: string;
  repetitions: number;
  intervalDays: number;
  lapses: number;
  reviewedCount: number;
  dueAt: string | null;
  updatedAt: string;
}

export interface LearningResultRow {
  id: number;
  quizTopic: string;
  score: number;
  totalQuestions: number;
  date: string;
}

export interface LearningSummary {
  userId: number;
  totalPoints: number;
  streakDays: number;
  badges: string[];
  today: { day: string; completeAyah: boolean; vocab: boolean; tajweed: boolean };
  stats: {
    rounds: number;
    wordsReviewed: number;
    wordsTracked: number;
    wordsDue: number;
    bestScore: number;
  };
  vocab: VocabRow[];
  recent: LearningResultRow[];
}

export type VocabGrade = "again" | "hard" | "good" | "easy";

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const message = await res.json().catch(() => ({}));
    throw new Error((message as { error?: string }).error || "Request failed");
  }
  return res.json() as Promise<T>;
}

export function useLearningSummary(userId: number | undefined) {
  return useQuery<LearningSummary>({
    queryKey: ["/api/learning/summary", userId],
    enabled: typeof userId === "number",
    queryFn: async () => {
      const res = await fetch(`/api/learning/summary/${userId}`);
      if (!res.ok) throw new Error("Failed to load learning summary");
      return res.json();
    },
  });
}

export function useSaveLearningResult() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      userId: number;
      quizTopic: string;
      score: number;
      totalQuestions: number;
    }) => postJson<{ summary: LearningSummary }>("/api/learning/result", payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/learning/summary", variables.userId] });
    },
  });
}

export function useSaveVocabReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      userId: number;
      wordId: string;
      arabic: string;
      transliteration: string;
      meaning: string;
      grade: VocabGrade;
    }) => postJson<{ summary: LearningSummary }>("/api/learning/vocab", payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/learning/summary", variables.userId] });
    },
  });
}
