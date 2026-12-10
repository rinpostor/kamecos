"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";

import {
  createPortfolioItem,
  deletePortfolioItem,
  updatePortfolioItem,
} from "@/app/dashboard/kameko/actions";
import { initialKamekoActionState, type KamekoActionState } from "@/app/dashboard/kameko/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PortfolioTabProps = {
  /** profiles.id kameko; dipakai untuk link ke profil publik. */
  profileId: string;
  portfolio: Array<{
    id: string;
    title: string;
    image_url: string;
    genre: string;
    created_at: string;
  }>;
};

function emptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <div className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">Belum ada portofolio</h3>
      <p>
        Unggah foto hasil pemotretan Anda dengan judul dan genre agar tampil
        di profil publik.
      </p>
    </div>
  );
}

export function PortfolioTab({ portfolio, profileId }: PortfolioTabProps) {
  const [adding, setAdding] = useState(false);

  const [createState, createAction, createPending] = useActionState(
    createPortfolioItem,
    initialKamekoActionState,
  );

  return (
    <div className="space-y-5">
      {portfolio.length === 0 && !adding ? emptyState() : null}

      <div className="rounded-xl border bg-card p-4">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Kelola portofolio</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAdding(!adding)}
            className="min-h-auto px-2"
          >
            {adding ? "Batal tambah" : "Tambah item"}
          </Button>
        </CardHeader>
        <CardContent className="space-y-4 p-0 pt-4">
          {adding && (
            <AddPortfolioForm
              pending={createPending}
              message={createState.message}
              status={createState.status}
              createAction={createAction}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {portfolio.map((item) => (
              <PortfolioItemCard key={item.id} item={item} profileId={profileId} />
            ))}
          </div>
        </CardContent>
      </div>
    </div>
  );
}

function AddPortfolioForm({
  pending,
  message,
  status,
  createAction,
}: {
  pending: boolean;
  message: string | null;
  status: KamekoActionState["status"];
  createAction: (formData: FormData) => void;
}) {
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    createAction(form);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <CardHeader>
        <CardTitle className="text-base">Tambah item portofolio</CardTitle>
        <CardDescription>
          Unggah gambar hasil pemotretan, berikan judul, dan pilih genre.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 p-0 pt-4">
        <div className="space-y-2">
          <Label htmlFor="portfolioTitle">Judul</Label>
          <Input
            id="portfolioTitle"
            name="title"
            placeholder="Contoh: Dark Fantasy Cosplay"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="portfolioGenre">Genre</Label>
          <Input
            id="portfolioGenre"
            name="genre"
            placeholder="Contoh: Dark Fantasy, Special Effects"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="portfolioImage">Gambar</Label>
          <input
            id="portfolioImage"
            type="file"
            name="image"
            accept="image/*"
            required
            className="block w-full text-sm text-muted-foreground file:mr-3 file:py-2 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-gradient-to-r file:from-secondary file:to-accent file:text-foreground file:border file:border-blue-200 hover:file:from-secondary hover:file:to-accent"
          />
        </div>
        {message && (
          <p
            className={status === "error" ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
            role={status === "error" ? "alert" : "status"}
          >
            {message}
          </p>
        )}
        <div className="flex items-center gap-2 pt-2">
          <Button type="submit" disabled={pending} className="min-h-11">
            {pending ? (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            ) : null}
            Simpan item
          </Button>
        </div>
      </CardContent>
    </form>
  );
}

function PortfolioItemCard({ item, profileId }: { item: { id: string; title: string; image_url: string; genre: string; created_at: string }; profileId: string }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [genre, setGenre] = useState(item.genre);

  const [updateState, updateAction, updatePending] = useActionState(
    updatePortfolioItem,
    initialKamekoActionState,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deletePortfolioItem,
    initialKamekoActionState,
  );

  function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("portfolioId", item.id);
    form.set("title", title);
    form.set("genre", genre);
    updateAction(form);
  }

  function handleDelete(event: React.FormEvent) {
    event.preventDefault();
    if (!window.confirm("Hapus item portofolio ini?")) return;
    const form = new FormData(event.currentTarget as HTMLFormElement);
    form.set("portfolioId", item.id);
    deleteAction(form);
  }

  return (
    <Card className="flex flex-col h-full">
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai */}
          <img
            src={item.image_url}
            alt={item.title}
            className="size-10 rounded-md object-cover border"
          />
          <span className="text-xs font-medium text-muted-foreground truncate max-w-[120px]">
            {item.title}
          </span>
        </div>
        <Badge variant="outline" className="text-xs">
          {item.genre}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3 flex-1">
        {editing ? (
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor={`edit-title-${item.id}`}>Judul</Label>
              <Input
                id={`edit-title-${item.id}`}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`edit-genre-${item.id}`}>Genre</Label>
              <Input
                id={`edit-genre-${item.id}`}
                value={genre}
                onChange={(event) => setGenre(event.target.value)}
                required
              />
            </div>
            {updateState.message && (
              <p
                className={
                  updateState.status === "error"
                    ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                }
                role={updateState.status === "error" ? "alert" : "status"}
              >
                {updateState.message}
              </p>
            )}
            <div className="flex items-center gap-2 pt-2">
              <Button
                type="submit"
                disabled={updatePending}
                className="min-h-11"
              >
                {updatePending ? (
                  <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                ) : null}
                Simpan
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => {
                setTitle(item.title);
                setGenre(item.genre);
                setEditing(false);
              }} className="min-h-11">
                Batal
              </Button>
            </div>
          </form>
        ) : (
          <>
            <p className="text-sm">{item.genre}</p>
            <p className="text-xs text-muted-foreground">
              Diupload {new Date(item.created_at).toLocaleDateString("id-ID")}
            </p>
          </>
        )}
      </CardContent>
      <CardContent className="space-y-2 border-t pt-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/profil/kameko/${profileId}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-input bg-transparent px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors"
          >
            <ArrowRight className="mr-1 size-3.5" aria-hidden="true" />
            Lihat detail
          </Link>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setTitle(item.title);
                setGenre(item.genre);
                setEditing(true);
              }}
              className="min-h-auto px-2"
            >
              Edit
            </Button>
            <form
              action={deleteAction}
              onSubmit={handleDelete}
              className="flex items-center gap-2"
            >
              <input type="hidden" name="portfolioId" value={item.id} />
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                disabled={deletePending}
                className="min-h-auto px-2.5"
              >
                {deletePending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : null}
                Hapus
              </Button>
              {deleteState.message && (
                <p className="text-xs text-destructive mt-1">
                  {deleteState.message}
                </p>
              )}
            </form>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
