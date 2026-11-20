"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ChartColumnIcon, ClipboardListIcon, FileTextIcon, LayoutDashboardIcon, LogOutIcon, PackageIcon, SettingsIcon, UsersIcon } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type { CurrentUser } from "@/lib/auth-session";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/invoices", label: "Invoices", icon: FileTextIcon },
  { href: "/clients", label: "Clients", icon: UsersIcon },
  { href: "/services", label: "Services", icon: PackageIcon },
  { href: "/estimates", label: "Estimates", icon: ClipboardListIcon },
  { href: "/reports", label: "Reports", icon: ChartColumnIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

// "/" would prefix-match every page, so the dashboard matches only exactly.
const isActive = (pathname: string | null, href: string) =>
  pathname !== null && (href === "/" ? pathname === "/" : pathname.startsWith(href));

// On mobile the sidebar is a sheet over the page, so close it once a link is
// chosen. The desktop sidebar keeps its expanded or collapsed state.
function useCloseMobileSidebar() {
  const { isMobile, setOpenMobile } = useSidebar();
  return () => {
    if (isMobile) setOpenMobile(false);
  };
}

function NavMenu({ pathname }: { pathname: string | null }) {
  const closeMobile = useCloseMobileSidebar();
  return (
    <SidebarMenu>
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
        <SidebarMenuItem key={href}>
          <SidebarMenuButton asChild isActive={isActive(pathname, href)}>
            <Link href={href} onClick={closeMobile}>
              <Icon />
              <span>{label}</span>
            </Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>
  );
}

function ActiveNavMenu() {
  return <NavMenu pathname={usePathname()} />;
}

export function AppSidebar({ user }: { user: CurrentUser }) {
  const closeMobile = useCloseMobileSidebar();
  return (
    <Sidebar>
      <SidebarHeader>
        <Link href="/" onClick={closeMobile} className="flex items-center gap-2 px-2 py-1.5 text-base font-semibold">
          <span className="grid size-7 place-items-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
            I
          </span>
          Invoza
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            {/* Dynamic routes (e.g. /clients/[id]) only know the path at request
                time, so the active state streams in; the fallback is the same
                nav without highlighting. */}
            <Suspense fallback={<NavMenu pathname={null} />}>
              <ActiveNavMenu />
            </Suspense>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="grid gap-0.5 px-2 py-1.5 text-sm">
          <span className="truncate font-medium">{user.name}</span>
          <span className="truncate text-muted-foreground">{user.email}</span>
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <form action={signOut}>
              <SidebarMenuButton type="submit">
                <LogOutIcon />
                <span>Sign out</span>
              </SidebarMenuButton>
            </form>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
