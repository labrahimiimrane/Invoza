"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { CheckIcon, ChevronsUpDownIcon, ChartColumnIcon, ClipboardListIcon, FileTextIcon, LayoutDashboardIcon, LogOutIcon, PackageIcon, PlusIcon, SettingsIcon, UsersIcon } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { switchBusiness } from "@/app/(app)/businesses/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type { BusinessSummary } from "@/lib/business-session";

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

// Lists the user's businesses and switches the active one. Switching lands on the
// dashboard (see switchBusiness). Names are user-typed, so they render as text.
function BusinessSwitcher({ businesses, active }: { businesses: BusinessSummary[]; active: BusinessSummary | null }) {
  const closeMobile = useCloseMobileSidebar();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          className="h-auto py-2"
          aria-label={active ? `Switch business, current: ${active.name}` : "Add a business"}
        >
          <span className="grid min-w-0 flex-1 text-left leading-tight">
            <span className="text-xs text-muted-foreground">Business</span>
            <span className="truncate font-medium">{active?.name ?? "No business yet"}</span>
          </span>
          <ChevronsUpDownIcon className="ml-auto" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
        {businesses.length > 0 && (
          <>
            <DropdownMenuLabel className="text-xs text-muted-foreground">Businesses</DropdownMenuLabel>
            {businesses.map((business) => {
              const current = business.id === active?.id;
              return (
                <form key={business.id} action={switchBusiness.bind(null, business.id)}>
                  <DropdownMenuItem asChild aria-current={current ? "true" : undefined}>
                    <button type="submit" className="w-full" onClick={closeMobile}>
                      <span className="truncate">{business.name}</span>
                      {current && <CheckIcon className="ml-auto" aria-hidden />}
                    </button>
                  </DropdownMenuItem>
                </form>
              );
            })}
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem asChild>
          <Link href="/businesses/new" onClick={closeMobile}>
            <PlusIcon aria-hidden />
            Add business
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppSidebar({
  user,
  businesses,
  active,
}: {
  user: CurrentUser;
  businesses: BusinessSummary[];
  active: BusinessSummary | null;
}) {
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
        <SidebarMenu>
          <SidebarMenuItem>
            <BusinessSwitcher businesses={businesses} active={active} />
          </SidebarMenuItem>
        </SidebarMenu>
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
