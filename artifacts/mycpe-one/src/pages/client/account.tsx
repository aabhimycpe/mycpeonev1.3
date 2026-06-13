import { useGetClientMe } from "@workspace/api-client-react";
import { CreditCard, CheckCircle2, Lock, Building2, Mail } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString(undefined, { dateStyle: "medium" });
}

export default function ClientAccountPage() {
  const { user } = useAuth();
  const { data, isLoading } = useGetClientMe();

  const subscription = data?.subscription;
  const active = subscription?.active ?? false;
  const expires = formatDate(subscription?.expiresAt);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <CreditCard className="h-6 w-6 text-indigo-600" />
          Account
        </h1>
        <p className="text-sm text-muted-foreground">
          Your company profile and subscription status.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Subscription</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <Skeleton className="h-20 w-full" />
            ) : (
              <>
                <div className="flex items-center gap-2">
                  {active ? (
                    <Badge className="gap-1 bg-emerald-600 hover:bg-emerald-600">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Active subscription
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-amber-700">
                      <Lock className="h-3.5 w-3.5" />
                      Free preview
                    </Badge>
                  )}
                  <span className="text-sm capitalize text-muted-foreground">
                    {subscription?.tier ?? "free"} tier
                  </span>
                </div>
                {active ? (
                  <p className="text-sm text-muted-foreground">
                    You have full access to candidate profiles, contact details,
                    shortlisting, and interview requests.
                    {expires && (
                      <>
                        {" "}
                        Your subscription is valid until{" "}
                        <span className="font-medium text-foreground">
                          {expires}
                        </span>
                        .
                      </>
                    )}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    You're viewing anonymized previews. Subscriptions are granted
                    by our team — reach out to your account manager to unlock full
                    profiles and interview requests.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Company</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <span className="font-medium">
                {data?.clientCompanyName ?? user?.clientCompanyName ?? "—"}
              </span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Mail className="h-4 w-4" />
              {user?.email}
            </div>
            {data?.businessName && (
              <p className="pt-2 text-xs text-muted-foreground">
                Talent network operated by {data.businessName}.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
