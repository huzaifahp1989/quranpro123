import { useEffect, useMemo, useState } from "react";
import {
  BookmarkIcon,
  Play,
  Pause,
  Volume2,
  Copy,
  Share2,
  StickyNote,
  Eye,
  EyeOff,
  Check,
} from "lucide-react";
import { VerseWithTranslations } from "@shared/schema";
import { cn } from "@/lib/utils";
import { playTranslationAudio } from "@/lib/speech";
import { parseTajweed, TAJWEED_COLORS } from "@/lib/tajweed";
import { useSettings } from "@/lib/settings";
import { useToast } from "@/hooks/use-toast";

interface VerseDisplayProps {
  verse: VerseWithTranslations;
  isHighlighted?: boolean;
  isPlaying?: boolean;
  isBookmarked?: boolean;
  hasNote?: boolean;
  memorizeMode?: boolean;
  showSurahName?: boolean;
  onVerseClick?: (verseNumber: number) => void;
  onPlayClick?: (verseNumberInSurah: number) => void;
  onBookmarkClick?: (ayahNumberInSurah: number) => void;
  onNoteClick?: (ayahNumberInSurah: number) => void;
}

export function VerseDisplay({
  verse,
  isHighlighted,
  isPlaying,
  isBookmarked,
  hasNote,
  memorizeMode,
  showSurahName,
  onVerseClick,
  onPlayClick,
  onBookmarkClick,
  onNoteClick,
}: VerseDisplayProps) {
  const { ayah, urduTranslation, englishTranslation, quranEncTranslation, quranEncAudio } = verse;
  const { settings } = useSettings();
  const { toast } = useToast();
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setRevealed(false);
  }, [memorizeMode]);

  const hidden = Boolean(memorizeMode) && !revealed;
  const surahRef = `${ayah.surah?.englishName || ""} ${ayah.surah?.number ?? ""}:${ayah.numberInSurah}`.trim();

  // Tajweed colour-coding: parse the annotated text into coloured tokens. The
  // reference colours are tuned for light paper, so brighten them on dark
  // surfaces (dark theme or the "night" reading background).
  const tajweedTokens = useMemo(
    () => (settings.showTajweed && ayah.tajweedText ? parseTajweed(ayah.tajweedText) : null),
    [settings.showTajweed, ayah.tajweedText]
  );
  const darkSurface = settings.theme === "dark" || settings.readerBg === "night";

  const handlePlayClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onPlayClick?.(ayah.numberInSurah);
  };

  const buildPlainText = () => {
    const parts = [`${ayah.text}`, `— ${surahRef}`];
    if (quranEncTranslation) parts.push(quranEncTranslation.text);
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
    const link = `${window.location.origin}/read?surah=${ayah.surah?.number}&ayah=${ayah.numberInSurah}`;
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

  const handleQuranEncListen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (quranEncAudio) {
      // Per-ayah translated recitation served through our QuranEnc audio proxy.
      const audio = new Audio(quranEncAudio);
      audio.play().catch(() => {
        toast({ title: "Playback failed", description: "Could not play the translated recitation." });
      });
    } else if (quranEncTranslation) {
      playTranslationAudio(ayah.number, quranEncTranslation.language || "en", quranEncTranslation.text);
    }
  };

  const arabicFontSize = `calc(${settings.arabicFontScale} * clamp(1.6rem, 5.5vw, 2.85rem))`;
  const urduFontSize = `calc(${settings.translationFontScale} * clamp(1.0625rem, 2.2vw, 1.25rem))`;
  const englishFontSize = `calc(${settings.translationFontScale} * clamp(1rem, 2vw, 1.125rem))`;

  const actionBtn =
    "flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <article
      className={cn(
        "group relative mb-4 rounded-3xl border bg-card p-4 shadow-card transition-all duration-300 sm:mb-6 sm:p-6",
        isHighlighted
          ? "border-primary/45 ring-2 ring-primary/15"
          : "border-border/60 hover:border-primary/25 hover:shadow-lift"
      )}
      data-testid={`verse-${ayah.numberInSurah}`}
      data-verse-number={ayah.numberInSurah}
      aria-label={`Ayah ${ayah.numberInSurah}`}
      onClick={(e) => {
        e.stopPropagation();
        onVerseClick?.(ayah.numberInSurah);
      }}
    >
      {/* Highlight side accent */}
      {isHighlighted && (
        <span className="absolute inset-y-6 left-0 w-1 rounded-full bg-brand-gradient" aria-hidden />
      )}

      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="flex h-8 min-w-8 items-center justify-center rounded-full border border-gold/40 bg-gold/10 px-2 text-xs font-bold text-foreground/80"
            data-testid={`badge-verse-number-${ayah.numberInSurah}`}
          >
            {ayah.numberInSurah}
          </span>
          {showSurahName && ayah.surah?.englishName && (
            <span className="truncate text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {ayah.surah.number}. {ayah.surah.englishName}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button className={actionBtn} onClick={handlePlayClick} aria-label="Play ayah" data-testid={`button-play-verse-${ayah.numberInSurah}`}>
            {isPlaying ? <Pause className="h-[18px] w-[18px] fill-current text-primary" /> : <Play className="h-[18px] w-[18px] fill-current" />}
          </button>
          <button
            className={cn(actionBtn, hasNote && "text-primary")}
            onClick={(e) => { e.stopPropagation(); onNoteClick?.(ayah.numberInSurah); }}
            aria-label="Add note"
            data-testid={`button-note-${ayah.numberInSurah}`}
          >
            <StickyNote className={cn("h-[18px] w-[18px]", hasNote && "fill-primary/20")} />
          </button>
          <button className={actionBtn} onClick={handleCopy} aria-label="Copy ayah">
            {copied ? <Check className="h-[18px] w-[18px] text-primary" /> : <Copy className="h-[18px] w-[18px]" />}
          </button>
          <button className={actionBtn} onClick={handleShare} aria-label="Share ayah">
            <Share2 className="h-[18px] w-[18px]" />
          </button>
          {memorizeMode && (
            <button
              className={actionBtn}
              onClick={(e) => { e.stopPropagation(); setRevealed((v) => !v); }}
              aria-label={revealed ? "Hide ayah" : "Reveal ayah"}
            >
              {revealed ? <EyeOff className="h-[18px] w-[18px] text-primary" /> : <Eye className="h-[18px] w-[18px] text-primary" />}
            </button>
          )}
          <button
            className={cn(actionBtn, isBookmarked ? "text-primary" : "sm:opacity-60 sm:group-hover:opacity-100")}
            onClick={(e) => { e.stopPropagation(); onBookmarkClick?.(ayah.numberInSurah); }}
            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark ayah"}
            data-testid={`button-bookmark-${ayah.numberInSurah}`}
          >
            <BookmarkIcon className={cn("h-[18px] w-[18px]", isBookmarked && "fill-primary")} />
          </button>
        </div>
      </div>

      <div className="space-y-3 sm:space-y-4">
        <p
          className={cn(
            "arabic-display py-1 text-right transition-all",
            hidden && "cursor-pointer select-none blur-md"
          )}
          style={{ fontSize: arabicFontSize, lineHeight: settings.lineHeight }}
          dir="rtl"
          lang="ar"
          data-testid={`text-arabic-${ayah.numberInSurah}`}
          onClick={hidden ? (e) => { e.stopPropagation(); setRevealed(true); } : undefined}
        >
          {tajweedTokens ? (
            <span data-testid={`text-tajweed-${ayah.numberInSurah}`}>
              {tajweedTokens.map((token, i) =>
                token.rule ? (
                  <span
                    key={i}
                    style={{
                      color: TAJWEED_COLORS[token.rule],
                      ...(darkSurface ? { filter: "brightness(1.7) saturate(1.15)" } : null),
                    }}
                    data-tajweed={token.rule}
                  >
                    {token.text}
                  </span>
                ) : (
                  <span key={i}>{token.text}</span>
                )
              )}
            </span>
          ) : (
            ayah.text
          )}
          <span className="mx-1 inline-flex h-7 w-7 translate-y-[-2px] items-center justify-center rounded-full border border-gold/50 bg-gold/10 align-middle text-[11px] font-bold text-foreground/70" aria-hidden>
            {ayah.numberInSurah}
          </span>
        </p>

        {quranEncTranslation && (
          <div className="rounded-2xl bg-muted/40 p-3 sm:p-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-primary/80">
                QuranEnc · {quranEncTranslation.translator || "Translation"}
              </span>
              <button
                className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                onClick={handleQuranEncListen}
                aria-label="Listen to translated recitation"
                data-testid={`button-listen-quranenc-${ayah.numberInSurah}`}
              >
                <Volume2 className="h-4 w-4" />
                Listen
              </button>
            </div>
            <p
              className={cn("leading-relaxed text-card-foreground/90 transition-all", hidden && "select-none blur-sm")}
              style={{ fontSize: englishFontSize }}
              dir="auto"
              data-testid={`text-quranenc-${ayah.numberInSurah}`}
            >
              {quranEncTranslation.text}
            </p>
          </div>
        )}

        {!quranEncTranslation && settings.showUrdu && urduTranslation && (
          <div className="rounded-2xl bg-muted/40 p-3 sm:p-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-primary/80">
                Urdu · Fateh Muhammad Jalandhry
              </span>
              <button
                className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                onClick={(e) => { e.stopPropagation(); playTranslationAudio(ayah.number, "ur", urduTranslation.text); }}
                aria-label="Listen to Urdu translation"
              >
                <Volume2 className="h-4 w-4" />
                Listen
              </button>
            </div>
            <p
              className={cn("font-serif leading-loose text-card-foreground/90 transition-all", hidden && "select-none blur-sm")}
              style={{ fontSize: urduFontSize }}
              dir="rtl"
              data-testid={`text-urdu-${ayah.numberInSurah}`}
            >
              {urduTranslation.text}
            </p>
          </div>
        )}

        {!quranEncTranslation && settings.showEnglish && englishTranslation && (
          <div className="rounded-2xl bg-muted/40 p-3 sm:p-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-widest text-primary/80">
                English · Sahih International
              </span>
              <button
                className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary"
                onClick={(e) => { e.stopPropagation(); playTranslationAudio(ayah.number, "en", englishTranslation.text); }}
                aria-label="Listen to English translation"
              >
                <Volume2 className="h-4 w-4" />
                Listen
              </button>
            </div>
            <p
              className={cn("leading-relaxed text-card-foreground/90 transition-all", hidden && "select-none blur-sm")}
              style={{ fontSize: englishFontSize }}
              data-testid={`text-english-${ayah.numberInSurah}`}
            >
              {englishTranslation.text}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}
