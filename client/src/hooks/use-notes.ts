import { useCallback, useEffect, useMemo, useState } from "react";
import { nanoid } from "nanoid";

export interface AyahNote {
  id: string;
  surah: number;
  ayah: number;
  text: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

const NOTES_KEY = "ayahNotes";

function loadNotes(): AyahNote[] {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AyahNote[]) : [];
  } catch {
    return [];
  }
}

export function useNotes() {
  const [notes, setNotes] = useState<AyahNote[]>(() => loadNotes());

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch {}
  }, [notes]);

  const addNote = useCallback((surah: number, ayah: number, text: string, tags: string[] = []) => {
    const now = new Date().toISOString();
    const note: AyahNote = {
      id: nanoid(),
      surah,
      ayah,
      text: text.trim(),
      tags: tags.map((t) => t.trim()).filter(Boolean),
      createdAt: now,
      updatedAt: now,
    };
    setNotes((prev) => [...prev, note]);
    return note.id;
  }, []);

  const updateNote = useCallback(
    (id: string, patch: Partial<Pick<AyahNote, "text" | "tags">>) => {
      setNotes((prev) =>
        prev.map((n) =>
          n.id === id
            ? {
                ...n,
                ...patch,
                tags: patch.tags ? patch.tags.map((t) => t.trim()).filter(Boolean) : n.tags,
                updatedAt: new Date().toISOString(),
              }
            : n
        )
      );
    },
    []
  );

  const deleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const noteFor = useCallback(
    (surah: number, ayah: number) => notes.find((n) => n.surah === surah && n.ayah === ayah),
    [notes]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [notes]);

  return { notes, addNote, updateNote, deleteNote, noteFor, allTags };
}

// Read bookmark entries written by the Quran reader (shared localStorage shape)
export interface BookmarkEntry {
  surah: number;
  ayah: number;
}

export function readBookmarks(): BookmarkEntry[] {
  try {
    const raw = localStorage.getItem("bookmarkedVerses");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (b) => b && typeof b.surah === "number" && typeof b.ayah === "number"
      );
    }
    return [];
  } catch {
    return [];
  }
}
