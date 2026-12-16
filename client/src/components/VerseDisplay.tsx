import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { BookmarkIcon, Play, Volume2, Copy, Share2, StickyNote, Eye, EyeOff, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VerseWithTranslations } from "@shared/schema";
import { cn } from "@/lib/utils";
import { playTranslationAudio } from "@/lib/speech";
import { useSettings } from "@/lib/settings";
import { useToast } from "@/hooks/use-toast";

interface VerseDisplayProps {
  verse: VerseWithTranslations;
  isHighlighted?: boolean;
  isBookmarked?: boolean;
  hasNote?: boolean;
  memorizeMode?: boolean;
  onVerseClick?: (verseNumber: number) => void;
  onPlayClick?: (verseNumberInSurah: number) => void;
  onBookmarkClick?: (ayahNumberInSurah: number) => void;
  onNoteClick?: (ayahNumberInSurah: number) => void;
}

export function VerseDisplay({
  verse,
  isHighlighted,
  isBookmarked,
  hasNote,
  memorizeMode,
  onVerseClick,
  onPlayClick,
  onBookmarkClick,
  onNoteClick,
}: VerseDisplayProps) {
  const { ayah, urduTranslation, englishTranslation } = verse;
  const { settings } = useSettings();
  const { toast } = useToast();
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [memorizeMode]);

  const hidden = Boolean(memorizeMode) && !revealed;

  const handlePlayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onPlayClick?.(ayah.numberInSurah);
  };

  const buildPlainText = () => {
    const parts = [`${ayah.text}`, `— ${ayah.surah?.englishName || ""} ${ayah.surah?.number ?? ""}:${ayah.numberInSurah}`];
    if (urduTranslation) parts.push(urduTranslation.text);
    if (englishTranslation) parts.push(englishTranslation.text);
    return parts.filter(Boolean).join("\n\n");
  };

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(buildPlainText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast({ title: "Copy failed", description: "Clipboard is not available in this browser." });
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const link = `${window.location.origin}/?surah=${ayah.surah?.number}&ayah=${ayah.numberInSurah}`;
    const text = `${buildPlainText()}\n\n${link}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Quran verse", text, url: link });
      } else {
        await navigator.clipboard.writeText(text);
        toast({ title: "Verse copied", description: "Sharing is not supported, so the verse was copied instead." });
      }
    } catch {
      /* user cancelled */
    }
  };

  const arabicFontSize = `calc(${settings.arabicFontScale} * clamp(1.75rem, 5vw, 3rem))`;
  const urduFontSize = `calc(${settings.translationFontScale} * clamp(1.125rem, 2.2vw, 1.25rem))`;
  const englishFontSize = `calc(${settings.translationFontScale} * clamp(1rem, 2vw, 1.125rem))`;

  return (
    <div
      className={cn(
        "group relative mb-8 sm:mb-12 p-6 sm:p-8 rounded-2xl border transition-all hover:shadow-md bg-card",
        isHighlighted
          ? "border-primary/50 shadow-sm ring-1 ring-primary/20"
          : "border-border/60 shadow-sm"
      )}
      data-testid={`verse-${ayah.numberInSurah}`}
      data-verse-number={ayah.numberInSurah}
      onClick={(e) => {
        e.stopPropagation();
        onVerseClick?.(ayah.numberInSurah);
      }}
    >
      <div className="flex items-start justify-between gap-4 mb-3">
        <Badge
          variant="outline"
          className="rounded-full h-7 w-7 flex items-center justify-center font-medium shrink-0 text-xs"
          data-testid={`badge-verse-number-${ayah.numberInSurah}`}
        >
          {ayah.numberInSurah}
        </Badge>
        <div className="flex items-center gap-1">
          <button
            className="p-2 rounded-full hover-elevate transition-all"
            onClick={handlePlayClick}
            data-testid={`button-play-verse-${ayah.numberInSurah}`}
            aria-label="Play verse"
          >
            <Play className="w-4 h-4 text-primary fill-primary" />
          </button>
          <button
            className="p-2 rounded-full hover-elevate transition-all"
            onClick={(e) => { e.stopPropagation(); onNoteClick?.(ayah.numberInSurah); }}
            aria-label="Add note"
            data-testid={`button-note-${ayah.numberInSurah}`}
          >
            <StickyNote className={cn("w-4 h-4", hasNote ? "text-primary fill-primary/20" : "text-muted-foreground")} />
          </button>
          <button
            className="p-2 rounded-full hover-elevate transition-all"
            onClick={handleCopy}
            aria-label="Copy verse"
          >
            {copied ? <Check className="w-4 h-4 text-primary" /> : <Copy className="w-4 h-4 text-muted-foreground" />}
          </button>
          <button
            className="p-2 rounded-full hover-elevate transition-all"
            onClick={handleShare}
            aria-label="Share verse"
          >
            <Share2 className="w-4 h-4 text-muted-foreground" />
          </button>
          {memorizeMode && (
            <button
              className="p-2 rounded-full hover-elevate transition-all"
              onClick={(e) => { e.stopPropagation(); setRevealed((v) => !v); }}
              aria-label={revealed ? "Hide verse" : "Reveal verse"}
            >
              {revealed ? <EyeOff className="w-4 h-4 text-primary" /> : <Eye className="w-4 h-4 text-primary" />}
            </button>
          )}
          <button
            className={cn("p-2 rounded-full hover-elevate transition-all", !isBookmarked && "opacity-60 group-hover:opacity-100")}
            onClick={(e) => { e.stopPropagation(); onBookmarkClick?.(ayah.numberInSurah); }}
            data-testid={`button-bookmark-${ayah.numberInSurah}`}
            aria-label="Bookmark verse"
          >
            <BookmarkIcon className={cn("w-4 h-4", isBookmarked ? "text-primary fill-primary" : "text-muted-foreground")} />
          </button>
        </div>
      </div>

      <div className="space-y-8">
        <div
          className={cn(
            "font-arabic text-right arabic-verse py-2 transition-all",
            hidden && "blur-md select-none cursor-pointer"
          )}
          style={{ fontSize: arabicFontSize, lineHeight: settings.lineHeight }}
          dir="rtl"
          lang="ar"
          data-testid={`text-arabic-${ayah.numberInSurah}`}
          onClick={hidden ? (e) => { e.stopPropagation(); setRevealed(true); } : undefined}
        >
          {ayah.text}
        </div>

        {settings.showUrdu && urduTranslation && (
          <div className="pt-6 border-t border-border/40">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-primary/80 uppercase tracking-wider bg-primary/10 px-2 py-1 rounded-md">
                Urdu
              </span>
              <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); playTranslationAudio(ayah.number, 'ur', urduTranslation.text); }} className="h-8 px-3 gap-2 rounded-full hover:bg-primary/10 text-muted-foreground hover:text-primary">
                <Volume2 className="w-4 h-4" />
                <span className="text-xs font-medium">Listen</span>
              </Button>
            </div>
            <p
              className={cn("leading-loose text-card-foreground/90 font-serif transition-all", hidden && "blur-sm select-none")}
              style={{ fontSize: urduFontSize }}
              dir="rtl"
              data-testid={`text-urdu-${ayah.numberInSurah}`}
            >
              {urduTranslation.text}
            </p>
          </div>
        )}

        {settings.showEnglish && englishTranslation && (
          <div className="pt-6 border-t border-border/40">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-primary/80 uppercase tracking-wider bg-primary/10 px-2 py-1 rounded-md">
                English
              </span>
              <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); playTranslationAudio(ayah.number, 'en', englishTranslation.text); }} className="h-8 px-3 gap-2 rounded-full hover:bg-primary/10 text-muted-foreground hover:text-primary">
                <Volume2 className="w-4 h-4" />
                <span className="text-xs font-medium">Listen</span>
              </Button>
            </div>
            <p
              className={cn("leading-relaxed text-card-foreground/90 transition-all", hidden && "blur-sm select-none")}
              style={{ fontSize: englishFontSize }}
              data-testid={`text-english-${ayah.numberInSurah}`}
            >
              {englishTranslation.text}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
