import "server-only";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BookingPackageOption } from "@/lib/booking-shared";
import { SLOT_RELEASING_STATUSES } from "@/lib/booking-shared";
import { formatRupiah } from "@/lib/format";
import { getKamekoDbId, getKamekoDetail, resolveKamekoDbProfile } from "@/lib/data";
import type { Package } from "@/lib/seed";

export type { BookingPackageOption } from "@/lib/booking-shared";

/** Baris tabel packages yang dipakai saat memuat opsi booking (lihat select di bawah). */
type PackageRow = {
  id: string;
  slug: string;
  name: string;
  price: number | null;
  features: string[] | null;
  description: string | null;
};

const PLATFORM_PACKAGE_FALLBACK: Array<Pick<Package, "id" | "slug" | "name" | "price" | "features"> & { desc: string }> = [
  {
    id: "pkg-basic",
    slug: "basic",
    name: "Basic",
    price: 350_000,
    desc: "Sesi singkat 1 karakter, file digital edited.",
    features: ["1 jam sesi", "10 foto edited", "1 lokasi", "File digital"],
  },
  {
    id: "pkg-standard",
    slug: "standard",
    name: "Standard",
    price: 350_000,
    desc: "Pilihan paling populer untuk sesi cosplay lengkap.",
    features: ["2 jam sesi", "25 foto edited", "1-2 lokasi", "File resolusi tinggi", "Revisi warna dasar"],
  },
  {
    id: "pkg-premium",
    slug: "premium",
    name: "Premium",
    price: 350_000,
    desc: "Sesi setengah hari untuk banyak look/karakter.",
    features: ["4 jam sesi", "50+ foto edited", "Multi-lokasi", "File resolusi tinggi", "Revisi detail", "Prioritas editing"],
  },
];

/**
 * Ambil opsi paket booking untuk kameko (menerima seed id, slug, atau UUID DB).
 * Canonical id UI tetap seed id/slug bila seed ditemukan.
 * Jika DB punya packages, pakai DB + sertakan UUID agar bisa insert booking.
 * Jika DB belum punya packages (belum seed), fallback ke paket dari seed/katalog.
 */
export async function getBookingPackagesForKameko(kamekoRef: string): Promise<{
  options: BookingPackageOption[];
  dbReady: boolean;
  kamekoDbId: string | null;
  /** Ref kanonik untuk tautan/URL (handle kameko dari DB) — jangan dipakai sebagai FK. */
  canonicalRef: string;
  /** UUID kameko untuk kolom FK bookings.kameko_id (null kalau kameko belum ada di DB). */
  kamekoUuid: string | null;
  kamekoName: string | null;
}> {
  const { db } = await resolveKamekoDbProfile(kamekoRef);
  const kamekoDbId = db?.id ?? null;
  const kamekoUuid = kamekoDbId;
  // canonicalRef selalu dari DB (handle kameko) — tidak ada seed id.
  const canonicalRef = (db?.handle as string) ?? kamekoRef;
  const kamekoName = (db?.full_name as string) ?? null;

  // Paket = katalog platform global (PRD REQ-031), tidak ada kameko_id.
  // Selalu coba tabel packages dulu; fallback ke katalog platform internal
  // saat tabel kosong (belum bisa insert booking karena FK packages).
  let dbPackagesOk = false;
  let options: BookingPackageOption[] = [];
  try {
    const supabase = await createClient();
    const { data: pkgs, error } = await supabase
      .from("packages")
      .select("id, slug, name, price, features, description")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (!error && pkgs && pkgs.length > 0) {
      options = pkgs.map((row: PackageRow) => {
        const price = row.price === null ? 0 : Number(row.price ?? 0);
        const rowDesc = row.description ?? "";
        return {
          key: String(row.slug || row.id),
          value: String(row.slug || row.id),
          name: row.name ?? "Paket",
          label: row.name ?? "Paket",
          price,
          priceNum: price,
          priceLabel: price > 0 ? formatRupiah(price) : "Harga custom",
          desc: rowDesc,
          description: rowDesc,
          features: Array.isArray(row.features) ? (row.features as string[]) : [],
          packageId: row.id as string,
        };
      }).filter((o) => o.price > 0);
      if (options.length > 0) dbPackagesOk = true;
    }
  } catch {
    // fall through to fallback below
  }

  if (!dbPackagesOk) {
    options = PLATFORM_PACKAGE_FALLBACK.map((p) => ({
      key: p.slug || p.id,
      value: p.slug || p.id,
      name: p.name,
      label: p.name,
      price: p.price,
      priceNum: p.price,
      priceLabel: p.price > 0 ? formatRupiah(p.price) : "Harga custom",
      desc: p.desc,
      description: p.desc,
      features: p.features,
      packageId: null,
    }));
  }

  const dbReady = dbPackagesOk && options.length > 0;
  return { options, dbReady, kamekoDbId, canonicalRef, kamekoUuid, kamekoName };
}

