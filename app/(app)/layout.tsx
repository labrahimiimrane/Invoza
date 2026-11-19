import { Suspense } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { requireUser } from "@/lib/auth-session";

// The session is read per request, so it must sit inside Suspense. Nothing in the
// app shell or the page renders until the session is verified.
async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <SidebarProvider>
      {/* Hidden when printing, gap element included, so the invoice uses the full page. */}
      <div className="contents print:hidden">
        <AppSidebar user={user} />
      </div>
      <SidebarInset>
        <header className="flex h-14 items-center gap-2 border-b bg-card px-4 md:hidden print:hidden">
          <SidebarTrigger />
          <span className="font-semibold">Invoza</span>
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<div className="min-h-svh" aria-busy="true" aria-label="Loading" />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
