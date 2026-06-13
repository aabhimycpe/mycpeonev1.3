import { Link, useLocation } from "wouter";
import { ListChecks, MessageCircle, UserCircle, MessagesSquare, ChevronLeft } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

type Section = {
  key: string;
  label: string;
  href: string;
  icon: React.ElementType;
  adminOnly?: boolean;
};

const SECTIONS: Section[] = [
  { key: "triage", label: "Triage", href: "/ai-communication/triage", icon: ListChecks },
  { key: "conversation", label: "Conversation", href: "/ai-communication/conversation", icon: MessageCircle },
  { key: "profiling", label: "Profiling", href: "/ai-communication/profiling", icon: UserCircle },
  { key: "templates", label: "Message Templates", href: "/ai-communication/templates", icon: MessagesSquare, adminOnly: true },
];

export function AiCommunicationShell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user } = useAuth();
  const isAdmin = user?.role === "business_admin";
  const visible = SECTIONS.filter((s) => !s.adminOnly || isAdmin);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/ai-hub">
          <div className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
            <ChevronLeft className="h-3.5 w-3.5" />
            AI Agentic World
          </div>
        </Link>
      </div>
      <nav
        className="flex flex-wrap gap-1 border-b -mx-1 px-1"
        data-testid="ai-communication-tabs"
      >
        {visible.map((s) => {
          const Icon = s.icon;
          const isActive =
            location === s.href || location.startsWith(s.href + "/");
          return (
            <Link key={s.key} href={s.href}>
              <div
                className={`inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-t-md cursor-pointer border-b-2 -mb-px transition-colors ${
                  isActive
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50"
                }`}
                data-testid={`ai-communication-tab-${s.key}`}
              >
                <Icon className="h-4 w-4" />
                {s.label}
              </div>
            </Link>
          );
        })}
      </nav>
      <div>{children}</div>
    </div>
  );
}
