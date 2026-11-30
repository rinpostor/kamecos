"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type ProgressStatus = "editing" | "revisi" | "selesai" | null;

const PROGRESS_LABELS: Record<Exclude<ProgressStatus, null>, string> = {
  editing: "Sedang Diedit",
  revisi: "Revisi",
  selesai: "Selesai",
};

const PROGRESS_VARIANTS: Record<Exclude<ProgressStatus, null>, "default" | "secondary" | "outline" | "destructive"> = {
  editing: "default",
  revisi: "secondary",
  selesai: "outline",
};

const PROGRESS_ICONS: Record<Exclude<ProgressStatus, null>, string> = {
  editing: "🎨",
  revisi: "🔄",
  selesai: "✅",
};

interface ProgressBadgeProps {
  progressNote: string | null;
  className?: string;
}

export function ProgressBadge({ progressNote, className }: ProgressBadgeProps) {
  const status = parseProgressStatus(progressNote);

  if (!status) return null;

  return (
    <Badge
      variant={PROGRESS_VARIANTS[status]}
      className={cn("gap-1.5 px-2.5 py-1 text-xs", className)}
    >
      <span aria-hidden="true">{PROGRESS_ICONS[status]}</span>
      {PROGRESS_LABELS[status]}
    </Badge>
  );
}

function parseProgressStatus(note: string | null): Exclude<ProgressStatus, null> | null {
  if (!note) return null;
  const lower = note.toLowerCase().trim();
  if (lower.includes("editing") || lower.includes("edit")) return "editing";
  if (lower.includes("revisi") || lower.includes("revision")) return "revisi";
  if (lower.includes("selesai") || lower.includes("done") || lower.includes("complete")) return "selesai";
  // Fallback: jika note ada tapi tidak match kata kunci, anggap editing
  return "editing";
}

interface ProgressDetailProps {
  progressNote: string | null;
}

export function ProgressDetail({ progressNote }: ProgressDetailProps) {
  if (!progressNote) return null;

  const status = parseProgressStatus(progressNote);
  const label = status ? PROGRESS_LABELS[status] : "Progress";
  const variant = status ? PROGRESS_VARIANTS[status] : "outline";

  return (
    <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Badge variant={variant} className="gap-1 px-2 py-0.5 text-xs">
          <span aria-hidden="true">{status ? PROGRESS_ICONS[status] : "📋"}</span>
          {label}
        </Badge>
        <span className="text-xs text-muted-foreground">Status editing</span>
      </div>
      <p className="text-sm whitespace-pre-wrap">{progressNote}</p>
    </div>
  );
}