// re-export helper yang dipakai consumer lama
export { getKamekoDbId, getKamekoDetail };

export type BookingSlotOption = {
  /** UUID baris availability — dikirim sebagai availability_id saat booking. */
  id: string;
  slotDate: string;
  /** HH:MM:SS */
  startTime: string;
  endTime: string;
  isBooked: boolean;
  note: string | null;
};

/**
 * Slot jadwal kameko untuk form booking: slot tersedia (is_booked=false) dan
 * slot terisi (ditandai, tidak bisa dipilih). Dibaca dengan sesi pengguna —
 * policy `jadwal_public_read` mengizinkan baca publik.
 * Hanya tanggal hari ini ke depan yang relevan untuk booking baru.
 */
export async function getBookingSlotsForKameko(
  kamekoUuid: string | null
): Promise<BookingSlotOption[]> {
  if (!kamekoUuid) return [];
  try {
    const supabase = await createClient();
    const todayIso = new Date().toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from("availability")
      .select("id, slot_date, start_time, end_time, is_booked, note")
      .eq("kameko_id", kamekoUuid)
      .gte("slot_date", todayIso)
      .order("slot_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(100);
    if (error || !data) return [];
    return data.map((row) => ({
      id: String(row.id),
      slotDate: String(row.slot_date),
      startTime: String(row.start_time),
      endTime: String(row.end_time),
      isBooked: Boolean(row.is_booked),
      note: row.note ? String(row.note) : null,
    }));
  } catch {
    return [];
  }
}

/**
 * Bebaskan slot availability milik booking yang jadi terminal (batal/refund).
 * Hanya membebaskan bila TIDAK ada booking aktif lain yang menempati slot itu
 * (bisa terjadi pada data lama sebelum constraint 0021). Idempotent, best-effort:
 * kegagalan tidak boleh menggagalkan perubahan status booking pemanggil.
 */
export async function releaseBookingSlot(
  bookingId: string,
  availabilityId: string | null | undefined
): Promise<void> {
  if (!availabilityId) return;
  try {
    const admin = createAdminClient();
    const { data: slot } = await admin
      .from("availability")
      .select("id, kameko_id, slot_date, start_time")
      .eq("id", availabilityId)
      .maybeSingle();
    if (!slot) return;
    const { data: stillActive } = await admin
      .from("bookings")
      .select("id")
      .eq("kameko_id", slot.kameko_id)
      .eq("slot_date", slot.slot_date)
      .eq("start_time", slot.start_time)
      .not("status", "in", `(${SLOT_RELEASING_STATUSES.join(",")})`)
      .neq("id", bookingId)
      .limit(1);
    if (stillActive && stillActive.length > 0) return;
    await admin.from("availability").update({ is_booked: false }).eq("id", availabilityId);
  } catch (e) {
    console.error("[booking] gagal membebaskan slot:", e);
  }
}
