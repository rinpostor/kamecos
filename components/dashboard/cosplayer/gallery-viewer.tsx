"use client";

import { useState } from "react";
import { ZipWriter } from "@/lib/zip";
import { Download, Loader2, Image as ImageIcon, AlertCircle, Archive } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { CosplayerDashboardGalleryItem } from "@/lib/cosplayer-dashboard";

interface GalleryViewerProps {
  items: CosplayerDashboardGalleryItem[];
  isLoading?: boolean;
  bookingId?: string;
}

export function GalleryViewer({ items, isLoading = false, bookingId }: GalleryViewerProps) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const [zipError, setZipError] = useState<string | null>(null);

  async function handleDownloadAll() {
    setZipError(null);
    setZipProgress({ current: 0, total: items.length });
    
    try {
      const zip = new ZipWriter();
      
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setZipProgress({ current: i + 1, total: items.length });
        
        // Bucket privat: hanya signed_url yang bisa diakses. Tanpa signed URL, lewati item ini.
        const fetchUrl = item.signed_url;
        if (!fetchUrl) {
          console.warn(`No signed URL available for ${item.id}`);
          continue;
        }
        
        try {
          const response = await fetch(fetchUrl);
          if (!response.ok) {
            console.warn(`Failed to fetch ${item.id}: ${response.status}`);
            continue;
          }
          const arrayBuffer = await response.arrayBuffer();
          const bytes = new Uint8Array(arrayBuffer);
          
          // Derive extension from object path (item.image_url), not from fetch URL query
          const objectPath = item.image_url;
          const ext = objectPath.split('.').pop()?.split('?')[0]?.split('#')[0] || 'jpg';
          const filename = `foto-${item.id.slice(0, 8)}-${i + 1}.${ext}`;
          
          zip.add(filename, bytes);
        } catch (err) {
          console.warn(`Failed to add ${item.id} to zip:`, err);
        }
      }
      
      const blob = await zip.generateBlob();
      
      const bookingIdShort =
        bookingId?.slice(0, 8) || items[0]?.booking_id?.slice(0, 8) || "gallery";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `galeri-${bookingIdShort}.zip`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error("Failed to create zip:", err);
      setZipError("Gagal membuat file ZIP. Coba unduh per foto.");
    } finally {
      setZipProgress(null);
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Memuat galeri...
          </div>
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <ImageIcon className="mx-auto mb-3 size-8 opacity-30" aria-hidden="true" />
          <h3 className="font-medium text-foreground">Belum ada foto hasil</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Foto hasil akan muncul di sini setelah kameko mengunggah galeri dan sesi selesai.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <CardTitle className="text-lg">Galeri Hasil</CardTitle>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{items.length} foto</span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadAll}
            disabled={zipProgress !== null}
            className="min-h-9"
          >
            <Archive className="mr-2 size-4" aria-hidden="true" />
            Unduh semua
          </Button>
        </div>
      </div>

      {zipProgress && (
        <div className="rounded-lg border bg-muted/50 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium">Membuat ZIP...</span>
            <span className="text-sm text-muted-foreground">
              {zipProgress.current} / {zipProgress.total} foto
            </span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-white to-blue-200 transition-all duration-300"
              style={{ width: `${(zipProgress.current / zipProgress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {zipError && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive flex items-center gap-2">
          <AlertCircle className="size-4" aria-hidden="true" />
          {zipError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item, index) => (
          <GalleryItemCard
            key={item.id}
            item={item}
            index={index}
            downloadingId={downloadingId}
            setDownloadingId={setDownloadingId}
          />
        ))}
      </div>
    </div>
  );
}

function GalleryItemCard({
  item,
  index,
  downloadingId,
  setDownloadingId,
}: {
  item: CosplayerDashboardGalleryItem;
  index: number;
  downloadingId: string | null;
  setDownloadingId: (id: string | null) => void;
}) {
  const [imageError, setImageError] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);

  const handleDownload = async () => {
    setDownloadingId(item.id);
    try {
      // Bucket privat: hanya signed_url yang bisa diakses
      const fetchUrl = item.signed_url;
      if (!fetchUrl) throw new Error("Tautan unduh sudah kedaluwarsa, muat ulang halaman");

      const response = await fetch(fetchUrl);
      if (!response.ok) throw new Error("Gagal mengunduh");

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      
      // Derive extension from object path
      const objectPath = item.image_url;
      const ext = objectPath.split('.').pop()?.split('?')[0]?.split('#')[0] || 'jpg';
      a.download = `foto-${item.id.slice(0, 8)}.${ext}`;
      
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Download error:", error);
      alert("Gagal mengunduh foto. Coba buka link lalu simpan manual.");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleOpenInNewTab = () => {
    const fetchUrl = item.signed_url;
    if (fetchUrl) {
      window.open(fetchUrl, "_blank", "noopener,noreferrer");
    }
  };

  const isDownloading = downloadingId === item.id;

  // Bucket privat: preview hanya bisa pakai signed_url
  const displayUrl = item.signed_url ?? undefined;
  const hasValidUrl = Boolean(displayUrl) && !item.expired;

  return (
    <Card className="group overflow-hidden">
      <div className="relative aspect-square bg-muted overflow-hidden">
        {!imageLoaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-muted/50">
            <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>
        )}
        {hasValidUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai
          <img
            src={displayUrl}
            alt={`Foto hasil ${index + 1}`}
            className={cn(
              "absolute inset-0 w-full h-full object-cover transition-opacity duration-300",
              imageLoaded ? "opacity-100" : "opacity-0",
              imageError && "opacity-0"
            )}
            onLoad={() => setImageLoaded(true)}
            onError={() => {
              setImageError(true);
              setImageLoaded(true);
            }}
          />
        ) : null}
        {(!hasValidUrl || imageError) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-muted/50 p-4 text-center">
            <AlertCircle className="size-6 text-destructive/80" aria-hidden="true" />
            <p className="text-xs text-muted-foreground">
              {imageError
                ? "Gagal memuat gambar"
                : item.expired
                  ? "Tautan kedaluwarsa (24 jam), file sudah dihapus"
                  : "Tautan kedaluwarsa, muat ulang halaman"}
            </p>
            {hasValidUrl && (
              <Button variant="outline" size="sm" onClick={handleOpenInNewTab}>
                Buka di tab baru
              </Button>
            )}
          </div>
        )}
        {item.is_edited && (
          <span className="absolute top-2 right-2 rounded-full bg-blue-200/90 px-2 py-0.5 text-[10px] font-medium text-blue-900">
            Diedit
          </span>
        )}
      </div>
      <CardContent className="p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {new Date(item.created_at).toLocaleDateString("id-ID", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={handleDownload}
            disabled={downloadingId === item.id || !hasValidUrl}
            aria-label={`Unduh ${item.id.slice(0, 8)}`}
            className="h-8 w-8"
          >
            {isDownloading ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-4" aria-hidden="true" />
            )}
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {new Date(item.created_at).toLocaleDateString("id-ID", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </p>
      </CardContent>
    </Card>
  );
}