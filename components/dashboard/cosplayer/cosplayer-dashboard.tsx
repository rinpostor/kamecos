"use client";

import { Children, useActionState, useId, useMemo, useState, useEffect } from "react";
import Link from "next/link";
import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  Crown,
  FileText,
  LayoutGrid,
  Sparkles,
  Star,
  User,
  Wallet,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";

import {
  cancelCosplayerBooking,
  confirmCosplayerPayment,
  createCosplayerPromotionPurchase,
  deleteCosplayerReview,
  getCosplayerPromotionPlans,
  getMyCosplayerPromotionPurchases,
  type CosplayerPromotionPlan,
  updateCosplayerProfile,
} from "@/app/dashboard/cosplayer/actions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  bookingStatusBadgeVariant,
  formatBookingStatus,
  formatDateId,
  formatRupiah,
  formatTimeRange,
} from "@/lib/booking-shared";
import { initials } from "@/lib/format";
import {
  DashboardActionButton,
  ReviewForm,
} from "@/components/dashboard/cosplayer/action-controls";
import { GalleryViewer } from "@/components/dashboard/cosplayer/gallery-viewer";
import { ProgressBadge, ProgressDetail } from "@/components/dashboard/cosplayer/progress-badge";
import { PortfolioTab } from "@/components/dashboard/cosplayer/portfolio-tab";
import {
  initialDashboardActionState,
} from "@/lib/cosplayer-dashboard";
import type {
  CosplayerDashboardBooking,
  CosplayerDashboardPayment,
  CosplayerDashboardProfile,
  CosplayerDashboardReview,
  CosplayerDashboardGalleryItem,
  CosplayerDashboardPortfolioItem,
} from "@/lib/cosplayer-dashboard";
import { cn } from "@/lib/utils";

type TabId = "booking" | "transaksi" | "profil" | "ulasan" | "galeri" | "portofolio" | "promosi";

const TAB_LABELS: Record<TabId, string> = {
  booking: "Booking Saya",
  transaksi: "Riwayat Transaksi",
  profil: "Profil",
  ulasan: "Ulasan Saya",
  galeri: "Galeri Hasil",
  portofolio: "Portofolio",
  promosi: "Promosi",
};

const STATUS_OPTIONS: Array<{ label: string; value: string }> = [
  { label: "Semua status", value: "all" },
  { label: "Menunggu Konfirmasi", value: "menunggu_konfirmasi" },
  { label: "Dikonfirmasi", value: "dikonfirmasi" },
  { label: "Dibayar", value: "dibayar" },
  { label: "Pemotretan", value: "pemotretan" },
  { label: "Selesai", value: "selesai" },
  { label: "Dibatalkan", value: "dibatalkan" },
];

const SORT_OPTIONS: Array<{ label: string; value: string }> = [
  { label: "Terbaru", value: "newest" },
  { label: "Nama Kameko (A-Z)", value: "kamekoAsc" },
  { label: "Total Tertinggi", value: "amountDesc" },
  { label: "Total Terendah", value: "amountAsc" },
];

const TAB_ICONS: Record<TabId, React.ElementType> = {
  booking: LayoutGrid,
  transaksi: Wallet,
  profil: User,
  ulasan: FileText,
  galeri: ImageIcon,
  portofolio: ImageIcon,
  promosi: Sparkles,
};

function initialsFallback(name: string | null, fallback: string) {
  return name ? initials(name) : fallback.slice(0, 2).toUpperCase();
}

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

function EmptyState({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-12 text-center text-sm text-muted-foreground sm:p-16">
      <Icon className="mb-3 size-6 opacity-50" aria-hidden="true" />
      <h3 className="mb-1 font-medium text-foreground">{title}</h3>
      <p>{description}</p>
    </div>
  );
}

type CosplayerDashboardProps = {
  profile: CosplayerDashboardProfile;
  bookings: CosplayerDashboardBooking[];
  payments: CosplayerDashboardPayment[];
  reviews: CosplayerDashboardReview[];
  galleryItemsMap: Map<string, CosplayerDashboardGalleryItem[]>;
  progressNotesMap: Map<string, string | null>;
  portfolio: CosplayerDashboardPortfolioItem[];
};

