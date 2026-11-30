export function getSafeRedirectPath(
  next: string | null | undefined,
  fallback = "/dashboard"
) {
  if (!next) return fallback;
  // Hanya izinkan path internal absolut. Tolak URL eksternal/protocol-relative.
  if (!next.startsWith("/") || next.startsWith("//")) return fallback;
  // Tolak karakter backslash yang bisa dimanfaatkan pada beberapa redirect parser.
  if (next.includes("\\")) return fallback;
  return next;
}
