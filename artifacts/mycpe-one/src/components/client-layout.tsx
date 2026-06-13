import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import {
  Sparkles,
  Users,
  Star,
  CalendarClock,
  CreditCard,
  LogOut,
} from "lucide-react";

const NAV = [
  { href: "/marketplace", label: "Talent", icon: Users },
  { href: "/shortlist", label: "Shortlist", icon: Star },
  { href: "/interviews", label: "Interviews", icon: CalendarClock },
  { href: "/account", label: "Account", icon: CreditCard },
];

export function ClientLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [location] = useLocation();

  function isActive(href: string) {
    return location === href || location.startsWith(href + "/");
  }

  const subscribed = user?.subscription?.active === true;

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-slate-50 via-background to-indigo-50/40 dark:from-slate-950/40 dark:via-background dark:to-indigo-950/10">
      <header className="border-b border-border/60 bg-background/80 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto max-w-6xl px-4 h-16 flex items-center justify-between gap-4">
          <Link href="/marketplace" className="flex items-center gap-2.5 shrink-0">
            <div className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="font-semibold text-sm">
                {user?.clientCompanyName ?? "Client"} Portal
              </div>
              <div className="text-[11px] text-muted-foreground uppercase tracking-wide">
                {user?.businessName ?? "MyCPE"} Talent Network
              </div>
            </div>
          </Link>

          <nav className="hidden sm:flex items-center gap-1">
            {NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href}>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors cursor-pointer ${
                      isActive(item.href)
                        ? "bg-indigo-100/80 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <span
              className={`hidden md:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                subscribed
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
              }`}
            >
              {subscribed ? "Subscribed" : "Free preview"}
            </span>
            <span className="hidden md:inline text-sm text-muted-foreground">
              {user?.name}
            </span>
            <Button variant="ghost" size="sm" onClick={() => logout()}>
              <LogOut className="h-4 w-4 mr-1.5" />
              Sign out
            </Button>
          </div>
        </div>

        <nav className="sm:hidden border-t border-border/60 flex">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="flex-1">
                <span
                  className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                    isActive(item.href)
                      ? "text-indigo-700 dark:text-indigo-300"
                      : "text-muted-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8">{children}</main>

      <footer className="border-t border-border/60 py-4 text-center text-xs text-muted-foreground">
        {user?.businessName ?? "MyCPE"} · Vetted Offshore Talent
      </footer>
    </div>
  );
}