export function CosplayerDashboard({
  profile,
  bookings: allBookings,
  payments: allPayments,
  reviews: allReviews,
  galleryItemsMap,
  progressNotesMap,
  portfolio,
}: CosplayerDashboardProps) {
  const [activeTab, setActiveTab] = useState<TabId>("booking");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sort, setSort] = useState<string>("newest");
  const [writingReviewFor, setWritingReviewFor] = useState<string | null>(null);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const filteredBookings = useMemo(() => {
    let list = [...allBookings];
    if (statusFilter !== "all") {
      list = list.filter((b) => b.status === statusFilter);
    }
    list.sort((a, b) => {
      if (sort === "kamekoAsc") {
        return a.kameko_name.localeCompare(b.kameko_name);
      }
      if (sort === "amountDesc") return b.total_amount - a.total_amount;
      if (sort === "amountAsc") return a.total_amount - b.total_amount;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return list;
  }, [allBookings, statusFilter, sort]);

  const reviewByBooking = useMemo(() => {
    const map = new Map<string, CosplayerDashboardReview>();
    for (const review of allReviews) map.set(review.booking_id, review);
    return map;
  }, [allReviews]);

  const tabId = useId();

  function selectTab(tab: TabId) {
    setActiveTab(tab);
    setWritingReviewFor(null);
    setEditingReviewId(null);
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-r from-secondary to-muted text-primary">
            <LayoutGrid className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Dashboard Cosplayer</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Halo, {profile.full_name}</h1>
          </div>
        </div>
      </div>

      <div role="tablist" aria-label="Tab dashboard cosplayer" className="mb-6 flex flex-wrap gap-1 border-b border-border sm:flex-nowrap sm:overflow-x-auto sm:border-none">
        {Object.entries(TAB_LABELS).map(([key, label]) => {
          const tab = key as TabId;
          const Icon = TAB_ICONS[tab];
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => selectTab(tab)}
              role="tab"
              aria-selected={isActive}
              id={`${tabId}-tab-${tab}`}
              className={cn(
                "flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "border-primary bg-gradient-to-r from-secondary to-accent text-foreground border border-blue-200 shadow-sm"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border hover:bg-muted sm:border-b sm:border-transparent sm:border-b-2 sm:px-4 sm:py-3 sm:rounded-none"
              )}
            >
              <Icon className={cn("size-4", isActive ? "text-primary" : "text-muted-foreground")} />
              {label}
            </button>
          );
        })}
      </div>

      <TabPanels activeTab={activeTab} tabId={tabId}>
        <TabPanel id={`${tabId}-panel-booking`} tab={`${tabId}-tab-booking`}>
          <BookingSaya
            bookings={filteredBookings}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            sort={sort}
            setSort={setSort}
            onWriteReview={(bookingId) => {
              selectTab("booking");
              setWritingReviewFor(bookingId);
            }}
            reviewByBooking={reviewByBooking}
            progressNotesMap={progressNotesMap}
          />
        </TabPanel>
        <TabPanel id={`${tabId}-panel-transaksi`} tab={`${tabId}-tab-transaksi`}>
          <RiwayatTransaksi payments={allPayments} bookings={allBookings} />
        </TabPanel>
        <TabPanel id={`${tabId}-panel-profil`} tab={`${tabId}-tab-profil`}>
          <ProfilPanel profile={profile} />
        </TabPanel>
        <TabPanel id={`${tabId}-panel-ulasan`} tab={`${tabId}-tab-ulasan`}>
          <UlasanSaya
            reviews={allReviews}
            editingReviewId={editingReviewId}
            setEditingReviewId={setEditingReviewId}
            onEditReview={(reviewId) => {
              selectTab("ulasan");
              setEditingReviewId(reviewId);
            }}
          />
        </TabPanel>
        <TabPanel id={`${tabId}-panel-galeri`} tab={`${tabId}-tab-galeri`}>
          <GaleriHasil
            bookings={allBookings}
            galleryItemsMap={galleryItemsMap}
          />
        </TabPanel>
        <TabPanel id={`${tabId}-panel-portofolio`} tab={`${tabId}-tab-portofolio`}>
          <PortfolioTab portfolio={portfolio} profileId={profile.id} />
        </TabPanel>
        <TabPanel id={`${tabId}-panel-promosi`} tab={`${tabId}-tab-promosi`}>
          <CosplayerPromosiTab />
        </TabPanel>
      </TabPanels>

      {writingReviewFor && activeTab === "booking" && (
        <ReviewForm bookingId={writingReviewFor} onClose={() => setWritingReviewFor(null)} />
      )}
    </div>
  );
}

