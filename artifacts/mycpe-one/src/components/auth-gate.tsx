import React, { useEffect } from "react";
import { Redirect, useLocation } from "wouter";
import { useAuth } from "@/lib/auth-context";

export function AuthGate({
  children,
  require = "any",
}: {
  children: React.ReactNode;
  require?: "any" | "business" | "superadmin" | "candidate" | "client";
}) {
  const { user, isLoading } = useAuth();
  const [location] = useLocation();

  useEffect(() => {
    // no-op; redirects happen via render below
  }, [location]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (!user) return <Redirect to="/login" />;

  // External candidates are confined to the portal — never the internal app.
  if (require === "candidate" && user.role !== "candidate") {
    return <Redirect to="/" />;
  }
  if (require !== "candidate" && user.role === "candidate") {
    return <Redirect to="/portal" />;
  }

  // External client companies are confined to their own client portal — never
  // the internal app or the candidate portal.
  if (require === "client" && user.role !== "client") {
    return <Redirect to="/" />;
  }
  if (require !== "client" && user.role === "client") {
    return <Redirect to="/client" />;
  }

  if (require === "superadmin" && user.role !== "superadmin") {
    return <Redirect to="/" />;
  }

  if (require === "business" && user.role === "superadmin") {
    return <Redirect to="/admin" />;
  }

  return <>{children}</>;
}

export function RoleGate({
  role,
  children,
}: {
  role: "business_admin" | "superadmin";
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role !== role) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="rounded-lg border border-amber-300/60 bg-amber-50/60 dark:bg-amber-500/10 p-6">
          <h2 className="text-lg font-semibold mb-1">Access denied</h2>
          <p className="text-sm text-muted-foreground">
            This page requires the <span className="font-medium">{role.replace("_", " ")}</span> role.
          </p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

export function ModuleGate({
  moduleKey,
  children,
}: {
  moduleKey: string;
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === "superadmin") return <Redirect to="/admin" />;
  if (!user.allowedModules.includes(moduleKey)) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="rounded-lg border border-amber-300/60 bg-amber-50/60 dark:bg-amber-500/10 p-6">
          <h2 className="text-lg font-semibold mb-1">Module not enabled</h2>
          <p className="text-sm text-muted-foreground">
            Your business doesn&apos;t have the <span className="font-medium">{moduleKey}</span> module
            enabled, or your account doesn&apos;t have access to it. Please contact your administrator.
          </p>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
