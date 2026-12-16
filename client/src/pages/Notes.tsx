import { useMemo, useState } from "react";
import { Link } from "wouter";
import { StickyNote, Bookmark, Download, Trash2, Pencil, Check, X, Tag, Search } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { useSettings } from "@/lib/settings";
import { useNotes, readBookmarks } from "@/hooks/use-notes";

function download(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function Notes() {
  const { settings, toggleTheme } = useSettings();
  const { notes, updateNote, deleteNote } = useNotes();
  const [bookmarks, setBookmarks] = useState(() => readBookmarks());
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [draftTags, setDraftTags] = useState("");

  const allTags = useMemo(() => {
    const set = new Set<string>();
    notes.forEach((n) => n.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [notes]);

  const filtered = useMemo(() => {
    return notes
      .filter((n) => (activeTag ? n.tags.includes(activeTag) : true))
      .filter((n) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          n.text.toLowerCase().includes(q) ||
          n.tags.some((t) => t.toLowerCase().includes(q)) ||
          `${n.surah}:${n.ayah}`.includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, activeTag, search]);

  const startEdit = (id: string) => {
    const note = notes.find((n) => n.id === id);
    if (!note) return;
    setEditingId(id);
    setDraftText(note.text);
    setDraftTags(note.tags.join(", "));
  };

  const saveEdit = () => {
    if (!editingId) return;
    updateNote(editingId, {
      text: draftText,
      tags: draftTags.split(",").map((t) => t.trim()).filter(Boolean),
    });
    setEditingId(null);
  };

  const exportNotesJSON = () => {
    download("quran-notes.json", JSON.stringify(notes, null, 2), "application/json");
  };

  const exportBookmarksCSV = () => {
    const header = "surah,ayah,link\n";
    const rows = bookmarks
      .map((b) => `${b.surah},${b.ayah},${window.location.origin}/?surah=${b.surah}&ayah=${b.ayah}`)
      .join("\n");
    download("quran-bookmarks.csv", header + rows, "text/csv");
  };

  const exportBookmarksJSON = () => {
    download("quran-bookmarks.json", JSON.stringify(bookmarks, null, 2), "application/json");
  };

  return (
    <div className="min-h-screen bg-background pb-24">
      <TopNav title="Notes & Bookmarks" subtitle="Your study annotations" theme={settings.theme} onThemeToggle={toggleTheme} pageIcon="quran" />

      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-full bg-primary/10 text-primary"><StickyNote className="w-6 h-6" /></div>
          <div>
            <h1 className="text-2xl font-bold">Notes &amp; Bookmarks</h1>
            <p className="text-sm text-muted-foreground">All data is stored in your browser.</p>
          </div>
        </div>

        {/* Notes */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <CardTitle className="flex items-center gap-2"><StickyNote className="w-5 h-5 text-primary" /> Ayah notes ({notes.length})</CardTitle>
                <CardDescription>Annotate verses and tag them for later study</CardDescription>
              </div>
              <Button size="sm" variant="outline" className="gap-1" onClick={exportNotesJSON} disabled={notes.length === 0}>
                <Download className="w-4 h-4" /> Export JSON
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Search notes…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant={activeTag === null ? "default" : "outline"} onClick={() => setActiveTag(null)}>All</Button>
                {allTags.map((tag) => (
                  <Button key={tag} size="sm" variant={activeTag === tag ? "default" : "outline"} onClick={() => setActiveTag(tag)} className="gap-1">
                    <Tag className="w-3 h-3" />{tag}
                  </Button>
                ))}
              </div>
            )}

            <Separator />

            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">
                No notes yet. Open the Quran reader and tap the note icon on any verse to add one.
              </p>
            ) : (
              <div className="space-y-3">
                {filtered.map((note) => (
                  <div key={note.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <Link href={`/?surah=${note.surah}&ayah=${note.ayah}`}>
                        <Badge variant="outline" className="cursor-pointer hover:bg-accent">Surah {note.surah} : {note.ayah}</Badge>
                      </Link>
                      <div className="flex gap-1">
                        {editingId === note.id ? (
                          <>
                            <Button size="icon" variant="ghost" onClick={saveEdit} aria-label="Save"><Check className="w-4 h-4 text-primary" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => setEditingId(null)} aria-label="Cancel"><X className="w-4 h-4" /></Button>
                          </>
                        ) : (
                          <>
                            <Button size="icon" variant="ghost" onClick={() => startEdit(note.id)} aria-label="Edit"><Pencil className="w-4 h-4" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => deleteNote(note.id)} aria-label="Delete"><Trash2 className="w-4 h-4 text-destructive" /></Button>
                          </>
                        )}
                      </div>
                    </div>
                    {editingId === note.id ? (
                      <div className="space-y-2">
                        <textarea
                          className="w-full min-h-[80px] rounded-md border border-input bg-background p-2 text-sm"
                          value={draftText}
                          onChange={(e) => setDraftText(e.target.value)}
                        />
                        <Input placeholder="tags, comma, separated" value={draftTags} onChange={(e) => setDraftTags(e.target.value)} />
                      </div>
                    ) : (
                      <>
                        <p className="text-sm whitespace-pre-wrap">{note.text}</p>
                        {note.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {note.tags.map((t) => <Badge key={t} variant="secondary" className="text-[10px]">{t}</Badge>)}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Bookmarks */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <CardTitle className="flex items-center gap-2"><Bookmark className="w-5 h-5 text-primary" /> Bookmarks ({bookmarks.length})</CardTitle>
                <CardDescription>Verses you bookmarked in the reader</CardDescription>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="gap-1" onClick={exportBookmarksCSV} disabled={bookmarks.length === 0}>
                  <Download className="w-4 h-4" /> CSV
                </Button>
                <Button size="sm" variant="outline" className="gap-1" onClick={exportBookmarksJSON} disabled={bookmarks.length === 0}>
                  <Download className="w-4 h-4" /> JSON
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {bookmarks.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6 text-center">No bookmarks yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {bookmarks.map((b) => (
                  <Link key={`${b.surah}-${b.ayah}`} href={`/?surah=${b.surah}&ayah=${b.ayah}`}>
                    <Badge variant="outline" className="cursor-pointer hover:bg-accent px-3 py-1.5">
                      {b.surah}:{b.ayah}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