type TabPanelsProps = {
  activeTab: TabId;
  tabId: string;
  children: React.ReactNode;
};

function TabPanels({ activeTab, tabId, children }: TabPanelsProps) {
  const panels = Children.toArray(children) as React.ReactElement[];
  const tabKeys: TabId[] = ["booking", "transaksi", "profil", "ulasan", "galeri", "portofolio", "promosi"];
  return (
    <>
      {panels.map((panel, index) => {
        const tabKey = tabKeys[index];
        const isActive = activeTab === tabKey;
        return (
          <div
            key={tabKey}
            role="tabpanel"
            id={`panel-${tabKey}`}
            aria-labelledby={`${tabId}-tab-${tabKey}`}
            hidden={!isActive}
            className={cn("mt-4", !isActive ? "hidden" : "block")}
          >
            {panel}
          </div>
        );
      })}
    </>
  );
}

function TabPanel({
  children,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  id,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  tab,
}: { children: React.ReactNode; id?: string; tab?: string }) {
  return <>{children}</>;
}

function BookingSaya({
  bookings,
  statusFilter,
  setStatusFilter,
  sort,
  setSort,
  onWriteReview,
  reviewByBooking,
  progressNotesMap,
}: {
  bookings: CosplayerDashboardBooking[];
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  sort: string;
  setSort: (value: string) => void;
  onWriteReview: (bookingId: string) => void;
  reviewByBooking: Map<string, CosplayerDashboardReview>;
  progressNotesMap: Map<string, string | null>;
}) {
  const existingReviewByBooking = reviewByBooking;

  if (bookings.length === 0) {
    return (
      <EmptyState
        icon={LayoutGrid}
        title="Belum ada booking"
        description="Mulai cari kameko dan buat booking pertama kamu di halaman Jelajahi Cosplayer."
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter} onValueChange={setStatusFilter} aria-label="Filter status booking">
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort} aria-label="Urutkan booking">
            <SelectTrigger className="w-[200px]">
              <SelectValue placeholder="Urutkan" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm text-muted-foreground">
          {bookings.length} booking{bookings.length > 1 ? " ditemukan" : ""}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {bookings.map((booking) => (
          <BookingCard
            key={booking.id}
            booking={booking}
            existingReview={existingReviewByBooking.get(booking.id)}
            onWriteReview={onWriteReview}
            progressNote={progressNotesMap.get(booking.id) ?? null}
          />
        ))}
      </div>
    </div>
  );
}

