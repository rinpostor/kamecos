import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/*
  Konsep: fallback <Suspense> untuk profil publik (/profil/kameko/[id] &
  /profil/cosplayer/[id]). Mengikuti grid asli: konten utama + sidebar 320px.
*/
export function ProfileSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label}>
      <span className="sr-only">{label}</span>

      <Skeleton className="mb-6 h-8 w-48" />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-8">
          <Card>
            <CardContent className="p-6 sm:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <Skeleton className="size-24 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-3">
                  <Skeleton className="h-7 w-52 max-w-full" />
                  <Skeleton className="h-4 w-40 max-w-full" />
                  <Skeleton className="h-4 w-64 max-w-full" />
                  <div className="flex flex-wrap gap-2">
                    <Skeleton className="h-5 w-20 rounded-full" />
                    <Skeleton className="h-5 w-24 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Skeleton className="h-56 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>

        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}