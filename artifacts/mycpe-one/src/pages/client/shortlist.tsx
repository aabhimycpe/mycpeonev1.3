import { Link } from "wouter";
import {
  useListClientShortlist,
  useGetClientMe,
} from "@workspace/api-client-react";
import { Star, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { ClientListingCard } from "@/pages/client/marketplace";

export default function ClientShortlistPage() {
  const { data, isLoading } = useListClientShortlist();
  const me = useGetClientMe();
  const subscribed = me.data?.subscription.active ?? false;

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Star className="h-6 w-6 text-indigo-600" />
          Shortlist
        </h1>
        <p className="text-sm text-muted-foreground">
          Talent you've saved for closer review.
        </p>
      </div>

      {!subscribed && !isLoading && (
        <Card className="border-amber-300/60 bg-amber-50/60 dark:bg-amber-500/10">
          <CardContent className="flex items-center gap-3 py-4">
            <Lock className="h-5 w-5 text-amber-600" />
            <p className="text-sm text-muted-foreground">
              Shortlisting is available to subscribed clients.{" "}
              <Link href="/account" className="font-medium underline">
                View subscription
              </Link>
            </p>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <Star className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">Your shortlist is empty</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Browse the talent pool and save the candidates you want to revisit.
            </p>
            <Button asChild variant="outline" className="mt-2">
              <Link href="/marketplace">Browse talent</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ClientListingCard
              key={item.id}
              listing={item.listing}
              shortlisted
              canShortlist={subscribed}
            />
          ))}
        </div>
      )}
    </div>
  );
}
