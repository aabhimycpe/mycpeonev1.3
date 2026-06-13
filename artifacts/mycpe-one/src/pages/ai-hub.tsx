import React from "react";
import { Link } from "wouter";
import { Sparkles, MessagesSquare, ArrowRight } from "lucide-react";

const AGENTS = [
  {
    icon: Sparkles,
    name: "My Agents",
    description:
      "Build, configure, and run AI agents for recruitment and HR workflows. Manage tools, behaviours, and model settings.",
    href: "/agent-settings/agents",
    iconColor: "text-violet-600",
    iconBg: "bg-violet-50",
    accentColor: "text-violet-600",
  },
  {
    icon: MessagesSquare,
    name: "Communication Agent",
    description:
      "Read and send emails, Teams messages, and broadcast announcements via Microsoft 365 — all from one place.",
    href: "/ai-communication/triage",
    iconColor: "text-blue-600",
    iconBg: "bg-blue-50",
    accentColor: "text-blue-600",
  },
];

export default function AiHubPage() {
  return (
    <div className="p-6 max-w-3xl">
      <div className="mb-7">
        <h1 className="text-2xl font-semibold text-foreground flex items-center gap-2.5">
          <Sparkles className="h-6 w-6 text-violet-600" />
          AI Agentic World
        </h1>
        <p className="mt-1.5 text-muted-foreground text-sm">
          Your AI-powered tools for recruitment, communication, and beyond. More agents coming soon.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {AGENTS.map((agent) => {
          const Icon = agent.icon;
          return (
            <Link key={agent.name} href={agent.href}>
              <div className="group relative border border-border rounded-xl p-5 bg-card hover:shadow-md hover:border-primary/30 transition-all cursor-pointer h-full flex flex-col">
                <div
                  className={`inline-flex items-center justify-center h-10 w-10 rounded-lg ${agent.iconBg} mb-4 flex-shrink-0`}
                >
                  <Icon className={`h-5 w-5 ${agent.iconColor}`} />
                </div>
                <h3 className="font-semibold text-foreground mb-1.5">{agent.name}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed flex-1">
                  {agent.description}
                </p>
                <div
                  className={`mt-4 flex items-center gap-1 text-sm font-medium ${agent.accentColor} opacity-0 group-hover:opacity-100 transition-opacity`}
                >
                  Open <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
