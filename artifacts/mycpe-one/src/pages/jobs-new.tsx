import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLocation } from "wouter";
import {
  useCreateJob,
  useGenerateJobDescription,
  useListIndustries,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Sparkles, ArrowLeft, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const formSchema = z.object({
  title: z.string().min(2, "Title must be at least 2 characters"),
  department: z.string().min(2, "Department is required"),
  location: z.string().min(2, "Location is required"),
  employmentType: z.string().min(2, "Employment type is required"),
  experienceMin: z.coerce.number().min(0, "Min experience must be 0 or more"),
  experienceMax: z.coerce.number().min(0, "Max experience must be 0 or more"),
  salaryMin: z.coerce.number().optional(),
  salaryMax: z.coerce.number().optional(),
  description: z.string().min(10, "Description is required"),
  skills: z.string().transform(str => str.split(',').map(s => s.trim()).filter(Boolean)),
  industry: z.string().optional(),
});

const NO_INDUSTRY = "__none__";

export default function NewJob() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createJob = useCreateJob();
  const generateJD = useGenerateJobDescription();
  const [aiDialogOpen, setAiDialogOpen] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      department: "",
      location: "",
      employmentType: "Full-time",
      experienceMin: 0,
      experienceMax: 3,
      description: "",
      skills: [] as any,
      industry: NO_INDUSTRY,
    },
  });

  const { data: industries } = useListIndustries();

  const aiForm = useForm({
    defaultValues: {
      title: "",
      seniority: "Mid-level",
      skills: "",
    }
  });

  function onSubmit(values: z.infer<typeof formSchema>) {
    const industry =
      !values.industry || values.industry === NO_INDUSTRY
        ? null
        : values.industry;
    createJob.mutate({ data: { ...values, industry, status: "draft" } }, {
      onSuccess: (job) => {
        toast({
          title: "Job created",
          description: "The job has been created successfully as a draft.",
        });
        setLocation(`/jobs/${job.id}`);
      },
      onError: (err: any) => {
        toast({
          variant: "destructive",
          title: "Error",
          description: err.message || "Failed to create job",
        });
      }
    });
  }

  function onGenerateJD(values: any) {
    const skillsList = values.skills.split(',').map((s: string) => s.trim()).filter(Boolean);
    generateJD.mutate({ 
      data: { 
        title: values.title, 
        seniority: values.seniority, 
        skills: skillsList 
      } 
    }, {
      onSuccess: (res) => {
        form.setValue("description", res.description);
        form.setValue("experienceMin", res.experienceMin);
        form.setValue("experienceMax", res.experienceMax);
        
        // Update skills if they were empty
        const currentSkills = form.getValues("skills") as unknown as string;
        if (!currentSkills || currentSkills.length === 0) {
          form.setValue("skills", res.skills.join(', ') as any);
        }
        
        // Try to set title if empty
        if (!form.getValues("title")) {
          form.setValue("title", values.title);
        }
        
        setAiDialogOpen(false);
        toast({
          title: "Description generated",
          description: "AI has filled in the job description and requirements.",
        });
      },
      onError: (err: any) => {
        toast({
          variant: "destructive",
          title: "Error",
          description: err.message || "Failed to generate description",
        });
      }
    });
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => window.history.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Create New Job</h2>
          <p className="text-muted-foreground">Fill out the details below to create a new requisition.</p>
        </div>
        <Dialog open={aiDialogOpen} onOpenChange={setAiDialogOpen}>
          <DialogTrigger asChild>
            <Button
              variant="secondary"
              size="sm"
              type="button"
              className="ml-auto"
              data-testid="ai-generate-button"
            >
              <Sparkles className="mr-2 h-4 w-4 text-primary" />
              AI Generate
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Generate Job Description</DialogTitle>
              <DialogDescription>
                Provide a few details and AI will draft a professional description.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Job Title</Label>
                <Input
                  placeholder="e.g. Senior Frontend Engineer"
                  {...aiForm.register("title")}
                />
              </div>
              <div className="space-y-2">
                <Label>Seniority Level</Label>
                <Select
                  onValueChange={(v) => aiForm.setValue("seniority", v)}
                  defaultValue={aiForm.getValues("seniority")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select level" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Entry-level">Entry-level</SelectItem>
                    <SelectItem value="Mid-level">Mid-level</SelectItem>
                    <SelectItem value="Senior">Senior</SelectItem>
                    <SelectItem value="Lead">Lead</SelectItem>
                    <SelectItem value="Principal/Staff">Principal / Staff</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Key Skills</Label>
                <Input
                  placeholder="e.g. React, Node.js, AWS"
                  {...aiForm.register("skills")}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAiDialogOpen(false)}>Cancel</Button>
              <Button
                onClick={aiForm.handleSubmit(onGenerateJD)}
                disabled={generateJD.isPending}
              >
                {generateJD.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Generate
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 bg-card p-6 rounded-lg border shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Job Title</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Senior Frontend Engineer" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="department"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Department</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a department" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Engineering">Engineering</SelectItem>
                      <SelectItem value="Design">Design</SelectItem>
                      <SelectItem value="Product">Product</SelectItem>
                      <SelectItem value="Marketing">Marketing</SelectItem>
                      <SelectItem value="Sales">Sales</SelectItem>
                      <SelectItem value="Customer Support">Customer Support</SelectItem>
                      <SelectItem value="HR">HR & Ops</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="industry"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Industry</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    value={field.value ?? NO_INDUSTRY}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select an industry" />
                      </SelectTrigger>
                    </FormControl>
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
                  <FormDescription>
                    Categorize this role to power talent-pool matching.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Location</FormLabel>
                  <Input placeholder="e.g. San Francisco, CA (or Remote)" {...field} />
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="employmentType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Employment Type</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Full-time">Full-time</SelectItem>
                      <SelectItem value="Part-time">Part-time</SelectItem>
                      <SelectItem value="Contract">Contract</SelectItem>
                      <SelectItem value="Internship">Internship</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="experienceMin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Min Experience (Yrs)</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="experienceMax"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Max Experience (Yrs)</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="salaryMin"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Min Salary (Optional)</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" placeholder="e.g. 100000" {...field} value={field.value || ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="salaryMax"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Max Salary (Optional)</FormLabel>
                    <FormControl>
                      <Input type="number" min="0" placeholder="e.g. 150000" {...field} value={field.value || ''} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            
            <FormField
              control={form.control}
              name="skills"
              render={({ field }) => (
                <FormItem className="col-span-1 md:col-span-2">
                  <FormLabel>Required Skills (comma separated)</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. React, TypeScript, Node.js" {...field} value={typeof field.value === 'string' ? field.value : (field.value as string[])?.join(', ') || ''} />
                  </FormControl>
                  <FormDescription>These will be used to score candidate matches.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-medium">Job Description</h3>
            
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Textarea 
                      placeholder="Write or generate the job description here..." 
                      className="min-h-[300px] font-sans"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="flex justify-end gap-4">
            <Button variant="outline" type="button" onClick={() => window.history.back()}>
              Cancel
            </Button>
            <Button type="submit" disabled={createJob.isPending}>
              {createJob.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Create Draft
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
