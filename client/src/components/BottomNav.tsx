import { useState } from "react";
import { Link, useLocation } from "wouter";
import { BookOpen, Headphones, Home, Bookmark, LayoutGrid, Sparkles } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const navItems = [
  { name: "Home", href: "/", icon: Home },
  { name: "Read", href: "/read", icon: BookOpen },
  { name: "Listen", href: "/listen", icon: Headphones },
  { name: "Follow Along", href: "/listen-sync", icon: Sparkles },
  { name: "Bookmarks", href: "/bookmarks", icon: Bookmark },
  { name: "More", href: "/menu", icon: LayoutGrid },
];

/**
 * Mobile navigation: instead of a permanent bottom bar, a single floating icon
 * sits above the docked player. Tapping it opens the navigation menu so the
 * full page stays visible while reading or listening.
 */
export function BottomNav() {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location === href || location.startsWith(`${href}/`);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open navigation menu"
        aria-haspopup="menu"
        data-testid="btn-floating-nav"
        className="absolute bottom-4 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-brand-gradient text-white shadow-card ring-1 ring-primary/30 transition-transform hover:scale-105 active:scale-95 lg:hidden"
      >
        <LayoutGrid className="h-6 w-6" />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="rounded-t-3xl pb-safe">
          <SheetHeader className="text-left">
            <SheetTitle className="font-display">Navigate</SheetTitle>
          </SheetHeader>
          <div className="mt-5 grid grid-cols-2 gap-3 pb-2">
            {navItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
                  <div
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-2xl border px-4 py-4 transition-colors",
                      active
                        ? "border-primary/40 bg-primary/10 text-primary"
                        : "border-border text-foreground hover:bg-accent"
                    )}
                  >
                    <item.icon className={cn("h-5 w-5 shrink-0", active && "stroke-[2.4]")} />
                    <span className="text-sm font-medium">{item.name}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
