import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Loader2, Book, Mic, ChevronLeft, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HadithCard } from "@/components/HadithCard";
import { TopNav } from "@/components/TopNav";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Hadith, HadithCollection } from "@shared/schema";
import { Skeleton } from "@/components/ui/skeleton";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  fetchHadithLanguages,
  fetchHadithRootCategories,
  fetchHadithCategories,
  fetchHadithList,
  fetchHadithDetail,
  HADITH_DEFAULT_LANGUAGE,
  type HadithCategory,
  type HadithListItem,
  type HadithDetail,
} from "@/lib/islamic-content";

interface HadithApiResponse {
  collection: string;
  hadiths: Hadith[];
  page: number;
  pageSize: number;
  hasMore: boolean;
}

function HadithDetailContent({ detail }: { detail: HadithDetail }) {
  return (
    <div className="space-y-4">
      {detail.hadeeth_intro && (
        <p className="text-sm text-muted-foreground">{detail.hadeeth_intro}</p>
      )}
      {detail.hadeeth_ar && (
        <p className="font-arabic text-xl leading-loose text-right" dir="rtl" data-testid="text-topic-hadith-arabic">
          {detail.hadeeth_ar}
        </p>
      )}
      {detail.hadeeth && (
        <p className="text-base leading-relaxed" data-testid="text-topic-hadith-translation">
          {detail.hadeeth}
        </p>
      )}
      {(detail.grade || detail.attribution) && (
        <div className="flex flex-wrap gap-2 pt-2">
          {detail.grade && <Badge variant="secondary">{detail.grade}</Badge>}
          {detail.attribution && <Badge variant="outline">{detail.attribution}</Badge>}
        </div>
      )}
      {detail.explanation && (
        <div className="pt-3 border-t border-border">
          <h4 className="text-sm font-medium text-muted-foreground mb-2">Explanation</h4>
          <p className="text-sm leading-relaxed">{detail.explanation}</p>
        </div>
      )}
      {detail.hints && detail.hints.length > 0 && (
        <div className="pt-3 border-t border-border">
          <h4 className="text-sm font-medium text-muted-foreground mb-2">Hints</h4>
          <ul className="list-disc pl-5 space-y-1 text-sm">
            {detail.hints.map((hint, i) => (
              <li key={i}>{hint}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function HadithBrowser() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCollection, setSelectedCollection] = useState("bukhari");
  const [page, setPage] = useState(1);
  const [accumulatedHadiths, setAccumulatedHadiths] = useState<Hadith[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Topics (HadeethEnc) mode state
  const [mode, setMode] = useState<"collections" | "topics">("collections");
  const [language, setLanguage] = useState<string>(HADITH_DEFAULT_LANGUAGE);
  const [selectedRootId, setSelectedRootId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [topicPage, setTopicPage] = useState(1);
  const [topicHadiths, setTopicHadiths] = useState<HadithListItem[]>([]);
  const [openHadithId, setOpenHadithId] = useState<string | null>(null);

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' | null;
    if (savedTheme) {
      setTheme(savedTheme);
    }
  }, []);

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
  };

  // Construct query parameters
  const queryParams = new URLSearchParams();
  queryParams.set('page', page.toString());
  if (searchQuery) {
    queryParams.set('search', searchQuery);
  }
  
  const { data, isLoading, isFetching } = useQuery<HadithApiResponse>({
    queryKey: ["hadiths", selectedCollection, page, searchQuery],
    enabled: selectedCollection !== "",
    queryFn: async () => {
      const HADITH_CDN = "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1";
      const isArabic = /[\u0600-\u06FF]/.test(searchQuery);
      const tryEdition = async (lang: string) => {
        const editionName = `${lang}-${selectedCollection}`;
        const r = await fetch(`${HADITH_CDN}/editions/${editionName}.json`);
        if (!r.ok) return null;
        const j = await r.json();
        return j?.hadiths || null;
      };

      let allHadiths = await tryEdition(isArabic ? "ara" : "eng");
      if (!allHadiths) {
        allHadiths = await tryEdition("eng");
      }
      allHadiths = allHadiths || [];

      if (searchQuery) {
        const sAr = searchQuery
          .replace(/[\u064B-\u0652]/g, '')
          .replace(/[\u0640\u061C\u200E\u200F]/g, '')
          .replace(/[ًٌٍَُِّْ]/g, '')
          .replace(/أ/g, 'ا')
          .replace(/إ/g, 'ا')
          .replace(/آ/g, 'ا')
          .replace(/ٱ/g, 'ا')
          .replace(/ة/g, 'ه')
          .replace(/ى/g, 'ي')
          .replace(/ئ/g, 'ي')
          .replace(/ؤ/g, 'و')
          .replace(/ء/g, '')
          .trim();
        const sEn = searchQuery.toLowerCase();
        allHadiths = allHadiths.filter((h: any) => {
          const t = (h.text || "");
          const tAr = t
            .replace(/[\u064B-\u0652]/g, '')
            .replace(/[\u0640\u061C\u200E\u200F]/g, '')
            .replace(/[ًٌٍَُِّْ]/g, '')
            .replace(/أ/g, 'ا')
            .replace(/إ/g, 'ا')
            .replace(/آ/g, 'ا')
            .replace(/ٱ/g, 'ا')
            .replace(/ة/g, 'ه')
            .replace(/ى/g, 'ي')
            .replace(/ئ/g, 'ي')
            .replace(/ؤ/g, 'و')
            .replace(/ء/g, '')
            .trim();
          return t.toLowerCase().includes(sEn) || tAr.includes(sAr) ||
            String(h.arabicnumber || "").includes(searchQuery) ||
            String(h.hadithnumber || "").includes(searchQuery);
        });
      }
      const pageSize = 20;
      const start = (page - 1) * pageSize;
      const end = start + pageSize;
      const paginated = allHadiths.slice(start, end);
      return {
        collection: selectedCollection,
        hadiths: paginated.map((h: any) => ({
          number: h.hadithnumber || h.arabicnumber,
          arabicText: /[\u0600-\u06FF]/.test(h.text || '') ? (h.text || '') : "",
          englishText: /[\u0600-\u06FF]/.test(h.text || '') ? "" : (h.text || ''),
          hadithNumber: String(h.hadithnumber || h.arabicnumber || ""),
          narrator: "",
          book: selectedCollection,
          collection: selectedCollection,
          urduText: "",
          reference: `${selectedCollection.charAt(0).toUpperCase() + selectedCollection.slice(1)} ${h.hadithnumber || h.arabicnumber || ""}`,
          grade: h.grades && h.grades.length > 0
            ? h.grades.map((g: any) => typeof g === 'object' ? `${g.name || ''}: ${g.grade || ''}`.trim() : String(g)).join(', ')
            : undefined
        })),
        page,
        pageSize,
        hasMore: end < allHadiths.length,
      } as HadithApiResponse;
    }
  });

  // Accumulate hadiths when new data arrives
  useEffect(() => {
    if (data?.hadiths) {
      if (page === 1) {
        // Reset accumulated hadiths for first page or new collection
        setAccumulatedHadiths(data.hadiths);
      } else {
        // Append new hadiths for subsequent pages
        setAccumulatedHadiths(prev => [...prev, ...data.hadiths]);
      }
    }
  }, [data, page]);

  const collections: HadithCollection[] = [
    { name: "bukhari", englishName: "Sahih al-Bukhari", numberOfHadiths: 7563 },
    { name: "muslim", englishName: "Sahih Muslim", numberOfHadiths: 7190 },
    { name: "abudawud", englishName: "Sunan Abu Dawud", numberOfHadiths: 5274 },
    { name: "tirmidhi", englishName: "Jami' At-Tirmidhi", numberOfHadiths: 3956 },
    { name: "ibnmajah", englishName: "Sunan Ibn Majah", numberOfHadiths: 4341 },
    { name: "nasai", englishName: "Sunan an-Nasa'i", numberOfHadiths: 5758 },
    { name: "malik", englishName: "Muwatta Malik", numberOfHadiths: 1826 },
  ];

  const handleLoadMore = () => {
    setPage(prev => prev + 1);
  };

  const handleCollectionChange = (value: string) => {
    setSelectedCollection(value);
    setPage(1); // Reset page when changing collection
    setAccumulatedHadiths([]); // Clear accumulated hadiths
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setPage(1); // Reset page when searching
    setAccumulatedHadiths([]); // Clear accumulated hadiths for search
  };

  // -------------------------------------------------------------------------
  // Topics mode (HadeethEnc API)
  // -------------------------------------------------------------------------
  const languagesQuery = useQuery({
    queryKey: ["hadith-languages"],
    queryFn: fetchHadithLanguages,
    enabled: mode === "topics",
  });

  const rootCategoriesQuery = useQuery({
    queryKey: ["hadith-root-categories", language],
    queryFn: () => fetchHadithRootCategories(language),
    enabled: mode === "topics",
  });

  const allCategoriesQuery = useQuery({
    queryKey: ["hadith-categories", language],
    queryFn: () => fetchHadithCategories(language),
    enabled: mode === "topics" && selectedRootId !== null,
  });

  const topicListQuery = useQuery({
    queryKey: ["hadith-topic-list", language, selectedCategoryId, topicPage],
    queryFn: () => fetchHadithList({ language, categoryId: selectedCategoryId!, page: topicPage }),
    enabled: mode === "topics" && selectedCategoryId !== null,
  });

  const selectedHadithQuery = useQuery({
    queryKey: ["hadith-detail", openHadithId, language],
    queryFn: () => fetchHadithDetail({ id: openHadithId!, language }),
    enabled: openHadithId !== null,
  });

  // Accumulate topic hadiths across pages, mirroring the collections Load-More pattern
  useEffect(() => {
    if (topicListQuery.data) {
      const items = topicListQuery.data.data;
      if (topicPage === 1) {
        setTopicHadiths(items);
      } else {
        setTopicHadiths(prev => [...prev, ...items]);
      }
    }
  }, [topicListQuery.data, topicPage]);

  const handleRootSelect = (rootId: string) => {
    setSelectedRootId(rootId);
    setSelectedCategoryId(rootId);
    setTopicPage(1);
    setTopicHadiths([]);
  };

  const handleCategorySelect = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
    setTopicPage(1);
    setTopicHadiths([]);
  };

  const handleBackToRoots = () => {
    setSelectedRootId(null);
    setSelectedCategoryId(null);
    setTopicPage(1);
    setTopicHadiths([]);
  };

  const handleLanguageChange = (value: string) => {
    setLanguage(value);
    setSelectedRootId(null);
    setSelectedCategoryId(null);
    setTopicPage(1);
    setTopicHadiths([]);
  };

  const handleTopicLoadMore = () => {
    setTopicPage(prev => prev + 1);
  };

  const selectedRoot: HadithCategory | undefined = (rootCategoriesQuery.data ?? []).find(
    (cat: HadithCategory) => cat.id === selectedRootId
  );
  const subCategories: HadithCategory[] = (allCategoriesQuery.data ?? []).filter(
    (cat: HadithCategory) => cat.parent_id === selectedRootId
  );
  const lastTopicPage = topicListQuery.data?.meta.last_page ?? 1;
  const visibleTopicHadiths: HadithListItem[] = searchQuery
    ? topicHadiths.filter((h: HadithListItem) =>
        h.title.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : topicHadiths;

  const hadiths = accumulatedHadiths;

  return (
    <div className="min-h-screen bg-background">
      <TopNav title="Hadith Collection" subtitle="Authentic Traditions of Prophet Muhammad ﷺ" theme={theme} onThemeToggle={toggleTheme} pageIcon="hadith" />
      
      <div className="sticky top-16 z-30 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-4">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground" />
              <Input
                placeholder="Search hadiths..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="pl-9 sm:pl-10 h-10 sm:h-12 text-sm sm:text-base"
                data-testid="input-search-hadith"
              />
            </div>
            <VoiceRecognitionButton
              verses={undefined}
              surahs={undefined}
              currentSurah={0}
              onNavigate={() => {}}
              mode="hadith"
              onHadithSearch={(q) => handleSearchChange(q)}
            />
          </div>

          <div className="flex items-center gap-2 mt-3">
            <div
              role="tablist"
              aria-label="Browsing mode"
              className="inline-flex items-center rounded-md bg-muted p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "collections"}
                aria-label="Browse hadith collections"
                onClick={() => setMode("collections")}
                data-testid="tab-mode-collections"
                className={cn(
                  "min-h-11 px-3 rounded-sm text-xs sm:text-sm font-medium transition-colors",
                  mode === "collections"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground"
                )}
              >
                Collections
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "topics"}
                aria-label="Browse hadith topics"
                onClick={() => setMode("topics")}
                data-testid="tab-mode-topics"
                className={cn(
                  "min-h-11 px-3 rounded-sm text-xs sm:text-sm font-medium transition-colors",
                  mode === "topics"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground"
                )}
              >
                Topics
              </button>
            </div>

            {mode === "topics" && (
              <Select value={language} onValueChange={handleLanguageChange}>
                <SelectTrigger
                  className="w-[160px] h-11"
                  aria-label="Select hadith language"
                  data-testid="select-hadith-language"
                >
                  <SelectValue placeholder="Language" />
                </SelectTrigger>
                <SelectContent>
                  {(languagesQuery.data ?? []).map((lang) => (
                    <SelectItem key={lang.code} value={lang.code}>
                      {lang.native}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8">
        
        {mode === "collections" && (
        <Tabs value={selectedCollection} onValueChange={handleCollectionChange}>
          <TabsList className="mb-6 flex-wrap h-auto gap-2">
            {collections.map((collection) => (
              <TabsTrigger
                key={collection.name}
                value={collection.name}
                data-testid={`tab-collection-${collection.name}`}
                className="text-xs sm:text-sm"
              >
                {collection.englishName}
              </TabsTrigger>
            ))}
          </TabsList>

          {collections.map((collection) => (
            <TabsContent key={collection.name} value={collection.name}>
              {isLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="p-6 rounded-lg border border-border">
                      <div className="flex items-center justify-between mb-4">
                        <Skeleton className="h-6 w-32" />
                        <Skeleton className="h-6 w-16" />
                      </div>
                      <Skeleton className="h-20 w-full mb-4" />
                      <Skeleton className="h-16 w-full mb-3" />
                      <Skeleton className="h-16 w-full" />
                    </div>
                  ))}
                </div>
              ) : hadiths && hadiths.length > 0 ? (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8" data-testid="container-hadiths">
                    {hadiths.map((hadith, index) => (
                      <HadithCard key={`${hadith.collection}-${hadith.hadithNumber}-${index}`} hadith={hadith} />
                    ))}
                  </div>
                  {data?.hasMore && (
                    <div className="flex justify-center">
                      <Button
                        onClick={handleLoadMore}
                        disabled={isFetching}
                        data-testid="button-load-more-hadiths"
                        variant="outline"
                        size="lg"
                      >
                        {isFetching ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Loading...
                          </>
                        ) : (
                          "Load More Hadiths"
                        )}
                      </Button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  {searchQuery ? (
                    <>
                      <Search className="w-16 h-16 text-muted-foreground/50 mb-4" />
                      <p className="text-lg font-medium mb-2">No hadiths found</p>
                      <p className="text-sm text-muted-foreground">
                        Try adjusting your search query
                      </p>
                    </>
                  ) : (
                    <>
                      <Book className="w-16 h-16 text-muted-foreground/50 mb-4" />
                      <p className="text-lg font-medium mb-2">
                        {collection.englishName}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {collection.numberOfHadiths} authentic hadiths
                      </p>
                    </>
                  )}
                </div>
              )}
            </TabsContent>
          ))}
        </Tabs>
        )}

        {mode === "topics" && (
          <div>
            {selectedRootId === null ? (
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <LayoutGrid className="w-5 h-5 text-muted-foreground" />
                  <h2 className="text-lg font-semibold">Browse Hadith by Topic</h2>
                </div>

                {rootCategoriesQuery.isLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="p-5 rounded-lg border border-border">
                        <Skeleton className="h-5 w-3/4 mb-3" />
                        <Skeleton className="h-4 w-1/3" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                    data-testid="container-hadith-topic-roots"
                  >
                    {(rootCategoriesQuery.data ?? []).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => handleRootSelect(cat.id)}
                        aria-label={`Browse topic: ${cat.title}`}
                        data-testid={`card-topic-root-${cat.id}`}
                        className="text-left w-full"
                      >
                        <Card className="p-5 h-full min-h-[88px] hover-elevate">
                          <h3 className="font-semibold mb-1">{cat.title}</h3>
                          <p className="text-sm text-muted-foreground">
                            {cat.hadeeths_count} hadiths
                          </p>
                        </Card>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2 mb-4">
                  <Button
                    variant="ghost"
                    onClick={handleBackToRoots}
                    aria-label="Back to all topics"
                    className="-ml-2 min-h-11"
                    data-testid="button-topics-back"
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    All Topics
                  </Button>
                  {selectedRoot && (
                    <span className="text-sm font-medium text-muted-foreground truncate">
                      {selectedRoot.title}
                    </span>
                  )}
                </div>

                <div
                  className="flex flex-wrap gap-2 mb-6"
                  role="group"
                  aria-label="Subcategories"
                >
                  <Button
                    variant={selectedCategoryId === selectedRootId ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleCategorySelect(selectedRootId)}
                    aria-pressed={selectedCategoryId === selectedRootId}
                    aria-label="Show all hadiths in this topic"
                    className="min-h-11"
                  >
                    All
                  </Button>
                  {subCategories.map((cat) => (
                    <Button
                      key={cat.id}
                      variant={selectedCategoryId === cat.id ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleCategorySelect(cat.id)}
                      aria-pressed={selectedCategoryId === cat.id}
                      aria-label={`Filter by ${cat.title}`}
                      className="min-h-11"
                    >
                      {cat.title}
                    </Button>
                  ))}
                </div>

                {topicListQuery.isLoading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="p-5 rounded-lg border border-border">
                        <Skeleton className="h-4 w-full mb-2" />
                        <Skeleton className="h-4 w-2/3" />
                      </div>
                    ))}
                  </div>
                ) : visibleTopicHadiths.length > 0 ? (
                  <>
                    <div
                      className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8"
                      data-testid="container-hadith-topic-list"
                    >
                      {visibleTopicHadiths.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => setOpenHadithId(h.id)}
                          aria-label={`Open hadith: ${h.title}`}
                          data-testid={`card-topic-hadith-${h.id}`}
                          className="text-left w-full"
                        >
                          <Card className="p-5 h-full hover-elevate">
                            <p className="text-sm sm:text-base font-medium leading-relaxed">
                              {h.title}
                            </p>
                          </Card>
                        </button>
                      ))}
                    </div>

                    {lastTopicPage > topicPage && (
                      <div className="flex justify-center">
                        <Button
                          onClick={handleTopicLoadMore}
                          disabled={topicListQuery.isFetching}
                          variant="outline"
                          size="lg"
                          data-testid="button-load-more-topics"
                        >
                          {topicListQuery.isFetching ? (
                            <>
                              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                              Loading...
                            </>
                          ) : (
                            "Load More Hadiths"
                          )}
                        </Button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center py-16 text-center">
                    {searchQuery ? (
                      <>
                        <Search className="w-16 h-16 text-muted-foreground/50 mb-4" />
                        <p className="text-lg font-medium mb-2">No hadiths found</p>
                        <p className="text-sm text-muted-foreground">
                          Try adjusting your search query
                        </p>
                      </>
                    ) : (
                      <>
                        <Book className="w-16 h-16 text-muted-foreground/50 mb-4" />
                        <p className="text-lg font-medium mb-2">No hadiths available</p>
                        <p className="text-sm text-muted-foreground">
                          Try another topic or language
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <Dialog
          open={openHadithId !== null}
          onOpenChange={(open) => {
            if (!open) setOpenHadithId(null);
          }}
        >
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="pr-8 text-left">
                {selectedHadithQuery.data?.title ?? "Hadith"}
              </DialogTitle>
            </DialogHeader>

            {selectedHadithQuery.isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : selectedHadithQuery.data ? (
              <HadithDetailContent detail={selectedHadithQuery.data} />
            ) : (
              <p className="text-sm text-muted-foreground">Unable to load this hadith.</p>
            )}
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
import { VoiceRecognitionButton } from "@/components/VoiceRecognitionButton";
