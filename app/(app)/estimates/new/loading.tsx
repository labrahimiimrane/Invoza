import { Skeleton } from "@/components/ui/skeleton";

export default function NewEstimateLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-8" aria-busy="true" aria-label="Loading new estimate">
      <Skeleton className="mb-2 h-8 w-40" />
      <Skeleton className="mb-6 h-5 w-72" />
      <div className="grid gap-6">
        <div className="grid gap-4 rounded-xl border bg-card p-6">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-8 w-full max-w-md" />
          <Skeleton className="h-8 w-full max-w-md" />
          <Skeleton className="h-20 w-full" />
        </div>
        <div className="grid gap-4 rounded-xl border bg-card p-6">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      </div>
    </div>
  );
}
