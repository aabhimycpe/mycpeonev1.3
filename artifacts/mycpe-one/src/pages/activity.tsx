import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Briefcase, Users, ChevronLeft, ChevronRight, Activity as ActivityIcon } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const PAGE_LIMIT = 20;

type ActivityItem = {
  id: number;
  type: string;
  actor: string;
  message: string;
  relatedJobId: number | null;
  relatedCandidateId: number | null;
  createdAt: string;
};

type ActivityPage = {
  items: ActivityItem[];
  total: number;
  page: number;
  totalPages: number;
};

export default function ActivityPage() {
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useQuery<ActivityPage>({
    queryKey: ["activity-all", page],
    queryFn: async () => {
      const res = await fetch(
        `/api/dashboard/activity/all?page=${page}&limit=${PAGE_LIMIT}`,
        { credentials: "include" },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<ActivityPage>;
    },
    placeholderData: (prev) => prev,
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Activity History</h2>
        <p className="text-muted-foreground">All actions across your team, newest first.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ActivityIcon className="h-5 w-5 text-muted-foreground" />
            All Activity
          </CardTitle>
          {data && (
            <CardDescription>
              {data.total} total {data.total === 1 ? "event" : "events"}
            </CardDescription>
          )}
        </CardHeader>
        <CardContent>
          {isError ? (
            <p className="text-sm text-destructive py-8 text-center">
              Failed to load activity. Please try again.
            </p>
          ) : (
            <div className="divide-y">
              {isLoading
                ? Array(PAGE_LIMIT)
                    .fill(0)
                    .map((_, i) => (
                      <div key={i} className="flex items-center gap-4 py-4">
                        <Skeleton className="h-9 w-9 rounded-full shrink-0" />
                        <div className="space-y-2 flex-1">
                          <Skeleton className="h-4 w-2/3" />
                          <Skeleton className="h-3 w-1/4" />
                        </div>
                      </div>
                    ))
                : data?.items.map((act) => (
                    <div key={act.id} className="flex items-start gap-4 py-4">
                      <div className="bg-muted rounded-full p-2 shrink-0">
                        {act.type.includes("job") ? (
                          <Briefcase className="h-4 w-4 text-primary" />
                        ) : (
                          <Users className="h-4 w-4 text-accent" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium leading-snug">
                          <span className="font-semibold">{act.actor}</span>{" "}
                          {act.message}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {formatDistanceToNow(new Date(act.createdAt), {
                            addSuffix: true,
                          })}
                        </p>
                      </div>
                    </div>
                  ))}

              {!isLoading && data?.items.length === 0 && (
                <p className="text-sm text-muted-foreground py-12 text-center">
                  No activity yet.
                </p>
              )}
            </div>
          )}

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-6 mt-2 border-t">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1 || isLoading}
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Previous
              </Button>
              <span className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                disabled={page === data.totalPages || isLoading}
              >
                Next
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
