import { useRef, useState } from "react";
import { useListJobs, useListApplications, useUpdateApplicationStage } from "@workspace/api-client-react";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { getListApplicationsQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { AlertCircle } from "lucide-react";
import { useCandidateQuickView } from "@/components/candidate-quick-view-dialog";

const STAGES = [
  { id: "applied", label: "Applied", color: "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700" },
  { id: "screening", label: "Screening", color: "bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-900/50" },
  { id: "interview", label: "Interview", color: "bg-purple-50 dark:bg-purple-900/20 border-purple-100 dark:border-purple-900/50" },
  { id: "selected", label: "Selected", color: "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-100 dark:border-emerald-900/50" },
  { id: "rejected", label: "Rejected", color: "bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-900/50" },
];

export default function Pipeline() {
  const { data: jobs, isLoading: isJobsLoading } = useListJobs({ status: "published" });
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const { open: openCandidateQuickView } = useCandidateQuickView();
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);
  
  const appParams = selectedJobId ? { jobId: selectedJobId } : undefined;
  const { data: applications, isLoading: isAppsLoading, isError: isAppsError, error: appsError, refetch: refetchApps } =
    useListApplications(appParams, {
      query: { refetchOnMount: "always", queryKey: getListApplicationsQueryKey(appParams) },
    });

  const updateStage = useUpdateApplicationStage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    
    const sourceStage = result.source.droppableId;
    const destStage = result.destination.droppableId;
    const appIdStr = result.draggableId;
    
    if (sourceStage === destStage) return;

    // Optimistically update the UI is tricky without full local state,
    // so we'll just rely on the fast mutation and refetch.
    
    updateStage.mutate(
      { id: parseInt(appIdStr, 10), data: { stage: destStage as any } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/applications"] });
        },
        onError: (err: any) => {
          toast({ variant: "destructive", title: "Error moving candidate", description: err.message });
        }
      }
    );
  };

  // Group applications by stage
  const columns = STAGES.map(stage => {
    return {
      ...stage,
      items: applications?.filter(app => app.application.stage === stage.id) || []
    };
  });

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      <div className="flex items-center justify-between mb-6 flex-shrink-0">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Pipeline View</h2>
          <p className="text-muted-foreground">Drag and drop candidates across stages.</p>
        </div>
        <div className="w-[300px]">
          {isJobsLoading ? <Skeleton className="h-10 w-full" /> : (
            <Select 
              value={selectedJobId ? String(selectedJobId) : "all"} 
              onValueChange={(val) => setSelectedJobId(val === "all" ? null : parseInt(val, 10))}
            >
              <SelectTrigger>
                <SelectValue placeholder="All Jobs" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Jobs</SelectItem>
                {jobs?.map(job => (
                  <SelectItem key={job.id} value={String(job.id)}>{job.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-x-auto overflow-y-hidden">
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex h-full gap-4 pb-4 min-w-[1000px]">
            {isAppsLoading ? (
              STAGES.map(s => (
                <div key={s.id} className="w-[300px] flex flex-col bg-muted/30 rounded-lg border p-3">
                  <Skeleton className="h-6 w-24 mb-4" />
                  <Skeleton className="h-24 w-full mb-2" />
                  <Skeleton className="h-24 w-full" />
                </div>
              ))
            ) : isAppsError ? (
              <div className="w-full flex items-center justify-center">
                <div className="max-w-md text-center p-8 rounded-lg border border-destructive/30 bg-destructive/5">
                  <AlertCircle className="h-8 w-8 text-destructive mx-auto mb-3" />
                  <p className="font-medium mb-1">Couldn't load the pipeline</p>
                  <p className="text-sm text-muted-foreground mb-4">
                    {appsError instanceof Error ? appsError.message : "Something went wrong while fetching candidates."}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => refetchApps()}>
                    Retry
                  </Button>
                </div>
              </div>
            ) : (
              columns.map(col => (
                <div key={col.id} className={`w-[320px] flex flex-col rounded-lg border ${col.color} flex-shrink-0`}>
                  <div className="p-3 border-b flex justify-between items-center font-medium bg-white/50 dark:bg-black/20 rounded-t-lg">
                    <span>{col.label}</span>
                    <Badge variant="secondary" className="rounded-full">{col.items.length}</Badge>
                  </div>
                  
                  <Droppable droppableId={col.id}>
                    {(provided) => (
                      <div 
                        {...provided.droppableProps} 
                        ref={provided.innerRef}
                        className="flex-1 p-2 overflow-y-auto space-y-2 min-h-[150px]"
                      >
                        {col.items.map((app, index) => (
                          <Draggable key={app.application.id} draggableId={String(app.application.id)} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                style={{
                                  ...provided.draggableProps.style,
                                }}
                              >
                                <Card
                                  role="button"
                                  tabIndex={0}
                                  data-testid={`pipeline-card-${app.candidate.id}`}
                                  onPointerDown={(e) => {
                                    pointerDownRef.current = { x: e.clientX, y: e.clientY };
                                  }}
                                  onClick={(e) => {
                                    const start = pointerDownRef.current;
                                    pointerDownRef.current = null;
                                    if (start) {
                                      const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
                                      if (dist > 6) return;
                                    }
                                    openCandidateQuickView(app.candidate.id);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      openCandidateQuickView(app.candidate.id);
                                    }
                                  }}
                                  className={`p-3 shadow-sm border cursor-grab active:cursor-grabbing hover:border-primary/50 transition-colors ${snapshot.isDragging ? 'shadow-lg ring-2 ring-primary ring-opacity-50 rotate-2 scale-105' : ''}`}
                                >
                                  <div className="flex items-start gap-2.5">
                                    <Avatar className="h-9 w-9 flex-shrink-0">
                                      <AvatarImage src={app.candidate.avatarUrl || ""} />
                                      <AvatarFallback className="text-xs">{app.candidate.name.substring(0,2).toUpperCase()}</AvatarFallback>
                                    </Avatar>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-sm font-semibold leading-snug line-clamp-2">
                                        {app.candidate.name}
                                      </div>
                                      <div className="text-xs text-muted-foreground leading-snug line-clamp-2 mt-0.5">
                                        {app.candidate.currentTitle || 'No title'}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex justify-between items-center gap-2 mt-3">
                                    <div className="text-[11px] flex-1 min-w-0 line-clamp-2 bg-muted/50 px-2 py-1 rounded text-muted-foreground">
                                      {app.job.title}
                                    </div>
                                    <div className={`text-xs font-bold flex-shrink-0 ${
                                      app.application.score >= 80 ? 'text-emerald-600' : 
                                      app.application.score >= 60 ? 'text-amber-600' : 'text-muted-foreground'
                                    }`}>
                                      {app.application.score}%
                                    </div>
                                  </div>
                                </Card>
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              ))
            )}
          </div>
        </DragDropContext>
      </div>
    </div>
  );
}
