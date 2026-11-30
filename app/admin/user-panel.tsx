import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { InviteStaffForm } from "@/components/admin/invite-staff-form";
import { roleLabel } from "@/lib/auth/roles";

import { setUserBan, updateUserRole } from "./actions";
import type { AdminUser } from "./data";
import { formatDate, formatDateTime } from "./format";
import { EmptyState, PanelHeading } from "./shared";
import { SubmitButton } from "./submit-button";

export function UserPanel({ users, currentAdminId }: { users: AdminUser[]; currentAdminId: string }) {
  return (
    <section className="grid gap-6">
      <InviteStaffForm />

      <div>
        <PanelHeading
          title="Manajemen pengguna"
          description="Menampilkan hingga 1.000 profil terbaru. Ban memblokir akses Supabase Auth tanpa menghapus profil, booking, atau riwayat transaksi."
        />

        {users.length === 0 ? (
        <EmptyState
          title="Belum ada pengguna"
          description="Pengguna yang menyelesaikan pendaftaran akan muncul di sini."
        />
      ) : (
        <div className="space-y-3">
          {users.map((user) => {
            const isCurrentAdmin = user.id === currentAdminId;
            const roleSelectId = `role-${user.id}`;
            return (
              <Card key={user.id} className="gap-0 py-0 shadow-none">
                <CardContent className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,1fr)_auto] lg:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-semibold">{user.full_name}</h3>
                      <Badge variant="outline">{roleLabel(user.role)}</Badge>
                      {user.is_banned ? <Badge variant="destructive">Diblokir</Badge> : null}
                      {isCurrentAdmin ? <Badge variant="secondary">Akun Anda</Badge> : null}
                    </div>
                    <p className="mt-1 break-all text-sm text-muted-foreground">
                      @{user.handle} · {user.email ?? "Email Auth tidak tersedia"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Bergabung {formatDate(user.created_at)}
                      {user.is_banned && user.banned_until
                        ? ` · Ban sampai ${formatDateTime(user.banned_until)}`
                        : ""}
                    </p>
                  </div>

                  {isCurrentAdmin ? (
                    <p className="text-sm text-muted-foreground">
                      Peran dan status ban akun yang sedang digunakan tidak dapat diubah.
                    </p>
                  ) : (
                    <form action={updateUserRole} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
                      <input type="hidden" name="id" value={user.id} />
                      <label htmlFor={roleSelectId} className="sr-only">
                        Peran untuk {user.full_name}
                      </label>
                      <select
                        id={roleSelectId}
                        name="role"
                        defaultValue={user.role}
                        className="h-11 min-w-0 rounded-md border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <option value="cosplayer">Cosplayer</option>
                        <option value="kameko">Kameko</option>
                        <option value="admin">Admin</option>
                      </select>
                      <SubmitButton variant="outline" className="min-h-11" pendingLabel="Menyimpan...">
                        Ubah peran
                      </SubmitButton>
                    </form>
                  )}

                  {!isCurrentAdmin && user.email ? (
                    <form action={setUserBan} className="lg:justify-self-end">
                      <input type="hidden" name="id" value={user.id} />
                      <input type="hidden" name="banned" value={String(!user.is_banned)} />
                      <SubmitButton
                        variant={user.is_banned ? "outline" : "destructive"}
                        className="min-h-11 w-full sm:w-auto"
                        confirmMessage={
                          user.is_banned
                            ? `Pulihkan akses ${user.full_name}?`
                            : `Blokir akses ${user.full_name}? Profil dan transaksinya tidak dihapus.`
                        }
                        pendingLabel={user.is_banned ? "Memulihkan..." : "Memblokir..."}
                      >
                        {user.is_banned ? "Cabut ban" : "Ban pengguna"}
                      </SubmitButton>
                    </form>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
      </div>
    </section>
  );
}
