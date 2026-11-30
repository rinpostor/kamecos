/**
 * Tipe bersama untuk fitur "Undang Kameko/Admin" di panel admin.
 *
 * Undangan memakai Supabase Auth `generateLink({ type: 'invite' })` yang
 * mengembalikan `hashed_token`. Token itu dikirim ke halaman penerimaan
 * undangan sebagai query param `token_hash`, lalu di-verifikasi di browser
 * dengan `verifyOtp({ token_hash, type: 'invite' })`.
 *
 * Kenapa bukan link `action_link` langsung?
 * `action_link` me-redirect dengan token di FRAGMENT HASH
 * (`#access_token=...`). Browser tidak pernah mengirim hash ke server, dan
 * route server-side yang me-redirect akan membuang hash tersebut, sehingga
 * penerima undangan mendarat di halaman error. Dengan `token_hash` di query
 * param, seluruh alur bisa diselesaikan di sisi browser.
 */

export type StaffRole = "kameko" | "admin";

export type InviteStaffState = {
  status: "idle" | "success" | "error";
  message: string | null;
  /** Link undangan siap salin, hanya diisi kalau status = success. */
  inviteUrl: string | null;
  /** Email yang diundang, untuk ditampilkan di ringkasan. */
  email: string | null;
};

export const initialInviteStaffState: InviteStaffState = {
  status: "idle",
  message: null,
  inviteUrl: null,
  email: null,
};

export const STAFF_ROLES: StaffRole[] = ["kameko", "admin"];

export function staffRoleLabel(role: StaffRole) {
  return role === "admin" ? "Admin" : "Kameko";
}

/**
 * Base URL aplikasi untuk link undangan.
 * Chain sama dengan yang dipakai lib/notifications.ts agar konsisten.
 */
export function getAppBaseUrl() {
  return (
    process.env.APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "http://localhost:3000"
  ).replace(/\/+$/, "");
}
