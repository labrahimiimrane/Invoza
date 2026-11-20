import { Skeleton } from "@/components/ui/skeleton";

export default function EstimatesLoading() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8" aria-busy="true" aria-label="Loading estimates">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <Skeleton className="mb-2 h-8 w-32" />
          <Skeleton className="h-5 w-64" />
        </div>
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="grid gap-3 rounded-xl border bg-card p-4">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-2/3" />
      </div>
    </div>
  );
}
