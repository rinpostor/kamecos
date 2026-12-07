"use client";

import { useActionState, useState } from "react";
import { Star, Loader2 } from "lucide-react";

import {
  replyReview,
} from "@/app/dashboard/kameko/actions";
import { initialKamekoActionState } from "@/app/dashboard/kameko/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { formatDateId } from "@/lib/booking-shared";

type ReviewListProps = {
  reviews: Array<{
    id: string;
    booking_id: string;
    kameko_id: string;
    reviewer_id: string;
    rating: number;
    comment: string | null;
    reply: string | null;
    replied_at: string | null;
    created_at: string;
    cosplayer_name: string;
    cosplayer_handle: string | null;
  }>;
};

function ratingStars(rating: number) {
  const filled = Math.max(0, Math.min(5, rating));
  return (
    <span className="flex items-center gap-0.5 text-amber-400" aria-label={`Rating ${rating} dari 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className="size-4" aria-hidden={i > filled} />
      ))}
    </span>
  );
}

export function ReviewList({ reviews }: ReviewListProps) {
  const [replyingFor, setReplyingFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");

  const [replyState, replyAction, replyPending] = useActionState(
    replyReview,
    initialKamekoActionState,
  );

  const isReplying = replyingFor ? replyPending : false;

  function startReply(reviewId: string) {
    setReplyingFor(reviewId);
    setReplyText("");
  }

  function cancelReply() {
    setReplyingFor(null);
    setReplyText("");
  }

  function handleReplySubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!replyingFor || !replyText.trim()) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    form.set("reviewId", replyingFor);
    form.set("reply", replyText.trim());
    replyAction(form);
  }

  if (reviews.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
        <div className="mb-3 size-6 opacity-50" aria-hidden="true" />
        <h3 className="mb-1 font-medium text-foreground">Belum ada ulasan</h3>
        <p>
          Ulasan dari cosplayer akan muncul di sini setelah sesi selesai dan
          mereka menulis ulasan.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Ulasan Masuk</CardTitle>
          <CardDescription>
            Daftar ulasan cosplayer terhadap sesi pemotretan Anda. Anda dapat
            membalas setiap ulasan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-0 pt-4">
          {reviews.map((review) => (
            <Card key={review.id} className="flex flex-col gap-3">
              <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground font-semibold">
                    {review.cosplayer_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold leading-tight truncate">
                      {review.cosplayer_name}
                    </p>
                    {review.cosplayer_handle ? (
                      <p className="text-xs text-muted-foreground truncate">
                        @{review.cosplayer_handle}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {ratingStars(review.rating)}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {review.comment ? (
                  <p className="whitespace-pre-wrap">{review.comment}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">Tanpa komentar.</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {formatDateId(review.created_at)}
                </p>
                {review.reply ? (
                  <div className="rounded-lg border border-primary/20 bg-gradient-to-r from-secondary to-muted p-3">
                    <p className="text-sm text-primary font-medium mb-1">
                      Balasan Anda:
                    </p>
                    <p className="text-sm whitespace-pre-wrap">{review.reply}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateId(review.replied_at ?? "")}
                    </p>
                  </div>
                ) : (
                  <form
                    onSubmit={handleReplySubmit}
                    className="space-y-3"
                    hidden={replyingFor !== null && replyingFor !== review.id}
                  >
                    <div className="space-y-2">
                      <Label htmlFor={`reply-${review.id}`}>Balas ulasan</Label>
                      <Textarea
                        id={`reply-${review.id}`}
                        name="reply"
                        defaultValue={replyText}
                        onChange={(event) => setReplyText(event.target.value)}
                        rows={3}
                        placeholder="Ketik balasan Anda untuk ulasan ini..."
                        maxLength={2000}
                      />
                    </div>
                    {replyState.message && (
                      <p
                        className={
                          replyState.status === "error"
                            ? "text-sm text-destructive"
                            : "text-sm text-muted-foreground"
                        }
                        role={replyState.status === "error" ? "alert" : "status"}
                      >
                        {replyState.message}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <Button
                        type="submit"
                        disabled={isReplying}
                        className="min-h-11"
                      >
                        {isReplying ? (
                          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                        ) : null}
                        Kirim balasan
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={cancelReply}
                        disabled={isReplying}
                        className="min-h-11"
                      >
                        Batal
                      </Button>
                    </div>
                  </form>
                )}
                {review.reply === null && replyingFor !== review.id ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => startReply(review.id)}
                    className="min-h-auto px-3"
                  >
                    Balas
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
