import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="flex h-14 items-center gap-2 border-b bg-card px-4 md:hidden">
          <SidebarTrigger />
          <span className="font-semibold">Invoza</span>
        </header>
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
