import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireUser, type CurrentUser } from "@/lib/auth-session";

// The active business is a per-browser preference, never an authorization: the
// cookie only picks among the session user's own businesses, re-read from the
// database on every request.
export const ACTIVE_BUSINESS_COOKIE = "invoza-business";

export type BusinessSummary = { id: string; name: string };

// Every business-owned query filters by both ids.
export type BusinessScope = { userId: string; businessId: string };

// The cookie's business when it is one of these, otherwise the oldest; null when
// the user has none. `businesses` must be ordered oldest first.
export function pickActiveBusiness<B extends { id: string }>(businesses: B[], cookieValue: string | undefined): B | null {
  return businesses.find((business) => business.id === cookieValue) ?? businesses[0] ?? null;
}

export const getBusinessContext = cache(
  async (): Promise<{ user: CurrentUser; businesses: BusinessSummary[]; active: BusinessSummary | null }> => {
    const user = await requireUser();
    const [businesses, store] = await Promise.all([
      prisma.businessProfile.findMany({
        where: { userId: user.id },
        select: { id: true, name: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      cookies(),
    ]);
    return { user, businesses, active: pickActiveBusiness(businesses, store.get(ACTIVE_BUSINESS_COOKIE)?.value) };
  },
);

// The scope for every business-owned read and write. Without a business, the
// user is sent to Settings to create one.
export async function requireBusiness(): Promise<BusinessScope> {
  const { user, active } = await getBusinessContext();
  if (!active) redirect("/settings");
  return { userId: user.id, businessId: active.id };
}

// Server Actions only: callers must have checked that the business is the user's.
export async function setActiveBusinessCookie(businessId: string): Promise<void> {
  (await cookies()).set(ACTIVE_BUSINESS_COOKIE, businessId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
