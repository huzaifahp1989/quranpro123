import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "./i18n";
import { SettingsProvider } from "@/lib/settings";
import Home from "@/pages/Home";
import QuranReader from "@/pages/QuranReader";
import HadithBrowser from "@/pages/HadithBrowser";
import Assistant from "@/pages/Assistant";
import KidsLearning from "@/pages/KidsLearning";
import QuranicStories from "@/pages/QuranicStories";
import AllSurahs from "@/pages/AllSurahs";
import Fiqh from "@/pages/Fiqh";
import MemoQuran from "@/pages/MemoQuran";
import QuranDictionary from "@/pages/QuranDictionary";
import Books from "@/pages/Books";
import NotFound from "@/pages/not-found";
import LearningPaths from "@/pages/LearningPaths";
import ParentalControls from "@/pages/ParentalControls";
import Lectures from "@/pages/Lectures";
import Menu from "@/pages/Menu";
import Settings from "@/pages/Settings";
import HifzPlanner from "@/pages/HifzPlanner";
import Notes from "@/pages/Notes";
import Listen from "@/pages/Listen";
import ListenSync from "@/pages/ListenSync";
import Reciters from "@/pages/Reciters";
import Bookmarks from "@/pages/Bookmarks";
import JuzIndex from "@/pages/JuzIndex";
import Translations from "@/pages/Translations";
import ReadingGoals from "@/pages/ReadingGoals";
import ReadingHistory from "@/pages/ReadingHistory";
import LearningCenter from "@/pages/LearningCenter";
import Reminders from "@/pages/Reminders";
import OfflineDownloads from "@/pages/OfflineDownloads";
import About from "@/pages/About";
import { BottomNav } from "@/components/BottomNav";
import { PwaBanner } from "@/components/PwaBanner";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/read" component={QuranReader} />
      <Route path="/listen" component={Listen} />
      <Route path="/listen-sync" component={ListenSync} />
      <Route path="/reciters" component={Reciters} />
      <Route path="/bookmarks" component={Bookmarks} />
      <Route path="/juz" component={JuzIndex} />
      <Route path="/translations" component={Translations} />
      <Route path="/goals" component={ReadingGoals} />
      <Route path="/history" component={ReadingHistory} />
      <Route path="/reminders" component={Reminders} />
      <Route path="/offline" component={OfflineDownloads} />
      <Route path="/about" component={About} />
      <Route path="/menu" component={Menu} />
      <Route path="/settings" component={Settings} />
      <Route path="/hifz" component={HifzPlanner} />
      <Route path="/notes" component={Notes} />
      <Route path="/hadith" component={HadithBrowser} />
      <Route path="/assistant" component={Assistant} />
      <Route path="/kids" component={KidsLearning} />
      <Route path="/stories" component={QuranicStories} />
      <Route path="/surahs" component={AllSurahs} />
      <Route path="/fiqh" component={Fiqh} />
      <Route path="/memorize" component={MemoQuran} />
      <Route path="/dictionary" component={QuranDictionary} />
      <Route path="/books" component={Books} />
      <Route path="/paths" component={LearningPaths} />
      <Route path="/learn" component={LearningCenter} />
      <Route path="/parental" component={ParentalControls} />
      <Route path="/lectures" component={Lectures} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <I18nProvider>
          <TooltipProvider>
            <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-background font-sans antialiased">
              {/* Offline / install strips sit above the scroll area so they never cover content */}
              <PwaBanner />
              {/* Scroll area with a floating nav button that sits above the docked player */}
              <div className="relative min-h-0 flex-1">
                <div className="scrollbar-thin h-full overflow-y-auto overscroll-contain">
                  <Router />
                </div>
                <BottomNav />
              </div>
              {/* Docked player row — rendered here via portal so it never overlays content */}
              <div id="player-slot" className="shrink-0" />
            </div>
            <Toaster />
          </TooltipProvider>
        </I18nProvider>
      </SettingsProvider>
    </QueryClientProvider>
  );
}

export default App;
