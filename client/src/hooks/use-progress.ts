import { useEffect, useMemo, useState } from "react";

type ProgressRecord = {
  qaidahCompletedLessons: string[];
  kidsQuizScores: number[];
  kidsPracticeSessions: number;
  usageSecondsKids: number;
  certificates: { courseId: string; issuedAt: string }[];
};

const defaultProgress: ProgressRecord = {
  qaidahCompletedLessons: [],
  kidsQuizScores: [],
  kidsPracticeSessions: 0,
  usageSecondsKids: 0,
  certificates: [],
};

function load(): ProgressRecord {
  try {
    const raw = localStorage.getItem("progress");
    if (!raw) return defaultProgress;
    const parsed = JSON.parse(raw);
    return { ...defaultProgress, ...parsed } as ProgressRecord;
  } catch {
    return defaultProgress;
  }
}

function save(p: ProgressRecord) {
  try { localStorage.setItem("progress", JSON.stringify(p)); } catch {}
}

export function useProgress() {
  const [progress, setProgress] = useState<ProgressRecord>(() => load());

  useEffect(() => { save(progress); }, [progress]);

  const addQaidahLesson = (id: string) => {
    setProgress(prev => {
      if (prev.qaidahCompletedLessons.includes(id)) return prev;
      return { ...prev, qaidahCompletedLessons: [...prev.qaidahCompletedLessons, id] };
    });
  };

  const addQuizScore = (score: number) => {
    setProgress(prev => ({ ...prev, kidsQuizScores: [...prev.kidsQuizScores, score] }));
  };

  const addPracticeSession = () => {
    setProgress(prev => ({ ...prev, kidsPracticeSessions: prev.kidsPracticeSessions + 1 }));
  };

  const trackKidsUsage = (seconds: number) => {
    setProgress(prev => ({ ...prev, usageSecondsKids: prev.usageSecondsKids + seconds }));
  };

  const issueCertificate = (courseId: string) => {
    setProgress(prev => ({ ...prev, certificates: [...prev.certificates, { courseId, issuedAt: new Date().toISOString() }] }));
  };

  const achievements = useMemo(() => {
    const badges: { id: string; title: string; description: string }[] = [];
    if (progress.qaidahCompletedLessons.length >= 5) badges.push({ id: "qaidah-5", title: "Qaidah Starter", description: "5 lessons completed" });
    if (progress.qaidahCompletedLessons.length >= 15) badges.push({ id: "qaidah-15", title: "Qaidah Explorer", description: "15 lessons completed" });
    if (progress.qaidahCompletedLessons.length >= 25) badges.push({ id: "qaidah-25", title: "Qaidah Master", description: "25 lessons completed" });
    const avg = progress.kidsQuizScores.length ? Math.round(progress.kidsQuizScores.reduce((a,b)=>a+b,0)/progress.kidsQuizScores.length) : 0;
    if (avg >= 80) badges.push({ id: "quiz-80", title: "Quiz Champion", description: "Average score ≥ 80%" });
    if (progress.kidsPracticeSessions >= 10) badges.push({ id: "practice-10", title: "Daily Learner", description: "10 practice sessions" });
    return badges;
  }, [progress]);

  return { progress, addQaidahLesson, addQuizScore, addPracticeSession, trackKidsUsage, issueCertificate, achievements };
}
