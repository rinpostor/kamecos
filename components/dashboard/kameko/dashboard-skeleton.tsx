import { Skeleton } from "@/components/ui/skeleton";

export function DashboardSkeleton() {
  return (
    <div
      className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10"
      role="status"
      aria-label="Memuat dashboard kameko"
    >
      <span className="sr-only">Memuat dashboard kameko...</span>
      <div className="flex items-center gap-4">
        <Skeleton className="size-14 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-52 max-w-[60vw]" />
          <Skeleton className="h-4 w-72 max-w-[70vw]" />
        </div>
      </div>
      <Skeleton className="mt-8 h-24 w-full rounded-lg sm:h-12" />
      <div className="mt-6 space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    </div>
  );
}
