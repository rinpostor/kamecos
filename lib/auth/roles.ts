export type UserRole = "cosplayer" | "kameko" | "admin";

export function dashboardPathForRole(role: UserRole | string | null | undefined) {
  switch (role) {
    case "admin":
      return "/admin";
    case "kameko":
      return "/dashboard/kameko";
    case "cosplayer":
    default:
      return "/dashboard/cosplayer";
  }
}

export function roleLabel(role: UserRole | string | null | undefined) {
  switch (role) {
    case "admin":
      return "Admin";
    case "kameko":
      return "Fotografer (Kameko)";
    case "cosplayer":
    default:
      return "Cosplayer";
  }
}
