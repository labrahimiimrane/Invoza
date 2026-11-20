import { Suspense } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { getBusinessContext } from "@/lib/business-session";

// The session is read per request, so it must sit inside Suspense. Nothing in the
// app shell or the page renders until the session is verified.
async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  // Verifies the session (redirecting to /login) and resolves the active business.
  const { user, businesses, active } = await getBusinessContext();

  return (
    <SidebarProvider>
      {/* Hidden when printing, gap element included, so the invoice uses the full page. */}
      <div className="contents print:hidden">
        <AppSidebar user={user} businesses={businesses} active={active} />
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
