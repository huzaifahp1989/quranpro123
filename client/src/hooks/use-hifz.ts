import { useCallback, useEffect, useMemo, useState } from "react";
import { nanoid } from "nanoid";
import { toDayKey } from "./use-reading-log";

export interface HifzPortion {
  id: string;
  surah: number;
  surahName: string;
  startAyah: number;
  endAyah: number;
  createdAt: string;
  memorizedAt?: string;
}

export interface ReviewState {
  portionId: string;
  intervalIndex: number;
  dueAt: string; // YYYY-MM-DD
  lastReviewedAt?: string;
  reviewCount: number;
  /** How many times this portion was graded "Again" (failed recall). */
  lapses?: number;
}

// Spaced-repetition intervals (days), like the classic 1/3/7/14/30 progression
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60, 120];

// How confidently a portion was recalled, which decides how far it moves along the ladder.
export type ReviewGrade = "again" | "hard" | "good" | "easy";

export const REVIEW_GRADES: ReviewGrade[] = ["again", "hard", "good", "easy"];

export interface NextSchedule {
  intervalIndex: number;
  dueInDays: number;
  lapses: number;
}

// "again" resets to the start (due today), "hard" repeats the current step,
// "good" advances one step and "easy" skips ahead two — so a portion you could
// not recall comes back soon instead of being pushed further away.
export function computeNextSchedule(current: ReviewState, grade: ReviewGrade): NextSchedule {
  const lastIndex = REVIEW_INTERVALS.length - 1;
  const lapses = current.lapses ?? 0;

  if (grade === "again") {
    return { intervalIndex: 0, dueInDays: 0, lapses: lapses + 1 };
  }
  if (grade === "hard") {
    const index = Math.min(current.intervalIndex, lastIndex);
    return { intervalIndex: index, dueInDays: REVIEW_INTERVALS[index], lapses };
  }
  const index = Math.min(current.intervalIndex + (grade === "easy" ? 2 : 1), lastIndex);
  return { intervalIndex: index, dueInDays: REVIEW_INTERVALS[index], lapses };
}

const PORTIONS_KEY = "hifzPortions";
const REVIEWS_KEY = "hifzReviews";

function addDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return toDayKey(d);
}

function loadPortions(): HifzPortion[] {
  try {
    const raw = localStorage.getItem(PORTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HifzPortion[]) : [];
  } catch {
    return [];
  }
}

function loadReviews(): Record<string, ReviewState> {
  try {
    const raw = localStorage.getItem(REVIEWS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, ReviewState>) : {};
  } catch {
    return {};
  }
}

export function useHifz() {
  const [portions, setPortions] = useState<HifzPortion[]>(() => loadPortions());
  const [reviews, setReviews] = useState<Record<string, ReviewState>>(() => loadReviews());

  useEffect(() => {
    try {
      localStorage.setItem(PORTIONS_KEY, JSON.stringify(portions));
    } catch {}
  }, [portions]);

  useEffect(() => {
    try {
      localStorage.setItem(REVIEWS_KEY, JSON.stringify(reviews));
    } catch {}
  }, [reviews]);

  const addPortion = useCallback(
    (input: Omit<HifzPortion, "id" | "createdAt" | "memorizedAt">) => {
      const portion: HifzPortion = {
        ...input,
        id: nanoid(),
        createdAt: new Date().toISOString(),
      };
      setPortions((prev) => [...prev, portion]);
      return portion.id;
    },
    []
  );

  const removePortion = useCallback((id: string) => {
    setPortions((prev) => prev.filter((p) => p.id !== id));
    setReviews((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const markMemorized = useCallback((id: string) => {
    setPortions((prev) =>
      prev.map((p) => (p.id === id ? { ...p, memorizedAt: new Date().toISOString() } : p))
    );
    setReviews((prev) => ({
      ...prev,
      [id]: {
        portionId: id,
        intervalIndex: 0,
        dueAt: addDays(REVIEW_INTERVALS[0]),
        reviewCount: 0,
        lapses: 0,
      },
    }));
  }, []);

  const gradeReview = useCallback((id: string, grade: ReviewGrade) => {
    setReviews((prev) => {
      const current = prev[id];
      if (!current) return prev;
      const next = computeNextSchedule(current, grade);
      return {
        ...prev,
        [id]: {
          ...current,
          intervalIndex: next.intervalIndex,
          dueAt: addDays(next.dueInDays),
          lastReviewedAt: toDayKey(new Date()),
          reviewCount: current.reviewCount + 1,
          lapses: next.lapses,
        },
      };
    });
  }, []);

  // One-tap marking for users who just want to say "recalled it well".
  const markReviewed = useCallback((id: string) => gradeReview(id, "good"), [gradeReview]);

  const today = toDayKey(new Date());

  const dueReviews = useMemo(
    () =>
      Object.values(reviews)
        .filter((r) => r.dueAt <= today)
        .map((r) => ({ review: r, portion: portions.find((p) => p.id === r.portionId) }))
        .filter((x): x is { review: ReviewState; portion: HifzPortion } => Boolean(x.portion))
        .sort((a, b) => a.review.dueAt.localeCompare(b.review.dueAt)),
    [reviews, portions, today]
  );

  const reviewedTodayCount = useMemo(
    () => Object.values(reviews).filter((r) => r.lastReviewedAt === today).length,
    [reviews, today]
  );

  const memorizedCount = useMemo(
    () => portions.filter((p) => p.memorizedAt).length,
    [portions]
  );

  return {
    portions,
    reviews,
    addPortion,
    removePortion,
    markMemorized,
    markReviewed,
    gradeReview,
    dueReviews,
    reviewedTodayCount,
    memorizedCount,
  };
}
