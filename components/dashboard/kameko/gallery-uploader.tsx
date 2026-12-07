"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Upload, Loader2 } from "lucide-react";

import {
  uploadGalleryImages,
  deleteGalleryImage,
} from "@/app/dashboard/kameko/actions";
import { initialKamekoActionState } from "@/app/dashboard/kameko/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type GalleryUploaderProps = {
  gallery: Array<{
    id: string;
    booking_id: string;
    kameko_id: string;
    cosplayer_id: string;
    image_url: string;
    signed_url?: string | null;
    is_edited: boolean;
    created_at: string;
  }>;
  bookings: Array<{
    id: string;
    status: string;
    slot_date: string;
    start_time: string | null;
    end_time: string | null;
  }>;
};

function formatDateId(dateStr: string | null | undefined) {
  if (!dateStr) return "-";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function getCompletedBookings(bookings: GalleryUploaderProps["bookings"]) {
  return bookings.filter((b) => b.status === "selesai");
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_TOTAL_SIZE = 50 * 1024 * 1024; // 50 MB
const MAX_FILES = 20;

async function compressImage(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(img.src);
      const canvas = document.createElement("canvas");
      let { width, height } = img;
      const maxDim = Math.max(width, height);
      if (maxDim > 2560) {
        const scale = 2560 / maxDim;
        width *= scale;
        height *= scale;
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size < file.size) {
            const compressed = new File([blob], file.name, {
              type: "image/jpeg",
              lastModified: Date.now(),
            });
            resolve(compressed);
          } else {
            resolve(file);
          }
        }, "image/jpeg", 0.85);
    };
    img.onerror = () => {
      URL.revokeObjectURL(img.src);
      resolve(file);
    };
  });
}

