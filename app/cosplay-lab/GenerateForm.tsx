"use client";

import React, { useEffect } from "react";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Sparkles, Info, AlertCircle, CheckCircle2, X, Camera, Wand2, Download, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatRupiah } from "@/lib/booking-shared";
import { claimFreeTrial, getFreeTrialStatus, getUserGenerations, deleteUserGeneration } from "./actions";

interface CosplayStyle {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  creditCost: number;
  previewImagePath: string | null;
}

interface StyleOptionProps {
  style: CosplayStyle;
  isSelected: boolean;
  onSelect: () => void;
}

function StyleOption({ style, isSelected, onSelect }: StyleOptionProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`relative group rounded-2xl border-2 p-4 transition-all cursor-pointer ${
        isSelected
          ? "border-primary bg-gradient-to-r from-secondary to-muted ring-2 ring-primary/30"
          : "border-border hover:border-primary/50 bg-background"
      }`}
      aria-pressed={isSelected}
    >

      <div className="mt-4 space-y-2">
        <h3 className="font-semibold text-lg">{style.name}</h3>
        <p className="text-sm text-muted-foreground line-clamp-2">{style.description || "Tidak ada deskripsi"}</p>
        <div className="flex items-center justify-between pt-2 border-t border-border/50">
          <span className="font-semibold text-primary text-lg">{formatRupiah(style.creditCost)} kredit</span>
          <Badge variant="outline" className="text-xs">1 variasi</Badge>
        </div>
      </div>
    </button>
  );
}

interface UploadAreaProps {
  previewUrl: string | null;
  onFileSelect: (file: File) => void;
  onRemove: () => void;
  isGenerating: boolean;
}

