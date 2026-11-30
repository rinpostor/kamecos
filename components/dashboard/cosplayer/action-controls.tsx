"use client";

import { useActionState, useId, type ComponentProps } from "react";
import { Loader2 } from "lucide-react";

import {
  createCosplayerReview,
  updateCosplayerReview,
} from "@/app/dashboard/cosplayer/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  initialDashboardActionState,
  type DashboardActionState,
} from "@/lib/cosplayer-dashboard";

type DashboardServerAction = (
  previous: DashboardActionState,
  formData: FormData,
) => Promise<DashboardActionState>;

type ActionButtonProps = {
  action: DashboardServerAction;
  fieldName: "bookingId" | "reviewId";
  id: string;
  label: string;
  pendingLabel: string;
  variant?: ComponentProps<typeof Button>["variant"];
  confirmation?: string;
};

export function DashboardActionButton({
  action,
  fieldName,
  id,
  label,
  pendingLabel,
  variant = "outline",
  confirmation,
}: ActionButtonProps) {
  const [state, formAction, pending] = useActionState(action, initialDashboardActionState);

  return (
    <form
      action={formAction}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        if (confirmation && !window.confirm(confirmation)) event.preventDefault();
      }}
    >
      <input type="hidden" name={fieldName} value={id} />
      <Button type="submit" variant={variant} disabled={pending} className="min-h-11">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {pending ? pendingLabel : label}
      </Button>
      {state.message ? (
        <p
          className={
            state.status === "error"
              ? "w-full text-sm text-destructive"
              : "w-full text-sm text-muted-foreground"
          }
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

type ReviewFormProps = {
  bookingId: string;
  reviewId?: string;
  initialRating?: number;
  initialComment?: string | null;
  onClose: () => void;
};

export function ReviewForm({
  bookingId,
  reviewId,
  initialRating = 5,
  initialComment = "",
  onClose,
}: ReviewFormProps) {
  const action = reviewId ? updateCosplayerReview : createCosplayerReview;
  const [state, formAction, pending] = useActionState(action, initialDashboardActionState);
  const ratingId = useId();
  const commentId = useId();

  return (
    <form action={formAction} className="w-full space-y-4 rounded-lg border bg-muted/20 p-4">
      <input type="hidden" name="bookingId" value={bookingId} />
      {reviewId ? <input type="hidden" name="reviewId" value={reviewId} /> : null}
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <div className="space-y-2">
          <Label htmlFor={ratingId}>Rating</Label>
          <Select name="rating" defaultValue={String(initialRating)} required>
            <SelectTrigger id={ratingId} className="min-h-11 w-full" aria-label="Rating ulasan">
              <SelectValue placeholder="Pilih rating" />
            </SelectTrigger>
            <SelectContent>
              {[5, 4, 3, 2, 1].map((rating) => (
                <SelectItem key={rating} value={String(rating)}>
                  {rating} dari 5
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={commentId}>Komentar</Label>
          <Textarea
            id={commentId}
            name="comment"
            defaultValue={initialComment ?? ""}
            maxLength={2000}
            rows={4}
            placeholder="Ceritakan pengalaman pemotretanmu (opsional)."
          />
        </div>
      </div>
      {state.message ? (
        <p
          className={state.status === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
          role={state.status === "error" ? "alert" : "status"}
        >
          {state.message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending} className="min-h-11">
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {pending ? "Menyimpan..." : reviewId ? "Simpan perubahan" : "Kirim ulasan"}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose} className="min-h-11">
          Tutup
        </Button>
      </div>
    </form>
  );
}
