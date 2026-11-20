import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function EstimateNotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div className="rounded-xl border bg-card p-6">
        <h1 className="text-lg font-semibold">Estimate not found</h1>
        <p className="mt-1 text-muted-foreground">This estimate doesn&apos;t exist or was deleted.</p>
        <Button className="mt-4" asChild>
          <Link href="/estimates">Back to estimates</Link>
        </Button>
      </div>
    </div>
  );
}
