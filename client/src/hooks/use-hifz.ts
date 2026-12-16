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
}

// Spaced-repetition intervals (days), like the classic 1/3/7/14/30 progression
export const REVIEW_INTERVALS = [1, 3, 7, 14, 30, 60, 120];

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
      [id]: { portionId: id, intervalIndex: 0, dueAt: addDays(REVIEW_INTERVALS[0]), reviewCount: 0 },
    }));
  }, []);

  const markReviewed = useCallback((id: string) => {
    setReviews((prev) => {
      const current = prev[id];
      if (!current) return prev;
      const nextIndex = Math.min(current.intervalIndex + 1, REVIEW_INTERVALS.length - 1);
      return {
        ...prev,
        [id]: {
          ...current,
          intervalIndex: nextIndex,
          dueAt: addDays(REVIEW_INTERVALS[nextIndex]),
          lastReviewedAt: toDayKey(new Date()),
          reviewCount: current.reviewCount + 1,
        },
      };
    });
  }, []);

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
    dueReviews,
    reviewedTodayCount,
    memorizedCount,
  };
}
