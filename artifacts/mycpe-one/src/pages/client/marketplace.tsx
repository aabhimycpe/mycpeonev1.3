import { useState } from "react";
import { Link } from "wouter";
import {
  useListClientMarketplace,
  useListClientShortlist,
  useAddToClientShortlist,
  useRemoveFromClientShortlist,
  getListClientShortlistQueryKey,
  type ClientListing,
  type ListClientMarketplaceParams,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import {
  Users,
  Search,
  Filter,
  X,
  Lock,
  Star,
  Globe,
  Clock,
  Briefcase,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "__all__";

function availabilityTone(a: string): string {
  if (a === "available") return "bg-green-100 text-green-800 border-green-200";
  if (a === "placed") return "bg-amber-100 text-amber-800 border-amber-200";
  return "bg-gray-100 text-gray-700 border-gray-200";
}

export default function ClientMarketplacePage() {
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState(ALL);
  const [skill, setSkill] = useState(ALL);
  const [seniority, setSeniority] = useState(ALL);
  const [availability, setAvailability] = useState(ALL);
  const [engagementModel, setEngagementModel] = useState(ALL);
  const [timeZone, setTimeZone] = useState(ALL);

  const params: ListClientMarketplaceParams = {
    ...(q.trim() && { q: q.trim() }),
    ...(industry !== ALL && { industry }),
    ...(skill !== ALL && { skill }),
    ...(seniority !== ALL && { seniority }),
    ...(availability !== ALL && { availability }),
    ...(engagementModel !== ALL && { engagementModel }),
    ...(timeZone !== ALL && { timeZone }),
  };

  const { data, isLoading } = useListClientMarketplace(params);
  const shortlistQuery = useListClientShortlist();

  const listings = data?.listings ?? [];
  const facets = data?.facets;
  const subscriptionActive = data?.subscriptionActive ?? false;

  const shortlistedIds = new Set(
    (shortlistQuery.data?.items ?? []).map((i) => i.listingId),
  );

  const activeFilters =
    [industry, skill, seniority, availability, engagementModel, timeZone].filter(
      (v) => v !== ALL,
    ).length + (q.trim() ? 1 : 0);

  const clearFilters = () => {
    setQ("");
    setIndustry(ALL);
    setSkill(ALL);
    setSeniority(ALL);
    setAvailability(ALL);
    setEngagementModel(ALL);
    setTimeZone(ALL);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Users className="h-6 w-6 text-indigo-600" />
            Browse Talent
          </h1>
          <p className="text-sm text-muted-foreground">
            Explore vetted offshore professionals. Subscribe to unlock full
            profiles, contact details, and interview requests.
          </p>
        </div>
      </div>

      {!subscriptionActive && (
        <Card className="border-amber-300/60 bg-amber-50/60 dark:bg-amber-500/10">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-5 w-5 text-amber-600" />
              <div>
                <p className="font-medium">You're viewing anonymized previews</p>
                <p className="text-sm text-muted-foreground">
                  Full names, contact details, work history, and interview
                  requests unlock with an active subscription.
                </p>
              </div>
            </div>
            <Button asChild variant="outline">
              <Link href="/account">View subscription</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 pt-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by role, skill, summary…"
              className="pl-9"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <FilterSelect
              label="Industry"
              value={industry}
              onChange={setIndustry}
              options={facets?.industries ?? []}
            />
            <FilterSelect
              label="Skill"
              value={skill}
              onChange={setSkill}
              options={facets?.skills ?? []}
            />
            <FilterSelect
              label="Seniority"
              value={seniority}
              onChange={setSeniority}
              options={facets?.seniorities ?? []}
            />
            <FilterSelect
              label="Availability"
              value={availability}
              onChange={setAvailability}
              options={facets?.availabilities ?? []}
            />
            <FilterSelect
              label="Engagement"
              value={engagementModel}
              onChange={setEngagementModel}
              options={facets?.engagementModels ?? []}
            />
            <FilterSelect
              label="Time zone"
              value={timeZone}
              onChange={setTimeZone}
              options={facets?.timeZones ?? []}
            />
          </div>
          {activeFilters > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Filter className="h-4 w-4" />
              {activeFilters} filter(s) active
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="mr-1 h-3 w-3" />
                Clear
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-full" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-16 text-center">
            <Users className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">No talent matches your filters</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Try broadening your search or clearing filters to see the full
              pool.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {listings.map((l) => (
            <ClientListingCard
              key={l.id}
              listing={l}
              shortlisted={shortlistedIds.has(l.id)}
              canShortlist={subscriptionActive}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder="All" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All</SelectItem>
          {options.map((o) => (
            <SelectItem key={o} value={o} className="capitalize">
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function ClientListingCard({
  listing,
  shortlisted,
  canShortlist,
}: {
  listing: ClientListing;
  shortlisted: boolean;
  canShortlist: boolean;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const invalidateShortlist = () =>
    queryClient.invalidateQueries({
      queryKey: getListClientShortlistQueryKey(),
    });

  const add = useAddToClientShortlist({
    mutation: {
      onSuccess: () => {
        invalidateShortlist();
        toast({ title: "Added to shortlist" });
      },
      onError: () =>
        toast({ title: "Could not add to shortlist", variant: "destructive" }),
    },
  });
  const remove = useRemoveFromClientShortlist({
    mutation: {
      onSuccess: () => {
        invalidateShortlist();
        toast({ title: "Removed from shortlist" });
      },
      onError: () =>
        toast({ title: "Could not remove", variant: "destructive" }),
    },
  });

  const toggleShortlist = () => {
    if (shortlisted) {
      remove.mutate({ listingId: listing.id });
    } else {
      add.mutate({ data: { listingId: listing.id } });
    }
  };

  return (
    <Card className="flex flex-col">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base leading-snug">
            {listing.headline || listing.roleTitle || "Vetted professional"}
          </CardTitle>
          {listing.locked && (
            <Badge variant="outline" className="shrink-0 gap-1 text-amber-700">
              <Lock className="h-3 w-3" />
              Locked
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 pt-1">
          {listing.seniority && (
            <Badge variant="secondary" className="capitalize">
              {listing.seniority}
            </Badge>
          )}
          {listing.yearsExperience > 0 && (
            <Badge variant="secondary">{listing.yearsExperience} yrs</Badge>
          )}
          <Badge
            variant="outline"
            className={`capitalize ${availabilityTone(listing.availability)}`}
          >
            {listing.availability}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3 pt-2">
        <div className="flex flex-col gap-1 text-xs text-muted-foreground">
          {listing.industry && (
            <span className="flex items-center gap-1">
              <Briefcase className="h-3 w-3" />
              {listing.industry}
            </span>
          )}
          {listing.englishProficiency && (
            <span className="flex items-center gap-1">
              <Globe className="h-3 w-3" />
              {listing.englishProficiency}
            </span>
          )}
          {listing.workingHoursOverlap && (
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {listing.workingHoursOverlap}
            </span>
          )}
        </div>

        {listing.skills.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {listing.skills.slice(0, 6).map((s) => (
              <Badge key={s} variant="outline" className="text-xs">
                {s}
              </Badge>
            ))}
          </div>
        )}

        {listing.full ? (
          <div className="mt-auto space-y-1 border-t pt-3 text-sm">
            <p className="font-medium">{listing.full.candidateName}</p>
            {listing.full.aiSummary && (
              <p className="line-clamp-2 text-xs text-muted-foreground">
                {listing.full.aiSummary}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-auto flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
            <Lock className="h-3 w-3" />
            Full profile & contact unlock with a subscription
          </div>
        )}

        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm" className="flex-1">
            <Link href={`/marketplace/${listing.id}`}>View profile</Link>
          </Button>
          {canShortlist && (
            <Button
              variant={shortlisted ? "default" : "outline"}
              size="sm"
              onClick={toggleShortlist}
              disabled={add.isPending || remove.isPending}
            >
              <Star
                className={`h-4 w-4 ${shortlisted ? "fill-current" : ""}`}
              />
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
