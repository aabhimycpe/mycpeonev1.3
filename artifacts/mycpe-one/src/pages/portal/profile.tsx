import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetPortalProfile,
  useUpdatePortalProfile,
  useListPortalIndustries,
  getGetPortalProfileQueryKey,
} from "@workspace/api-client-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { FileText, Upload, CheckCircle2 } from "lucide-react";

type FormState = {
  name: string;
  phone: string;
  currentTitle: string;
  currentCompany: string;
  location: string;
  industry: string;
};

const NO_INDUSTRY = "__none__";

export default function PortalProfilePage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const { data: profile, isLoading } = useGetPortalProfile();
  const { data: industries } = useListPortalIndustries();

  const [form, setForm] = useState<FormState>({
    name: "",
    phone: "",
    currentTitle: "",
    currentCompany: "",
    location: "",
    industry: NO_INDUSTRY,
  });

  useEffect(() => {
    if (profile) {
      setForm({
        name: profile.name ?? "",
        phone: profile.phone ?? "",
        currentTitle: profile.currentTitle ?? "",
        currentCompany: profile.currentCompany ?? "",
        location: profile.location ?? "",
        industry: profile.industry ?? NO_INDUSTRY,
      });
    }
  }, [profile]);

  const update = useUpdatePortalProfile({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetPortalProfileQueryKey() });
        toast({ title: "Profile saved" });
      },
      onError: (err: unknown) => {
        toast({
          variant: "destructive",
          title: "Couldn't save",
          description: err instanceof Error ? err.message : "Please try again.",
        });
      },
    },
  });

  async function onResumeChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/portal/profile/resume", {
        method: "POST",
        body,
        credentials: "include",
      });
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || "Upload failed");
      }
      await queryClient.invalidateQueries({
        queryKey: getGetPortalProfileQueryKey(),
      });
      toast({
        title: "Resume uploaded",
        description: "We'll use it to match you with roles.",
      });
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Please try again.",
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    update.mutate({
      data: {
        name: form.name.trim(),
        phone: form.phone.trim(),
        currentTitle: form.currentTitle.trim() || null,
        currentCompany: form.currentCompany.trim() || null,
        location: form.location.trim() || null,
        industry: form.industry === NO_INDUSTRY ? null : form.industry,
      },
    });
  }

  if (isLoading || !profile) {
    return (
      <div className="max-w-2xl space-y-4">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your profile</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Keep your details current so clients see your best work.
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm uppercase tracking-wide text-muted-foreground font-semibold">
          <FileText className="h-4 w-4" />
          Resume
        </div>
        {profile.resumeFileName ? (
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <span className="font-medium">{profile.resumeFileName}</span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No resume uploaded yet.</p>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt"
          className="hidden"
          onChange={onResumeChange}
        />
        <Button
          type="button"
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
        >
          <Upload className="h-4 w-4 mr-1.5" />
          {uploading
            ? "Uploading…"
            : profile.resumeFileName
              ? "Replace resume"
              : "Upload resume"}
        </Button>

        {profile.skills.length > 0 && (
          <div className="pt-2">
            <div className="text-xs text-muted-foreground mb-1.5">
              Detected skills
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profile.skills.map((s) => (
                <Badge key={s} variant="secondary">
                  {s}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card className="p-6">
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" value={profile.email} disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="currentTitle">Current title</Label>
              <Input
                id="currentTitle"
                value={form.currentTitle}
                onChange={(e) =>
                  setForm({ ...form, currentTitle: e.target.value })
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="currentCompany">Current company</Label>
              <Input
                id="currentCompany"
                value={form.currentCompany}
                onChange={(e) =>
                  setForm({ ...form, currentCompany: e.target.value })
                }
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="industry">Industry</Label>
              <Select
                value={form.industry}
                onValueChange={(v) => setForm({ ...form, industry: v })}
              >
                <SelectTrigger id="industry">
                  <SelectValue placeholder="Select an industry" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_INDUSTRY}>Not specified</SelectItem>
                  {industries
                    ?.filter((i) => i.isActive)
                    .map((i) => (
                      <SelectItem key={i.id} value={i.name}>
                        {i.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
