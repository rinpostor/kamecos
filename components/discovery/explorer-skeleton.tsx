import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/*
  Konsep: fallback <Suspense> untuk halaman jelajah (/kameko & /cosplayer).
  Bentuknya sengaja mirip filter bar + grid kartu explorer, supaya tinggi
  area tidak "melompat" saat data asli masuk (layout shift kecil).
*/
export function ExplorerSkeleton({ label }: { label: string }) {
  return (
    <div className="space-y-6" role="status" aria-label={label}>
      <span className="sr-only">{label}</span>

      {/* Filter bar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 sm:flex-row sm:flex-wrap sm:items-center">
        <Skeleton className="h-9 flex-1 sm:min-w-[220px]" />
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-[160px]" />
          <Skeleton className="h-9 w-[170px]" />
          <Skeleton className="h-9 w-[170px]" />
        </div>
      </div>

      <Skeleton className="h-4 w-44" />

      {/* Grid kartu */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="flex gap-4 p-5">
              <Skeleton className="size-14 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 w-32 max-w-full" />
                <Skeleton className="h-3 w-24 max-w-full" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-4/5" />
                <div className="flex gap-1.5 pt-1">
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}