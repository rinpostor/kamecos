"use client";

import { useActionState, useState } from "react";
import { ArrowRight, Loader2, Pin, PinOff } from "lucide-react";
import Link from "next/link";

import {
  createCosplayerPortfolioItem,
  deleteCosplayerPortfolioItem,
  toggleCosplayerPortfolioPin,
  updateCosplayerPortfolioItem,
} from "@/app/dashboard/cosplayer/actions";
import { initialDashboardActionState, type DashboardActionState } from "@/lib/cosplayer-dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type PortfolioTabProps = {
  /** profiles.id pemilik portofolio; dipakai untuk link ke profil publik. */
  profileId: string;
  portfolio: Array<{
    id: string;
    title: string;
    image_url: string;
    character_name: string | null;
    created_at: string;
    is_pinned?: boolean;
  }>;
};

function emptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <div className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">Belum ada portofolio</h3>
      <p>
        Unggah foto cosplay Anda dengan judul dan nama karakter agar tampil
        di profil publik.
      </p>
    </div>
  );
}

export function PortfolioTab({ portfolio, profileId }: PortfolioTabProps) {
  const [adding, setAdding] = useState(false);

  const [createState, createAction, createPending] = useActionState(
    createCosplayerPortfolioItem,
    initialDashboardActionState,
  );

  return (
    <div className="space-y-5">
      {portfolio.length === 0 && !adding ? emptyState() : null}

      <div className="rounded-xl border bg-card p-4">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div className="space-y-1">
            <CardTitle className="text-base">Kelola portofolio</CardTitle>
            <CardDescription>
              Sematkan satu foto agar tampil di galeri beranda. Foto lain tetap
              tampil di profil publik Anda.
            </CardDescription>
          </div>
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
  status: DashboardActionState["status"];
  createAction: (formData: FormData) => void;
}) {
  return (
    <form action={createAction} className="space-y-4 rounded-lg border bg-muted/20 p-4">
      <CardHeader>
        <CardTitle className="text-base">Tambah item portofolio</CardTitle>
        <CardDescription>
          Unggah foto cosplay, berikan judul, dan isi nama karakter (opsional).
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
            maxLength={120}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="portfolioCharacter">Nama Karakter (opsional)</Label>
          <Input
            id="portfolioCharacter"
            name="characterName"
            placeholder="Contoh: Re:Zero - Rem"
            maxLength={120}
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

function PortfolioItemCard({ item, profileId }: { item: { id: string; title: string; image_url: string; character_name: string | null; created_at: string; is_pinned?: boolean }; profileId: string }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [characterName, setCharacterName] = useState(item.character_name ?? "");

  const [updateState, updateAction, updatePending] = useActionState(
    updateCosplayerPortfolioItem,
    initialDashboardActionState,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteCosplayerPortfolioItem,
    initialDashboardActionState,
  );
  const [pinState, pinAction, pinPending] = useActionState(
    toggleCosplayerPortfolioPin,
    initialDashboardActionState,
  );

  function handleDelete(event: React.FormEvent<HTMLFormElement>) {
    if (!window.confirm("Hapus item portofolio ini?")) {
      event.preventDefault();
    }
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
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {item.is_pinned && (
            <Badge className="text-xs">Disematkan</Badge>
          )}
          <Badge variant="outline" className="text-xs">
            {item.character_name ? "Character" : "General"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 flex-1">
        {editing ? (
          <form action={updateAction} className="space-y-3">
            <input type="hidden" name="portfolioId" value={item.id} />
            <div className="space-y-2">
              <Label htmlFor={`edit-title-${item.id}`}>Judul</Label>
              <Input
                id={`edit-title-${item.id}`}
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                required
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor={`edit-character-${item.id}`}>Nama Karakter (opsional)</Label>
              <Input
                id={`edit-character-${item.id}`}
                name="characterName"
                value={characterName}
                onChange={(event) => setCharacterName(event.target.value)}
                maxLength={120}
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
                setCharacterName(item.character_name ?? "");
                setEditing(false);
              }} className="min-h-11">
                Batal
              </Button>
            </div>
          </form>
        ) : (
          <>
            <p className="text-sm">{item.title}</p>
            {item.character_name && (
              <p className="text-sm text-muted-foreground">{item.character_name}</p>
            )}
            <p className="text-xs text-muted-foreground">
              Diupload {new Date(item.created_at).toLocaleDateString("id-ID")}
            </p>
          </>
        )}
      </CardContent>
      <CardContent className="space-y-2 border-t pt-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/profil/cosplayer/${profileId}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-input bg-transparent px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors"
          >
            <ArrowRight className="mr-1 size-3.5" aria-hidden="true" />
            Lihat detail
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <form action={pinAction}>
              <input type="hidden" name="portfolioId" value={item.id} />
              <Button
                type="submit"
                variant={item.is_pinned ? "secondary" : "outline"}
                size="sm"
                disabled={pinPending}
                className="min-h-auto px-2"
              >
                {pinPending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : item.is_pinned ? (
                  <PinOff className="mr-1 size-3.5" aria-hidden="true" />
                ) : (
                  <Pin className="mr-1 size-3.5" aria-hidden="true" />
                )}
                {item.is_pinned ? "Lepas" : "Sematkan"}
              </Button>
            </form>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setTitle(item.title);
                setCharacterName(item.character_name ?? "");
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
        {pinState.message && (
          <p
            className={pinState.status === "error" ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
            role={pinState.status === "error" ? "alert" : "status"}
          >
            {pinState.message}
          </p>
        )}
      </CardContent>
    </Card>
  );
}