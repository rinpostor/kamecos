/**
 * P1/P2: Definisi rute publik vs privat.
 *
 * Publik  : dapat diakses tanpa login (beranda, jelajah, login, daftar, dll.)
 * Privat   : wajib login; pengguna yang belum login diarahkan ke /login.
 */
export const PUBLIC_PATHS = [
  "/",
  "/login",
  "/daftar",
  "/lupa-password",
  "/reset-password",
  "/cosplayer",
  "/kameko",
  "/profil",
  "/auth",
];

/** Awalan rute yang wajib autentikasi. */
export const PROTECTED_PREFIXES = ["/dashboard", "/admin", "/booking", "/akun", "/transaksi"];

/** Periksa apakah path termasuk rute publik. */
export function isPublicPath(pathname: string): boolean {
  if (!pathname.startsWith("/")) return true;
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

/** Periksa apakah path harus dilindungi (wajib login). */
export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + "/"));
}
