import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";

export const ALL_JOB_BOARDS = [
  "LinkedIn",
  "Indeed",
  "Naukri",
  "ZipRecruiter",
  "Glassdoor",
  "Monster",
  "Google Jobs",
  "Career Page",
] as const;

export type JobBoard = (typeof ALL_JOB_BOARDS)[number];

interface PublishPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  alreadyPostedPlatforms: string[];
  isSubmitting: boolean;
  mode: "publish" | "add-more";
  onConfirm: (selected: JobBoard[]) => void;
}

export function PublishPickerDialog({
  open,
  onOpenChange,
  alreadyPostedPlatforms,
  isSubmitting,
  mode,
  onConfirm,
}: PublishPickerDialogProps) {
  const postedSet = new Set(alreadyPostedPlatforms);
  const [selected, setSelected] = useState<Set<JobBoard>>(new Set());

  // When the dialog opens or the already-posted set changes, reset selection.
  // - In "publish" mode: start with nothing selected.
  // - In "add-more" mode: start with already-posted boards ticked (and locked).
  useEffect(() => {
    if (!open) return;
    const initial = new Set<JobBoard>();
    if (mode === "add-more") {
      ALL_JOB_BOARDS.forEach((b) => {
        if (postedSet.has(b)) initial.add(b);
      });
    }
    setSelected(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, alreadyPostedPlatforms.join("|")]);

  const toggle = (board: JobBoard) => {
    if (postedSet.has(board)) return; // locked
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(board)) next.delete(board);
      else next.add(board);
      return next;
    });
  };

  // For add-more mode, only NEW selections count toward the submit payload.
  const newSelections = Array.from(selected).filter(
    (b) => !postedSet.has(b),
  );
  const canConfirm =
    mode === "publish" ? selected.size > 0 : newSelections.length > 0;

  const handleConfirm = () => {
    if (!canConfirm) return;
    // Always submit the full intended platform set; the server will only insert missing rows.
    onConfirm(Array.from(selected));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="publish-picker-dialog">
        <DialogHeader>
          <DialogTitle>
            {mode === "publish" ? "Publish to job boards" : "Post to more boards"}
          </DialogTitle>
          <DialogDescription>
            {mode === "publish"
              ? "Select where this job should be posted. You can add more boards later."
              : "Select additional boards to distribute this job to. Already-posted boards are locked."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-2">
          {ALL_JOB_BOARDS.map((board) => {
            const isPosted = postedSet.has(board);
            const isChecked = selected.has(board);
            return (
              <label
                key={board}
                htmlFor={`board-${board}`}
                className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2.5 transition-colors ${
                  isPosted
                    ? "bg-muted/50 cursor-not-allowed"
                    : "cursor-pointer hover:bg-muted/40"
                }`}
                data-testid={`board-row-${board}`}
              >
                <div className="flex items-center gap-3">
                  <Checkbox
                    id={`board-${board}`}
                    checked={isChecked}
                    disabled={isPosted || isSubmitting}
                    onCheckedChange={() => toggle(board)}
                    data-testid={`checkbox-${board}`}
                  />
                  <span className="text-sm font-medium">{board}</span>
                </div>
                {isPosted && (
                  <Badge variant="secondary" className="text-xs">
                    Already posted
                  </Badge>
                )}
              </label>
            );
          })}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
            data-testid="picker-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!canConfirm || isSubmitting}
            data-testid="picker-confirm"
          >
            {isSubmitting && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            {mode === "publish"
              ? `Publish to ${selected.size || 0} board${selected.size === 1 ? "" : "s"}`
              : `Post to ${newSelections.length} more board${newSelections.length === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
