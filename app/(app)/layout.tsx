import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      {/* Hidden when printing, gap element included, so the invoice uses the full page. */}
      <div className="contents print:hidden">
        <AppSidebar />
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
