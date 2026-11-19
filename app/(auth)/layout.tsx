import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-session";

// Signed-in users never see the auth pages. This checks the real session rather
// than the cookie, so a stale cookie still reaches the login form.
async function SignedOutOnly({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/");
  return children;
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-muted/40 px-4 py-10">
      <div className="mb-6 flex items-center gap-2 text-lg font-semibold">
        <span className="grid size-8 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
          I
        </span>
        Invoza
      </div>
      <div className="w-full max-w-sm">
        <Suspense fallback={<div className="h-80 rounded-xl border bg-card" aria-busy="true" aria-label="Loading" />}>
          <SignedOutOnly>{children}</SignedOutOnly>
        </Suspense>
      </div>
    </main>
  );
}
