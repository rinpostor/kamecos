/**
 * Kepemilikan avatar.
 *
 * Avatar dianggap sah HANYA bila berkasnya berada di folder milik user:
 *   <userId>/<namafile>
 * Nilai lama di DB bisa menunjuk folder uid lain (akun dummy yang dihapus /
 * avatar yang dipakai ulang oleh seed), sehingga tanpa cek ini avatar warisan
 * ikut tampil di profil, katalog, dan menu.
 */

const AVATAR_MARKER = "/storage/v1/object/public/avatars/";

/** Object path avatar bila folder pertamanya = userId; selain itu null. */
export function ownedAvatarPath(
  url: string | null | undefined,
  userId: string | null | undefined,
): string | null {
  if (!url || !userId) return null;
  try {
    const pathname = new URL(url).pathname;
    const index = pathname.indexOf(AVATAR_MARKER);
    if (index < 0) return null;
    const path = decodeURIComponent(pathname.slice(index + AVATAR_MARKER.length));
    if (!path || path.includes("..") || path.includes("\\")) return null;
    const [folder, ...rest] = path.split("/");
    return folder === userId && rest.length === 1 ? path : null;
  } catch {
    return null;
  }
}

/** URL avatar bila dimiliki user; selain itu null (UI jatuh ke inisial). */
export function ownedAvatarUrl(
  url: string | null | undefined,
  userId: string | null | undefined,
): string | null {
  return ownedAvatarPath(url, userId) ? (url ?? null) : null;
}
