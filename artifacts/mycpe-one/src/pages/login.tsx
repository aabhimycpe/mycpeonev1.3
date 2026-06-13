import { useState } from "react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { homeRouteForUser } from "@/lib/home-route";
import { Briefcase, AlertCircle } from "lucide-react";

export default function LoginPage() {
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login({ email, password });
      // Land on the user's first entitled module, not a hardcoded "/".
      // Members without recruitment used to see "Module not enabled".
      setLocation(homeRouteForUser(user));
    } catch (err) {
      setError(err instanceof Error ? err.message.replace(/^HTTP \d+ [^:]+: ?/, "") : "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-primary/5 via-background to-accent/10 p-4">
      <Card className="w-full max-w-md p-8 shadow-xl border-border/60">
        <div className="mb-8">
          <img
            src={`${import.meta.env.BASE_URL}mycpe-logo.png`}
            alt="MyCPE One"
            className="h-9 w-auto"
          />
          <p className="mt-2 text-xs text-muted-foreground uppercase tracking-wider font-medium">
            Enterprise SaaS · HRMS 24×7
          </p>
        </div>

        <h2 className="text-2xl font-semibold mb-1">Sign in</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Welcome back. Enter your credentials to continue.
        </p>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          Looking for work?{" "}
          <Link href="/register" className="font-medium text-foreground underline">
            Create a candidate account
          </Link>
        </p>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          Hiring offshore talent?{" "}
          <Link
            href="/client-register"
            className="font-medium text-foreground underline"
          >
            Create a client account
          </Link>
        </p>

        <div className="mt-6 rounded-md border border-border/60 bg-muted/40 p-3 text-xs text-muted-foreground space-y-1">
          <div className="font-medium text-foreground flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5" />
            Demo accounts
          </div>
          <div><span className="font-mono">priya@my-cpe.com</span> / <span className="font-mono">priya123</span> — Acme Corp Admin</div>
          <div><span className="font-mono">super@my-cpe.com</span> / <span className="font-mono">super123</span> — Platform Superadmin</div>
        </div>
      </Card>
    </div>
  );
}
