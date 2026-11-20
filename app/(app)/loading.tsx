import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8" aria-busy="true" aria-label="Loading dashboard">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <Skeleton className="mb-2 h-8 w-32" />
          <Skeleton className="h-5 w-64" />
        </div>
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="grid gap-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="grid gap-3 rounded-xl border bg-card p-6">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-8 w-28" />
              <Skeleton className="h-4 w-16" />
            </div>
          ))}
        </div>
        <div className="grid gap-3">
          <Skeleton className="h-6 w-40" />
          <div className="grid gap-3 rounded-xl border bg-card p-4">
            {[0, 1, 2, 3, 4, 5].map((key) => (
              <Skeleton key={key} className="h-5 w-full" />
            ))}
          </div>
        </div>
        <div className="grid gap-3">
          <Skeleton className="h-6 w-36" />
          <div className="grid gap-3 rounded-xl border bg-card p-4">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}
