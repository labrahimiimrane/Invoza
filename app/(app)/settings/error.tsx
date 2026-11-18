"use client";

import { Button } from "@/components/ui/button";

export default function SettingsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8">
      <div role="alert" className="rounded-xl border bg-card p-6">
        <h1 className="text-lg font-semibold">Couldn&apos;t load settings</h1>
        <p className="mt-1 text-muted-foreground">Something went wrong while loading your business profile.</p>
        <Button className="mt-4" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