function UploadArea({ previewUrl, onFileSelect, onRemove, isGenerating }: UploadAreaProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFileSelect(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  if (previewUrl) {
    return (
      <div className="relative rounded-2xl overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai */}
        <img
          src={previewUrl}
          alt="Preview foto Anda"
          className="w-full h-64 object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
        <div className="absolute bottom-4 left-4 right-4 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onRemove}
            disabled={isGenerating}
            className="flex-1"
          >
            <RotateCcw className="mr-2 size-4" /> Ganti Foto
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={onRemove}
            disabled={isGenerating}
            className="w-12"
          >
            <X className="size-4" />
          </Button>
        </div>
        <div className="absolute top-4 left-4">
          <Badge className="border-emerald-400/40 bg-emerald-500/15 text-emerald-100">
            <CheckCircle2 className="mr-1 size-3" /> Foto Siap
          </Badge>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-2xl border-2 border-dashed transition-all ${
        isDragOver ? "border-primary bg-gradient-to-br from-secondary to-muted" : "border-border hover:border-primary/50"
      }`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      <label
        htmlFor="photo-upload"
        className="relative cursor-pointer w-full h-64 flex flex-col items-center justify-center p-8 text-center transition-colors"
      >
        <input
          type="file"
          id="photo-upload"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelect(file);
          }}
          disabled={isGenerating}
        />
        <div className="flex flex-col items-center gap-4">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center transition-colors border ${
            isDragOver ? "bg-gradient-to-r from-secondary to-accent text-foreground border-primary/40" : "bg-muted text-muted-foreground border-transparent"
          }`}>
            <Camera className="size-8" />
          </div>
          <div className="text-center">
            <p className="text-lg font-medium">Seret foto ke sini atau klik untuk pilih</p>
            <p className="text-sm text-muted-foreground">JPG, PNG, WebP • Maks 10 MB</p>
          </div>
        </div>
        {isDragOver && (
          <div className="absolute inset-0 bg-primary/15 rounded-2xl flex items-center justify-center">
            <span className="text-primary font-medium text-lg">Lepaskan di sini</span>
          </div>
        )}
      </label>
    </div>
  );
}

interface StylePickerProps {
  styles: CosplayStyle[];
  selectedStyle: CosplayStyle | null;
  onSelect: (style: CosplayStyle) => void;
  credits: number;
}

function StylePicker({ styles, selectedStyle, onSelect, credits }: StylePickerProps) {
  if (styles.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Sparkles className="mx-auto mb-4 size-12 text-muted-foreground" />
          <h3 className="text-lg font-medium mb-2">Belum ada gaya tersedia</h3>
          <p className="text-muted-foreground">Silakan coba lagi nanti atau hubungi admin.</p>
        </CardContent>
      </Card>
    );
  }

  const affordableStyles = styles.filter((s) => s.creditCost <= credits);
  const unaffordableStyles = styles.filter((s) => s.creditCost > credits);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold flex items-center gap-2">
          <Sparkles className="size-5" /> Pilih Gaya Cosplay
        </h3>
        <Badge variant="outline" className="text-sm">{styles.length} gaya tersedia</Badge>
      </div>

      {unaffordableStyles.length > 0 && affordableStyles.length > 0 && (
        <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-4">
          <div className="flex items-center gap-2 text-amber-200 mb-2">
            <AlertCircle className="size-4" />
            <span className="font-medium">Beberapa gaya memerlukan lebih banyak kredit</span>
          </div>
          <p className="text-sm text-amber-100">Anda memiliki {credits.toLocaleString("id-ID")} kredit. Gaya yang abu-abu memerlukan lebih banyak kredit.</p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {styles.map((style) => (
          <StyleOption
            key={style.id}
            style={style}
            isSelected={selectedStyle?.id === style.id}
            onSelect={() => onSelect(style)}
          />
        ))}
      </div>

      {selectedStyle && (
        <div className="rounded-xl border border-primary/30 bg-gradient-to-r from-secondary to-muted p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-gradient-to-r from-secondary to-accent text-foreground rounded-lg p-3 border border-primary/30">
                <Sparkles className="size-6" />
              </div>
              <div>
                <p className="font-semibold">Gaya Terpilih: {selectedStyle.name}</p>
                <p className="text-sm text-muted-foreground">{selectedStyle.description}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-primary">{formatRupiah(selectedStyle.creditCost)} kredit</p>
              <p className="text-xs text-muted-foreground">Akan dipotong dari saldo Anda</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const GUIDE_STEPS = [
  {
    number: 1,
    title: "Pilih Gaya",
    description: "Pilih gaya cosplay yang Anda inginkan. Setiap gaya memiliki biaya kredit berbeda.",
    icon: Sparkles,
  },
  {
    number: 2,
    title: "Upload Foto",
    description: "Upload foto wajah Anda yang jelas, pencahayaan baik, dan background polos untuk hasil terbaik.",
    icon: Camera,
  },
  {
    number: 3,
    title: "Generate",
    description: "Klik tombol generate dan tunggu AI memproses. Kredit akan dipotong saat proses dimulai.",
    icon: Wand2,
  },
  {
    number: 4,
    title: "Unduh Hasil",
    description: "Hasil akan muncul di tab Riwayat. Anda bisa unduh atau hapus hasil yang tidak suka.",
    icon: Download,
  },
];

function GuideSection() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Info className="size-5 text-primary" />
          Cara Menggunakan Cosplay Lab
        </CardTitle>
        <CardDescription>
          Ikuti 4 langkah mudah untuk transformasi foto Anda menjadi karakter cosplay impian
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {GUIDE_STEPS.map((step) => (
            <div key={step.number} className="flex gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-gradient-to-r from-secondary to-accent border border-primary/30 flex items-center justify-center text-foreground font-bold text-lg">
                {step.number}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <step.icon className="size-4 text-primary" />
                  <h4 className="font-medium">{step.title}</h4>
                </div>
                <p className="text-sm text-muted-foreground ml-6">{step.description}</p>
              </div>
            </div>
          ))}
        </div>
        <Separator className="my-4" />
        <div className="rounded-lg border border-primary/30 bg-primary/10 p-4">
          <div className="flex items-start gap-3">
            <Info className="size-5 text-primary mt-0.5 shrink-0" />
            <div>
              <h4 className="font-medium text-foreground">Tips Foto Terbaik</h4>
              <ul className="text-sm text-foreground mt-2 space-y-1 list-disc list-inside">
                <li>Gunakan foto wajah frontal/tegak, bukan miring</li>
                <li>Pencahayaan terang & merata (hindari bayangan keras)</li>
                <li>Background polos/bersih (dinding putih, kain polos)</li>
                <li>Ekspresi wajah natural, tidak terlalu dekat/jauh</li>
                <li>Hindari aksesoris yang menutupi wajah (kacamata, topi, masker)</li>
              </ul>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

interface GenerateFormProps {
  isGenerating: boolean;
  selectedStyle: CosplayStyle | null;
  credits: number;
  freeTrialClaimed: boolean;
  freeTrialLoading: boolean;
  onClaimFreeTrial: () => void;
  genError: string | null;
  setIsGenerating: (v: boolean) => void;
  setGenError: (v: string | null) => void;
  onGenerated: () => void;
}

function GenerateForm({
  isGenerating,
  selectedStyle, 
  credits,
  freeTrialClaimed,
  freeTrialLoading,
  onClaimFreeTrial,
  genError,
  setIsGenerating,
  setGenError,
  onGenerated,
}: GenerateFormProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");

  const handleFileSelect = (file: File) => {
    if (!file.type.startsWith("image/")) {
      alert("File harus berupa gambar (JPG, PNG, WebP)");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert("Ukuran file maksimal 10 MB");
      return;
    }
    setUploadFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemove = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setUploadFile(null);
  };

  const submitGenerate = async () => {
    if (!selectedStyle || !uploadFile) return;
    if (!prompt.trim()) {
      setGenError("Prompt wajib diisi. Jelaskan gaya yang Anda inginkan.");
      return;
    }
    setIsGenerating(true);
    setGenError(null);

    try {
      const formData = new FormData();
      formData.append("styleId", selectedStyle.id);
      formData.append("file", uploadFile);
      formData.append("prompt", prompt);
      formData.append("negativePrompt", negativePrompt);
      formData.append("variants", "1");

      const response = await fetch("/api/cosplay-image", { method: "POST", body: formData });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; jobId?: string }
        | null;

      if (!response.ok || !payload?.ok) {
        setGenError(payload?.error || `Gagal generate (HTTP ${response.status})`);
        return;
      }

      // Proses jalan di latar; pantau status supaya UI tidak menggantung dan
      // pengguna tahu pasti hasilnya (kredit dikembalikan bila gagal).
      const jobId = payload.jobId;
      if (!jobId) {
        onGenerated();
        return;
      }

      const deadline = Date.now() + 10 * 60_000;
      while (Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const statusResponse = await fetch(
          `/api/cosplay-image/status?id=${encodeURIComponent(jobId)}`,
          { cache: "no-store" },
        ).catch(() => null);
        if (!statusResponse) continue; // jaringan putus sesaat: coba lagi

        const status = (await statusResponse.json().catch(() => null)) as
          | { status?: string; error?: string | null }
          | null;
        if (!status?.status) continue;
        if (status.status === "succeeded") {
          onGenerated();
          return;
        }
        if (status.status === "failed") {
          setGenError(status.error || "Generate gagal. Kredit dikembalikan otomatis.");
          return;
        }
      }
      setGenError(
        "Proses masih berjalan lebih lama dari biasanya. Cek Riwayat beberapa saat lagi; kalau gagal, kredit dikembalikan otomatis.",
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setGenError(
        /failed to fetch|networkerror|load failed/i.test(message)
          ? "Koneksi terputus saat memproses. Cek Riwayat: kalau gagal, kredit dikembalikan otomatis."
          : message || "Gagal generate.",
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const canGenerate = previewUrl && selectedStyle && !isGenerating;

  return (
    <Card className="space-y-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Camera className="size-5" /> Upload Foto & Generate
        </CardTitle>
        <CardDescription>
          Upload foto Anda, isi prompt, lalu klik Generate
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <UploadArea
          previewUrl={previewUrl}
          onFileSelect={handleFileSelect}
          onRemove={handleRemove}
          isGenerating={isGenerating}
        />

        <div className="rounded-xl border border-border/50 p-4 space-y-4">
          <h4 className="font-medium flex items-center gap-2">
            <Wand2 className="size-4" /> Pengaturan Opsional
          </h4>
          <p className="text-sm text-muted-foreground">
            Kosongkan untuk menggunakan pengaturan default gaya yang dipilih
          </p>

          <div className="space-y-3">
            <div>
              <Label htmlFor="prompt" className="block text-sm font-medium mb-1">
                Tambahan Prompt
              </Label>
              <Input
                id="prompt"
                placeholder="contoh: sunset lighting, detailed background, cinematic lighting"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="mt-1"
                required
                maxLength={500}
              />
              <p className="text-xs text-muted-foreground">
                Wajib diisi. Ditambahkan ke prompt otomatis gaya yang dipilih.
              </p>
            </div>

            <div>
              <Label htmlFor="negativePrompt" className="block text-sm font-medium mb-1">
                Negative Prompt (Opsional)
              </Label>
              <Input
                id="negativePrompt"
                placeholder="contoh: blurry, low quality, distorted face, watermark, bad anatomy"
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                className="mt-1"
              />
              <p className="text-xs text-muted-foreground">Hal yang dihindari di hasil generate</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border/50 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">Saldo Kredit</p>
              <p className="text-sm text-muted-foreground">{credits.toLocaleString("id-ID")} kredit tersedia</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={credits > 0 ? "default" : "destructive"} className="text-lg px-4 py-2">
                {credits.toLocaleString("id-ID")} Kredit
              </Badge>
              <Button variant="outline" size="sm" asChild>
                <Link href="/cosplay-lab/topup">Top Up</Link>
              </Button>
            </div>
          </div>

          {/* Free Trial Claim Button */}
          {!freeTrialClaimed && credits < 5000 && (
            <Button
              type="button"
              variant="outline"
              className="w-full py-3 text-lg font-semibold"
              onClick={onClaimFreeTrial}
              disabled={freeTrialLoading}
            >
              {freeTrialLoading ? (
                <>
                  <Loader2 className="mr-2 size-5 animate-spin" />
                  Mengklaim Free Trial...
                </>
              ) : (
                <>
                  <Sparkles className="mr-2 size-5 text-emerald-300" />
                  Klaim Free Trial 1x (5.000 Kredit)
                </>
              )}
            </Button>
          )}

          {freeTrialClaimed && (
            <div className="rounded-lg border border-emerald-400/40 bg-emerald-500/10 p-3 flex items-center gap-2 text-emerald-100">
              <CheckCircle2 className="size-5 shrink-0" />
              <span className="font-medium">Free trial sudah diklaim!</span>
              <span className="text-sm ml-auto">5.000 kredit sudah ditambahkan ke saldo.</span>
            </div>
          )}

          {genError && (
            <div className="rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">
              {genError}
            </div>
          )}

          <Button
            type="button"
            onClick={submitGenerate}
            disabled={!canGenerate || !credits}
            className="w-full py-4 text-lg rounded-xl font-semibold transition-all"
          >
            {isGenerating ? (
              <>
                <Loader2 className="mr-2 size-5 animate-spin" />
                Memproses AI...
              </>
            ) : previewUrl ? (
              <>
                <Sparkles className="mr-2 size-5" />
                Generate Sekarang
              </>
            ) : (
              <>
                <Camera className="mr-2 size-5" />
                Upload Foto Dulu
              </>
            )}
          </Button>

          {!previewUrl && (
            <p className="text-center text-xs text-muted-foreground">
              Silakan upload foto terlebih dahulu
            </p>
          )}

          {previewUrl && !selectedStyle && (
            <p className="text-center text-xs text-amber-300">
              ⚠ Pilih gaya cosplay terlebih dahulu di atas
            </p>
          )}

          {previewUrl && selectedStyle && credits < (selectedStyle?.creditCost || 0) && (
            <div className="space-y-2 text-center">
              <p className="text-xs text-red-300">
                ⚠ Kredit tidak cukup! Butuh {(selectedStyle?.creditCost || 0) - credits} kredit lagi
              </p>
              <Button variant="outline" size="sm" asChild className="w-full">
                <Link href="/cosplay-lab/topup">Top Up Kredit (QRIS)</Link>
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

interface HistoryItem {
  id: string;
  style_name: string;
  status: string;
  credit_cost: number;
  variants: number;
  created_at: string;
  completed_at: string | null;
  result_images: Array<{ path: string; mimeType: string }> | null;
  error_detail?: string | null;
  error_code?: string | null;
}

interface HistoryTabProps {
  refreshKey: number;
  onDeleted: () => void;
}

function HistoryTab({ refreshKey, onDeleted }: HistoryTabProps) {
  const router = useRouter();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getUserGenerations()
      .then((items) => {
        if (!cancelled) setHistory(items);
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const handleDelete = async (id: string) => {
    if (!window.confirm("Hapus generasi ini? File hasil juga akan dihapus.")) return;
    setDeletingId(id);
    try {
      const fd = new FormData();
      fd.append("generationId", id);
      await deleteUserGeneration(fd);
      setHistory((prev) => prev.filter((h) => h.id !== id));
      router.refresh();
      onDeleted();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Gagal menghapus generasi.");
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) +
      " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  };

  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="rounded-xl border border-border/50 p-4 space-y-3 animate-pulse">
            <div className="aspect-square bg-muted rounded-lg" />
            <div className="h-4 w-2/3 bg-muted rounded" />
            <div className="h-3 w-1/2 bg-muted rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div id="history-content">
        <div className="text-center py-12">
          <Sparkles className="mx-auto mb-4 size-12 text-muted-foreground" />
          <h3 className="text-lg font-medium mb-2">Belum ada generasi</h3>
          <p className="text-muted-foreground mb-6">Buat generasi pertama Anda di tab Generate</p>
          <Button onClick={() => (document.querySelector('[role="tab"][data-value="generate"]') as HTMLElement)?.click()}>
            <Sparkles className="mr-2 size-4" /> Mulai Generate
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div id="history-content" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {history.map((item) => {
        const images = item.result_images ?? [];
        const statusLabel = item.status === "succeeded" ? "Selesai"
          : item.status === "failed" ? "Gagal"
          : item.status === "processing" ? "Memproses" : item.status;
        const statusColor = item.status === "succeeded" ? "bg-emerald-500/15 text-emerald-100 border-emerald-400/40"
          : item.status === "failed" ? "bg-red-500/15 text-red-200 border-red-400/40"
          : "bg-amber-500/15 text-amber-100 border-amber-400/40";
        return (
          <div key={item.id} className="rounded-xl border border-border/50 overflow-hidden bg-card flex flex-col">
            <div className="relative aspect-square bg-muted">
              {item.status === "succeeded" && images.length > 0 ? (
                // eslint-disable-next-line @next/next/no-img-element -- URL dinamis (signed/blob), next/image tidak dipakai
                <img
                  src={`/api/cosplay-image/${item.id}/0`}
                  alt={item.style_name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                  {item.status === "failed" ? <X className="size-10 text-red-300" /> : <Sparkles className="size-10" />}
                </div>
              )}
              <span className={`absolute top-2 right-2 text-xs px-2 py-0.5 rounded-full border ${statusColor}`}>
                {statusLabel}
              </span>
            </div>
            <div className="p-4 space-y-2 flex-1 flex flex-col">
              <h4 className="font-medium truncate">{item.style_name}</h4>
              <p className="text-xs text-muted-foreground">{formatDate(item.created_at)}</p>
              <p className="text-xs text-muted-foreground">
                {item.credit_cost.toLocaleString("id-ID")} kredit · {item.variants} variasi
              </p>
              {item.status === "failed" && item.error_code && (
                <p className="text-xs text-red-300">{item.error_code}</p>
              )}
              <div className="mt-auto pt-2 flex gap-2">
                {item.status === "succeeded" && images.length > 0 && (
                  <a
                    href={`/api/cosplay-image/${item.id}/0`}
                    download
                    className="flex-1 inline-flex items-center justify-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-border hover:bg-accent transition-colors"
                  >
                    <Download className="size-4" /> Unduh
                  </a>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-red-300 border-red-400/40 hover:bg-red-500/10"
                  disabled={deletingId === item.id}
                  onClick={() => handleDelete(item.id)}
                >
                  {deletingId === item.id ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />}
                </Button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const CosplayLabClient = ({
  styles,
  initialCredits,
}: {
  styles: CosplayStyle[];
  initialCredits: number;
}) => {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"guide" | "generate" | "history">("guide");
  const [selectedStyle, setSelectedStyle] = useState<CosplayStyle | null>(null);
  const [credits, setCredits] = useState(initialCredits);
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [freeTrialClaimed, setFreeTrialClaimed] = useState(false);
  const [freeTrialLoading, setFreeTrialLoading] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);

  // Check free trial status on mount
  useEffect(() => {
    getFreeTrialStatus().then((status) => {
      setFreeTrialClaimed(status.claimed);
    }).catch(console.error);
  }, []);

  const handleGenerated = () => {
    setHistoryRefreshKey((k) => k + 1);
    setActiveTab("history");
    router.refresh();
  };

  // Free trial claim handler
  const handleClaimFreeTrial = async () => {
    setFreeTrialLoading(true);
    try {
      const result = await claimFreeTrial();
      if (result.ok) {
        setCredits((prev) => prev + result.credits);
        setFreeTrialClaimed(true);
        alert(result.message);
      } else {
        alert(result.message);
      }
    } catch (error) {
      console.error("Free trial claim error:", error);
      alert("Gagal mengklaim free trial. Coba lagi.");
    } finally {
      setFreeTrialLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Sparkles className="size-7 text-primary" />
            Cosplay Lab
          </h1>
          <p className="text-muted-foreground mt-1">
            Transform foto biasa jadi cosplay dengan AI. Mudah, cepat, dan hasil menakjubkan!
          </p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "guide" | "generate" | "history")} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="guide" className="gap-2">
            <Info className="size-4" /> Panduan
          </TabsTrigger>
          <TabsTrigger value="generate" className="gap-2">
            <Wand2 className="size-4" /> Generate
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2">
            <Download className="size-4" /> Riwayat
          </TabsTrigger>
        </TabsList>

        <TabsContent value="guide" className="space-y-6">
          <GuideSection />
        </TabsContent>

        <TabsContent value="generate" className="space-y-6">
          <StylePicker
            styles={styles}
            selectedStyle={selectedStyle}
            onSelect={setSelectedStyle}
            credits={credits}
          />
          <GenerateForm
            isGenerating={isGenerating}
            selectedStyle={selectedStyle}
            credits={credits}
            freeTrialClaimed={freeTrialClaimed}
            freeTrialLoading={freeTrialLoading}
            onClaimFreeTrial={handleClaimFreeTrial}
            genError={genError}
            setIsGenerating={setIsGenerating}
            setGenError={setGenError}
            onGenerated={handleGenerated}
          />
        </TabsContent>

        <TabsContent value="history" className="space-y-6">
          <HistoryTab refreshKey={historyRefreshKey} onDeleted={() => setHistoryRefreshKey((k) => k + 1)} />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default CosplayLabClient;