export function GalleryUploader({ gallery, bookings }: GalleryUploaderProps) {
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isEdited, setIsEdited] = useState(false);

  const [uploadState, uploadAction, uploadPending] = useActionState(
    uploadGalleryImages,
    initialKamekoActionState,
  );
  const [deleteState, deleteAction, deletePending] = useActionState(
    deleteGalleryImage,
    initialKamekoActionState,
  );

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Satu-satunya input file ada di dalam <form> (name="images"). File yang
  // dikirim adalah hasil kompresi, jadi FileList input harus disinkronkan dari
  // state setiap kali daftar file berubah (tambah/hapus).
  useEffect(() => {
    const input = fileInputRef.current;
    if (!input) return;
    const dataTransfer = new DataTransfer();
    selectedFiles.forEach((file) => dataTransfer.items.add(file));
    input.files = dataTransfer.files;
  }, [selectedFiles]);

  async function processFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    const compressedFiles: File[] = [];

    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      if (file.size > MAX_FILE_SIZE) continue;

      let processedFile = file;
      if (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp") {
        try {
          const compressed = await compressImage(file);
          if (compressed.size < file.size) {
            processedFile = compressed;
          } else {
            // compression would make it bigger, keep original
          }
        } catch {
          // fallback to original on error (e.g., HEIC)
        }
      }
      compressedFiles.push(processedFile);
    }

    if (compressedFiles.length > MAX_FILES) {
      alert(`Maksimal ${MAX_FILES} gambar per unggahan.`);
      return;
    }
    if (compressedFiles.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_SIZE) {
      alert(`Total ukuran file melebihi batas 50 MB per unggahan.`);
      return;
    }

    setSelectedFiles((prev) => [...prev, ...compressedFiles]);
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    await processFiles(event.target.files ?? []);
    // Kosongkan nilai input; FileList asli disinkronkan lagi dari state lewat useEffect.
    event.target.value = "";
  }

  async function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (uploadPending) return;
    await processFiles(event.dataTransfer.files);
  }

  function removeFile(index: number) {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  }

  if (gallery.length === 0 && selectedFiles.length === 0) {
    if (getCompletedBookings(bookings).length === 0) {
      return (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
          <Upload className="mb-3 size-6 opacity-50" aria-hidden="true" />
          <h3 className="mb-1 font-medium text-foreground">Belum ada sesi selesai</h3>
          <p>
            Galeri hasil hanya tersedia untuk booking dengan status Selesai.
            Selesaikan sesi pemotretan terlebih dahulu.
          </p>
        </div>
      );
    }
  }

  return (
    <div className="space-y-5">
      {getCompletedBookings(bookings).length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Unggah Hasil Sesi</CardTitle>
            <CardDescription>
              Pilih booking yang sudah selesai, unggah foto hasil pemotretan,
              dan tandai apakah sudah diedit.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 p-0 pt-4">
            <div className="space-y-2">
              <Label htmlFor="galleryBooking">Pilih booking</Label>
              <select
                id="galleryBooking"
                value={selectedBookingId ?? ""}
                onChange={(event) => setSelectedBookingId(event.target.value || null)}
                required
                className="flex h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] md:text-sm"
              >
                <option value="">Pilih booking</option>
                {getCompletedBookings(bookings).map((b) => (
                  <option key={b.id} value={b.id}>
                    {formatDateId(b.slot_date)} ·
                    {b.start_time ? String(b.start_time).slice(0, 5) : "-"}
                    {b.end_time ? `–${String(b.end_time).slice(0, 5)}` : ""} WIB
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  id="galleryIsEdited"
                  type="checkbox"
                  checked={isEdited}
                  onChange={(event) => setIsEdited(event.target.checked)}
                />
                <Label htmlFor="galleryIsEdited" className="ml-2 text-sm">
                  Tandai sebagai sudah diedit
                </Label>
              </div>
            </div>
            <form action={uploadAction} className="flex flex-col items-center gap-3 pt-3">
              <input type="hidden" name="bookingId" value={selectedBookingId ?? ""} />
              <input type="hidden" name="isEdited" value={isEdited ? "true" : "false"} />
              <div
                className="border-2 border-dashed rounded-lg p-4 text-center w-full"
                onDragOver={(event) => event.preventDefault()}
                onDrop={handleDrop}
              >
                <input
                  type="file"
                  name="images"
                  accept="image/*"
                  multiple
                  required
                  disabled={uploadPending}
                  className="sr-only"
                  id="galleryFilesInput"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                />
                <label
                  htmlFor="galleryFilesInput"
                  className={cn(
                    "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-4 text-sm",
                    selectedFiles.length > 0
                      ? "bg-muted text-muted-foreground border-border"
                      : "bg-background text-muted-foreground border-border hover:bg-muted hover:border-border",
                    "transition-colors cursor-pointer w-full"
                  )}
                >
                  <Upload className="size-5 opacity-50" aria-hidden="true" />
                  <span>Seret dan lepaskan gambar di sini, atau pilih berkas</span>
                  {selectedFiles.length > 0 && (
                    <p className="text-xs text-muted-foreground mt-1">
                      {selectedFiles.length} berkas dipilih
                    </p>
                  )}
                </label>
                {selectedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2 justify-center max-w-xs mx-auto">
                    {selectedFiles.map((file, index) => {
                      const url = URL.createObjectURL(file);
                      return (
                        <div
                          key={index}
                          className="relative flex size-10 items-center justify-center rounded-md border border-muted bg-muted/50 p-1"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai */}
                          <img
                            src={url}
                            alt={file.name}
                            className="size-full rounded-md object-cover"
                          />
                          <span className="absolute bottom-1 left-1 right-1 bg-black/50 text-white text-[10px] text-center px-1">
                            {(file.size / 1024).toFixed(1)} KB
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(url);
                              removeFile(index);
                            }}
                            className="absolute top-1 right-1 size-6 rounded-full bg-destructive/90 text-white text-xs hover:bg-destructive transition-colors"
                            aria-label={`Hapus ${file.name}`}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {uploadState.message && (
                <p
                  className={
                    uploadState.status === "error"
                      ? "text-sm text-destructive"
                    : "text-sm text-muted-foreground"
                  }
                  role={uploadState.status === "error" ? "alert" : "status"}
                >
                  {uploadState.message}
                </p>
              )}
              <div className="flex items-center gap-3 pt-3">
                <Button
                  type="submit"
                  formAction={uploadAction}
                  disabled={
                    !selectedBookingId ||
                    selectedFiles.length === 0 ||
                    uploadPending
                  }
                  className="min-h-11"
                >
                  {uploadPending ? (
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  Unggah gambar
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Galeri Hasil</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 p-0 pt-4">
          {gallery.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
              <div className="mb-3 size-6 opacity-50" aria-hidden="true" />
              <h3 className="mb-1 font-medium text-foreground">Belum ada gambar galeri</h3>
              <p>Unggah hasil foto sesi di atas.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {gallery.map((item) => {
                // Bucket privat: hanya signed_url yang bisa diakses.
                // Jangan fallback ke image_url mentah (akan 403/404).
                const displayUrl = item.signed_url ?? undefined;
                return (
                  <Card key={item.id} className="flex flex-col h-full">
                    <CardContent className="flex-1 relative">
                      {displayUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai
                        <img
                          src={displayUrl}
                          alt={item.is_edited ? "Diedit" : "Hasil sesi"}
                          className="size-full aspect-square object-cover rounded-lg"
                        />
                      ) : (
                        <div className="size-full aspect-square rounded-lg bg-muted/50 flex items-center justify-center">
                          <span className="text-xs text-muted-foreground">Tautan kedaluwarsa, muat ulang</span>
                        </div>
                      )}
                      {item.is_edited && (
                        <Badge variant="secondary" className="absolute top-2 left-2 z-10 text-xs">
                          Diedit
                        </Badge>
                      )}
                    </CardContent>
                    <CardContent className="space-y-2 border-t pt-3 pb-3">
                      <form
                        action={deleteAction}
                        onSubmit={(e) => {
                          if (!window.confirm("Hapus gambar ini dari galeri hasil?")) {
                            e.preventDefault();
                          }
                        }}
                      >
                        <input type="hidden" name="galleryId" value={item.id} />
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground truncate">
                            {formatDateId(item.created_at)}
                          </p>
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
                        </div>
                      </form>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}