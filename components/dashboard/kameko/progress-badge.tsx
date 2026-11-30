"use client";

import { useActionState, useState } from "react";
import { Edit, Loader2 } from "lucide-react";

import {
  updateBookingProgress,
} from "@/app/dashboard/kameko/actions";
import { initialKamekoActionState } from "@/app/dashboard/kameko/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type ProgressBadgeProps = {
  booking: {
    id: string;
    status: string;
    progress_note: string | null;
    package_name: string;
    package_revisions: number | null;
    total_amount: number;
    slot_date: string;
  };
};

const PROGRESS_LABELS: Record<string, string> = {
  editing: "Editing",
  revisi: "Revisi",
  selesai: "Selesai",
};

const PROGRESS_VARIANTS: Record<string, "default" | "secondary" | "outline" | "destructive"> = {
  editing: "default",
  revisi: "secondary",
  selesai: "outline",
};

export function ProgressBadge({ booking }: ProgressBadgeProps) {
  const [editing, setEditing] = useState(false);

  const [progressState, progressAction, progressPending] = useActionState(
    updateBookingProgress,
    initialKamekoActionState,
  );

  const currentProgress = booking.progress_note ?? "editing";
  const canEdit = booking.status === "pemotretan";

  if (!canEdit) {
    return (
      <Badge variant={PROGRESS_VARIANTS[currentProgress] ?? "outline"}>
        {PROGRESS_LABELS[currentProgress] ?? currentProgress}
      </Badge>
    );
  }

  return (
    <Card className="flex flex-col h-full">
      {editing ? (
        <CardContent className="space-y-3 p-4">
          <form action={progressAction} className="space-y-3">
            <input type="hidden" name="bookingId" value={booking.id} />
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Perbarui progres</h3>
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-muted-foreground">
                  Progres saat ini
                </label>
                <select
                  name="progress"
                  defaultValue={currentProgress}
                  className="border border-input bg-transparent px-3 py-2 rounded-md text-sm focus-visible:border-ring focus-visible:ring-ring/50"
                >
                  <option value="editing">Editing</option>
                  <option value="revisi">Revisi</option>
                  <option value="selesai">Selesai</option>
                </select>
              </div>
              {booking.package_revisions != null && (
                <p className="text-xs text-muted-foreground">
                  Maksimal revisi: {booking.package_revisions} kali
                </p>
              )}
              {progressState.message && (
                <p
                  className={
                    progressState.status === "error"
                      ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                  }
                  role={progressState.status === "error" ? "alert" : "status"}
                >
                  {progressState.message}
                </p>
              )}
              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="submit"
                  disabled={progressPending}
                  className="min-h-11"
                >
                  {progressPending ? (
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Simpan
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)} className="min-h-11">
                  Batal
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      ) : (
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-3 mb-2">
            <Badge variant={PROGRESS_VARIANTS[currentProgress] ?? "outline"}>
              {PROGRESS_LABELS[currentProgress] ?? currentProgress}
            </Badge>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setEditing(true)}
              className="min-h-auto px-2"
            >
              <Edit className="size-4" aria-hidden="true" />
            </Button>
          </div>
          {booking.package_revisions != null && currentProgress === "revisi" && (
            <p className="text-xs text-muted-foreground">
              Revisi ke-{(Number((booking as Record<string, unknown>).revisi_count ?? 0)) + 1} /
              {booking.package_revisions}
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}
