import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function ClientNotFound() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div className="rounded-xl border bg-card p-6">
        <h1 className="text-lg font-semibold">Client not found</h1>
        <p className="mt-1 text-muted-foreground">This client doesn&apos;t exist or was deleted.</p>
        <Button className="mt-4" asChild>
          <Link href="/clients">Back to clients</Link>
        </Button>
      </div>
    </div>
  );
}
