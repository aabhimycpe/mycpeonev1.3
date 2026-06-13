import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useLocation } from "wouter";
import { useCreateCandidate, useListJobs } from "@workspace/api-client-react";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Loader2, Upload } from "lucide-react";

const formSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Valid email required"),
  phone: z.string().min(5, "Phone is required"),
  currentTitle: z.string().optional(),
  currentCompany: z.string().optional(),
  location: z.string().optional(),
  source: z.string().min(1, "Source is required"),
  jobId: z.coerce.number().optional().nullable(),
  resumeFileName: z.string().optional(),
});

export default function NewCandidate() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const createCandidate = useCreateCandidate();
  const { data: jobs } = useListJobs({ status: "published" });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      currentTitle: "",
      currentCompany: "",
      location: "",
      source: "manual",
      jobId: null,
      resumeFileName: "",
    },
  });

  function onSubmit(values: z.infer<typeof formSchema>) {
    createCandidate.mutate({ data: values as any }, {
      onSuccess: (candidate) => {
        toast({
          title: "Candidate added",
          description: "The candidate profile has been created successfully.",
        });
        setLocation(`/candidates/${candidate.id}`);
      },
      onError: (err: any) => {
        toast({
          variant: "destructive",
          title: "Error",
          description: err.message || "Failed to add candidate",
        });
      }
    });
  }

  // Fake file upload handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      form.setValue("resumeFileName", e.target.files[0].name);
      toast({ title: "Resume attached", description: e.target.files[0].name });
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="outline" size="icon" onClick={() => window.history.back()}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Add Candidate</h2>
          <p className="text-muted-foreground">Manually input a candidate profile or upload a resume.</p>
        </div>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8 bg-card p-6 rounded-lg border shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="col-span-1 md:col-span-2 p-6 border-2 border-dashed rounded-lg bg-muted/20 text-center flex flex-col items-center justify-center">
              <Upload className="h-8 w-8 text-muted-foreground mb-3" />
              <h3 className="font-medium mb-1">Upload Resume (Optional)</h3>
              <p className="text-sm text-muted-foreground mb-4">Upload a PDF or Word document to auto-fill the profile</p>
              <div className="relative">
                <Button variant="secondary" type="button">Select File</Button>
                <input 
                  type="file" 
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" 
                  accept=".pdf,.doc,.docx"
                  onChange={handleFileChange}
                />
              </div>
              {form.watch("resumeFileName") && (
                <div className="mt-3 text-sm text-primary font-medium">
                  Attached: {form.watch("resumeFileName")}
                </div>
              )}
            </div>

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name*</FormLabel>
                  <FormControl>
                    <Input placeholder="Jane Doe" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email*</FormLabel>
                  <FormControl>
                    <Input type="email" placeholder="jane@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone*</FormLabel>
                  <FormControl>
                    <Input placeholder="+1 (555) 000-0000" {...field} />
                  </FormControl>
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
                  <FormControl>
                    <Input placeholder="e.g. New York, NY" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="currentTitle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current Title</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Product Manager" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="currentCompany"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Current Company</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Acme Corp" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="source"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Source*</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select source" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="manual">Manual Entry</SelectItem>
                      <SelectItem value="referral">Internal Referral</SelectItem>
                      <SelectItem value="linkedin">LinkedIn Sourcing</SelectItem>
                      <SelectItem value="agency">Agency</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="jobId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Apply to Job (Optional)</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value ? String(field.value) : undefined}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select an open requisition" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {jobs?.map(j => (
                        <SelectItem key={j.id} value={String(j.id)}>{j.title} ({j.department})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>Will immediately create an application if selected.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="flex justify-end gap-4">
            <Button variant="outline" type="button" onClick={() => window.history.back()}>
              Cancel
            </Button>
            <Button type="submit" disabled={createCandidate.isPending}>
              {createCandidate.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Candidate
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
