import { useCallback, useEffect, useMemo, useState } from "react";

export interface LastRead {
  surah: number;
  ayah: number;
  ts: number;
}

type DailyLog = Record<string, number>; // "YYYY-MM-DD" -> ayahs read

const LOG_KEY = "readingLog";
const LAST_READ_KEY = "lastReadPosition";

export function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function loadLog(): DailyLog {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed ? (parsed as DailyLog) : {};
  } catch {
    return {};
  }
}

function loadLastRead(): LastRead | null {
  try {
    const raw = localStorage.getItem(LAST_READ_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.surah === "number" && typeof parsed.ayah === "number") {
      return { surah: parsed.surah, ayah: parsed.ayah, ts: parsed.ts || Date.now() };
    }
    return null;
  } catch {
    return null;
  }
}

function computeStreak(log: DailyLog): number {
  const today = new Date();
  let streak = 0;
  const cursor = new Date(today);
  // allow the streak to start today or yesterday
  if (!log[toDayKey(cursor)]) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (log[toDayKey(cursor)] > 0) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function useReadingLog() {
  const [log, setLog] = useState<DailyLog>(() => loadLog());
  const [lastRead, setLastReadState] = useState<LastRead | null>(() => loadLastRead());

  useEffect(() => {
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(log));
    } catch {}
  }, [log]);

  const logAyahs = useCallback((count: number) => {
    if (count <= 0) return;
    const key = toDayKey(new Date());
    setLog((prev) => ({ ...prev, [key]: (prev[key] || 0) + count }));
  }, []);

  const setLastRead = useCallback((surah: number, ayah: number) => {
    const next: LastRead = { surah, ayah, ts: Date.now() };
    setLastReadState(next);
    try {
      localStorage.setItem(LAST_READ_KEY, JSON.stringify(next));
    } catch {}
  }, []);

  const todayKey = toDayKey(new Date());
  const todayCount = log[todayKey] || 0;

  const streak = useMemo(() => computeStreak(log), [log]);

  const totalAyahs = useMemo(
    () => Object.values(log).reduce((sum, v) => sum + v, 0),
    [log]
  );

  return { log, logAyahs, lastRead, setLastRead, todayCount, streak, totalAyahs };
}