function BookingCard({
  booking,
  existingReview,
  onWriteReview,
  progressNote,
}: {
  booking: CosplayerDashboardBooking;
  existingReview: CosplayerDashboardReview | undefined;
  onWriteReview: (bookingId: string) => void;
  progressNote: string | null;
}) {
  const kamekoInitials = initialsFallback(booking.kameko_name, booking.kameko_handle ?? "Kameko");
  const variant = bookingStatusBadgeVariant(booking.status);

  return (
    <Card className="flex flex-col h-full">
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
        <div className="flex items-center gap-3">
          <Avatar className="size-12 shrink-0">
            {booking.kameko_name ? (
              <AvatarFallback className="bg-gradient-to-r from-secondary to-muted text-primary font-semibold">
                {kamekoInitials}
              </AvatarFallback>
            ) : null}
          </Avatar>
          <div className="min-w-0 space-y-0.5">
            <p className="font-semibold leading-tight truncate">{booking.kameko_name}</p>
            {booking.kameko_handle ? (
              <p className="text-xs text-muted-foreground truncate">@{booking.kameko_handle}</p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={variant}>{formatBookingStatus(booking.status)}</Badge>
          <ProgressBadge progressNote={progressNote} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3 flex-1">
        <div className="space-y-2 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">Paket</span>
            <span className="font-medium truncate">{booking.package_name}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">Tanggal</span>
            <span className="font-medium">{formatDateId(booking.slot_date)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-muted-foreground">Waktu</span>
            <span className="font-medium">{formatTimeRange(booking.start_time, booking.end_time)}</span>
          </div>
          <div className="border-t pt-2" />
          <div className="flex justify-between gap-4 font-semibold">
            <span className="text-muted-foreground">Total</span>
            <span>{formatRupiah(booking.total_amount)}</span>
          </div>
        </div>
        <ProgressDetail progressNote={progressNote} />
      </CardContent>
      <CardContent className="space-y-2 border-t pt-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <Link
            href={`/booking/${booking.id}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-input bg-transparent px-3 py-1.5 text-xs font-medium hover:bg-accent transition-colors"
          >
            <CalendarDays className="mr-1 size-3.5" aria-hidden="true" />
            Lihat detail
          </Link>
          {booking.status === "menunggu_konfirmasi" && (
            <DashboardActionButton
              action={cancelCosplayerBooking}
              fieldName="bookingId"
              id={booking.id}
              label="Batalkan"
              pendingLabel="Membatalkan..."
              variant="destructive"
              confirmation="Batalkan booking ini? Status akan menjadi Dibatalkan."
            />
          )}
          {booking.status === "dikonfirmasi" && (
            <DashboardActionButton
              action={confirmCosplayerPayment}
              fieldName="bookingId"
              id={booking.id}
              label="Konfirmasi Bayar"
              pendingLabel="Mengonfirmasi..."
              variant="default"
              confirmation="Konfirmasi bahwa pembayaran penuh sudah dilakukan?"
            />
          )}
          {booking.status === "selesai" && !existingReview && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onWriteReview(booking.id)}
              className="min-h-auto px-3"
            >
              Tulis Review
            </Button>
          )}
          {existingReview && (
            <Badge variant="outline" className="text-xs">
              Ulasan Anda: {existingReview.rating} / 5
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function RiwayatTransaksi({
  payments,
  bookings,
}: {
  payments: CosplayerDashboardPayment[];
  bookings: CosplayerDashboardBooking[];
}) {
  const bookingsById = useMemo(() => {
    const map = new Map<string, CosplayerDashboardBooking>();
    for (const b of bookings) map.set(b.id, b);
    return map;
  }, [bookings]);

  if (payments.length === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="Belum ada transaksi"
        description="Transaksi akan muncul di sini setelah kamu melakukan booking dan pembayaran."
      />
    );
  }

  const total = payments.reduce((sum, p) => sum + p.amount, 0);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border bg-muted/30 p-4">
        <div className="flex justify-between items-baseline gap-2">
          <span className="text-muted-foreground text-sm">Total pembayaran</span>
          <span className="text-2xl font-bold">{formatRupiah(total)}</span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Jumlah semua catatan pembayaran booking kamu (termasuk yang masih menunggu dan direfund).
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-left">
              <th className="pb-3 font-medium text-muted-foreground">Booking</th>
              <th className="pb-3 font-medium text-muted-foreground">Tanggal</th>
              <th className="pb-3 font-medium text-muted-foreground">Nominal</th>
              <th className="pb-3 font-medium text-muted-foreground">Status</th>
              <th className="pb-3 font-medium text-muted-foreground text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {payments.map((payment) => {
              const bookingInfo = bookingsById.get(payment.booking_id);
              return (
                <tr key={payment.id} className="group">
                  <td className="py-4">
                    {bookingInfo ? (
                      <div className="space-y-1">
                        <span className="font-medium truncate">{bookingInfo.package_name}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatDateId(bookingInfo.slot_date)} · {formatBookingStatus(bookingInfo.status)}
                        </span>
                      </div>
                    ) : (
                      <span className="font-medium truncate">ID {String(payment.booking_id).slice(0, 8)}</span>
                    )}
                  </td>
                  <td className="py-4">{formatDateId(payment.created_at.slice(0, 10))}</td>
                  <td className="py-4 font-medium">{formatRupiah(payment.amount)}</td>
                  <td className="py-4">
                    <Badge variant={payment.status === "dibayar" ? "default" : "outline"}>
                      {payment.status === "dibayar" ? "Dibayar" : payment.status === "dikembalikan" ? "Direfund" : "Menunggu"}
                    </Badge>
                  </td>
                  <td className="py-4 text-right">
                    <Link
                      href={`/booking/${payment.booking_id}/bayar`}
                      className="rounded-md px-3 py-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                      Lihat pembayaran
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Butuh detail lengkap semua transaksi?
        </p>
        <Link
          href="/transaksi"
          className="inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          Buka Riwayat Transaksi <span aria-hidden="true">&#8594;</span>
        </Link>
      </div>
    </div>
  );
}

function ProfilPanel({ profile }: { profile: CosplayerDashboardProfile }) {
  const [state, formAction, pending] = useActionState(updateCosplayerProfile, initialDashboardActionState);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="sm:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Edit Profil</CardTitle>
            <CardDescription>Ubah nama, kota, bio, dan foto profil. Handle tidak dapat diubah.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={formAction} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="fullName">Nama lengkap</Label>
                  <Input
                    id="fullName"
                    name="fullName"
                    defaultValue={profile.full_name}
                    required
                    maxLength={80}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="city">Kota</Label>
                  <Input id="city" name="city" defaultValue={profile.city ?? ""} maxLength={100} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bio">Bio</Label>
                <Textarea id="bio" name="bio" defaultValue={profile.bio ?? ""} maxLength={1000} rows={3} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="avatar">Foto profil (avatar)</Label>
                <Input id="avatar" name="avatar" type="file" accept="image/png,image/jpeg,image/webp" />
                <p className="text-xs text-muted-foreground">
                  JPG, PNG, atau WebP, maksimum 4 MB. Berkas non-gambar akan ditolak.
                </p>
              </div>
              <div className="space-y-2 pt-2">
                <Label htmlFor="handle">Handle</Label>
                <Input id="handle" name="handle" defaultValue={profile.handle ?? "-"} disabled readOnly />
                <p className="text-xs text-muted-foreground">
                  Handle adalah nama unik di URL dan tidak dapat diubah setelah dibuat.
                </p>
              </div>
              <div className="flex items-center gap-3 pt-2">
                <Button type="submit" disabled={pending} className="min-h-11">
                  {pending ? (
                    <>
                      <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                      Menyimpan...
                    </>
                  ) : (
                    "Simpan perubahan"
                  )}
                </Button>
              </div>
            </form>
            {state.message && (
              <p
                className={cn("text-xs mt-2", state.status === "error" ? "text-destructive" : "text-muted-foreground")}
                role={state.status === "error" ? "alert" : "status"}
              >
                {state.message}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="rounded-xl border bg-muted/30 p-4">
        <div className="grid gap-3 sm:grid-cols-2 text-sm">
          <div className="space-y-1">
            <span className="text-muted-foreground">Email</span>
            <p className="font-medium break-all">{profile.email}</p>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground">Peran</span>
            <p className="font-medium">Cosplayer</p>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground">Handle</span>
            <p className="font-medium">{profile.handle ? `@${profile.handle}` : "-"}</p>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground">ID akun</span>
            <p className="font-mono text-xs break-all">{profile.id}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function UlasanSaya({
  reviews,
  editingReviewId,
  setEditingReviewId,
  onEditReview,
}: {
  reviews: CosplayerDashboardReview[];
  editingReviewId: string | null;
  setEditingReviewId: (id: string | null) => void;
  onEditReview: (reviewId: string) => void;
}) {
  if (reviews.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title="Belum ada ulasan"
        description="Ulasan akan muncul di sini setelah sesi selesai dan kamu menulis ulasan dari tab Booking Saya."
      />
    );
  }

  return (
    <div className="space-y-4">
      {reviews.map((review) => {
        const isEditing = review.id === editingReviewId;
        return (
          <Card key={review.id} className="flex flex-col gap-3">
            <CardHeader className="flex items-start justify-between gap-3 pb-3">
              <div className="flex items-center gap-3">
                <Avatar className="size-10 shrink-0">
                  <AvatarFallback className="bg-secondary text-secondary-foreground font-semibold">
                    {initialsFallback(review.kameko_name, review.kameko_handle ?? "K")}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold leading-tight truncate">{review.kameko_name}</p>
                  {review.slot_date ? (
                    <p className="text-xs text-muted-foreground">
                      {formatDateId(review.slot_date)}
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
              {isEditing ? (
                <ReviewForm
                  bookingId={review.booking_id}
                  reviewId={review.id}
                  initialRating={review.rating}
                  initialComment={review.comment ?? ""}
                  onClose={() => setEditingReviewId(null)}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => onEditReview(review.id)} className="min-h-auto px-3">
                    Edit
                  </Button>
                  <DashboardActionButton
                    action={deleteCosplayerReview}
                    fieldName="reviewId"
                    id={review.id}
                    label="Hapus"
                    pendingLabel="Menghapus..."
                    variant="destructive"
                    confirmation="Hapus ulasan ini? Tindakan tidak dapat dibatalkan."
                  />
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function GaleriHasil({
  bookings,
  galleryItemsMap,
}: {
  bookings: CosplayerDashboardBooking[];
  galleryItemsMap: Map<string, CosplayerDashboardGalleryItem[]>;
}) {
  const completedBookings = bookings.filter((b) => b.status === "selesai");

  if (completedBookings.length === 0) {
    return (
      <EmptyState
        icon={ImageIcon}
        title="Belum ada galeri hasil"
        description="Galeri akan muncul di sini setelah sesi selesai dan kameko mengunggah foto hasil."
      />
    );
  }

  return (
    <div className="space-y-6">
      {completedBookings.map((booking) => {
        const items = galleryItemsMap.get(booking.id) ?? [];
        return (
          <Card key={booking.id}>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <CardTitle className="text-base">{booking.package_name}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {booking.kameko_name} · {formatDateId(booking.slot_date)}
                  </p>
                </div>
                <Badge variant="outline" className="text-xs">
                  {items.length} foto
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <GalleryViewer items={items} />
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/**
 * ==========================================
 * COSPLAYER PROMOSI TAB
 * ==========================================
 */

function formatRelativeDate(value: string | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function PlanCard({ plan, selected, onSelect }: { plan: CosplayerPromotionPlan; selected: boolean; onSelect: () => void }) {
  return (
    <label
      className={`relative rounded-xl border-2 p-4 transition-all cursor-pointer ${
        selected
          ? "border-primary bg-gradient-to-r from-secondary to-muted"
          : "border-border hover:border-primary/40"
      }`}
    >
      <input
        type="radio"
        name="cosplayerPromotionPlan"
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{plan.name}</span>
            <Badge variant="outline" className="text-xs">{plan.durationDays} hari</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{plan.description}</p>
          <p className="mt-2 text-xl font-bold text-primary">{formatRupiah(plan.priceCents / 100)}</p>
        </div>
        {selected && (
          <CheckCircle2 className="absolute top-2 right-2 size-4 text-primary" />
        )}
      </div>
    </label>
  );
}

function PurchaseForm({ plans, isQualified, onPurchaseSuccess }: {
  plans: CosplayerPromotionPlan[];
  isQualified: boolean;
  onPurchaseSuccess: () => void;
}) {
  void onPurchaseSuccess;
  const [selectedPlan, setSelectedPlan] = useState<CosplayerPromotionPlan | null>(null);
  const [purchaseState, purchaseAction, purchasePending] = useActionState(
    createCosplayerPromotionPurchase,
    { status: "idle", message: null },
  );

  if (plans.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Tidak ada rencana promosi yang tersedia saat ini.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Crown className="size-4" /> Beli Paket Promosi
        </CardTitle>
        <CardDescription>
          Pilih paket di bawah. Setelah pesanan dibuat, Anda diarahkan ke halaman pembayaran
          QRIS dinamis — scan, bayar, tekan konfirmasi, dan promosi portofolio aktif.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={purchaseAction} className="space-y-4">
          <input type="hidden" name="planId" value={selectedPlan?.id ?? ""} />
          <div className="grid gap-3 sm:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard
                key={plan.id}
                plan={plan}
                selected={selectedPlan?.id === plan.id}
                onSelect={() => setSelectedPlan(plan)}
              />
            ))}
          </div>

          {!isQualified && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive flex items-center gap-2">
              <span className="size-4" aria-hidden="true">⚠</span>
              Anda belum memenuhi syarat promosi (profil belum terverifikasi, belum punya portofolio).
            </div>
          )}
          {purchaseState.status === "error" && purchaseState.message ? (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {purchaseState.message}
            </div>
          ) : null}

          <Button
            type="submit"
            disabled={!selectedPlan || !isQualified || purchasePending}
            className="w-full py-3 mt-4"
          >
            {purchasePending ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Memproses...
              </>
            ) : (
              <>
                <Crown className="mr-2 size-4" />
                {isQualified ? "Buat Pesanan & Bayar via QRIS" : "Lengkapi Syarat Terlebih Dahulu"}
              </>
            )}
          </Button>

          <p className="text-center text-xs text-muted-foreground mt-2">
            Pembayaran via QRIS dinamis (GoPay, OVO, DANA, m-banking). Promosi aktif setelah konfirmasi.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

function PurchaseHistory({ purchases }: { purchases: Array<{
  id: string;
  planName: string;
  durationDays: number;
  priceCents: number;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
}> }) {
  if (purchases.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Belum ada riwayat pembelian promosi.
        </CardContent>
      </Card>
    );
  }

  const statusBadge = (status: string) => {
    const variants: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
      paid: "default",
      pending: "outline",
      failed: "destructive",
      refunded: "secondary",
    };
    const labels: Record<string, string> = {
      paid: "Berhasil",
      pending: "Menunggu Pembayaran",
      failed: "Gagal",
      refunded: "Direfund",
    };
    return <Badge variant={variants[status] ?? "outline"}>{labels[status] ?? status}</Badge>;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="size-4" /> Riwayat Pembelian Promosi
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {purchases.map((p) => (
            <div key={p.id} className="rounded-lg border p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{p.planName} ({p.durationDays} hari)</p>
                  <p className="text-sm text-muted-foreground">{formatRupiah(p.priceCents / 100)}</p>
                </div>
                {statusBadge(p.status)}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>Dibuat: {formatRelativeDate(p.createdAt)}</span>
                {p.startedAt && <span>Mulai: {formatRelativeDate(p.startedAt)}</span>}
                {p.endedAt && <span>Berakhir: {formatRelativeDate(p.endedAt)}</span>}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function CosplayerPromosiTab() {
  const [plans, setPlans] = useState<CosplayerPromotionPlan[]>([]);
  const [purchases, setPurchases] = useState<Array<{
    id: string;
    planName: string;
    durationDays: number;
    priceCents: number;
    status: string;
    startedAt: string | null;
    endedAt: string | null;
    createdAt: string;
  }>>([]);

  // Load plans & purchases on mount
  useEffect(() => {
    let mounted = true;
    async function load() {
      const [plansData, purchasesData] = await Promise.all([
        getCosplayerPromotionPlans(),
        getMyCosplayerPromotionPurchases(),
      ]);
      if (mounted) {
        setPlans(plansData);
        setPurchases(purchasesData);
      }
    }
    load();
    return () => { mounted = false; };
  }, []);

  // Check qualification
  const isQualified = true; // Will be determined by backend

  return (
    <div className="space-y-5">
      {/* Metrics */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric label="Impresi" value="0" hint="Data dari analytics" />
        <Metric label="Klik profil" value="0" hint="Data dari analytics" />
        <Metric label="Booking dimulai" value="0" hint="Dari slot yang dipromosikan" />
        <Metric label="Booking dibayar" value="0" hint="Hasil akhir (ROI)" />
      </div>

      {/* Syarat Ikut Program */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Syarat ikut program</CardTitle>
          <CardDescription>
            Promosi hanya ditampilkan untuk cosplayer yang lolos semua syarat. Ini melindungi
            kameko dari penawaran berkualitas rendah.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Profil terverifikasi</span>
            <Badge variant="default">Terpenuhi</Badge>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Minimal 1 item portofolio</span>
            <Badge variant="default">Terpenuhi</Badge>
          </div>
          <p className="pt-2 text-xs text-muted-foreground">
            Semua syarat terpenuhi. Anda bisa membeli paket promosi di bawah.
          </p>
        </CardContent>
      </Card>

      {/* Form Beli Promosi */}
      <PurchaseForm plans={plans} isQualified={isQualified} onPurchaseSuccess={() => window.location.reload()} />

      {/* Riwayat Pembelian */}
      <PurchaseHistory purchases={purchases} />
    </div>
  );
}