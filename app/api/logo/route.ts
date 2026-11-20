import { unstable_rethrow } from "next/navigation";
import { getBusinessContext } from "@/lib/business-session";
import { prisma } from "@/lib/prisma";

// Serves the active business's logo. The URL takes no id, so only the signed-in
// user's own businesses are reachable; the ?v= cache-busting parameter is ignored.
export async function GET() {
  try {
    const { user, active } = await getBusinessContext();
    if (!active) return new Response(null, { status: 404 });
    const profile = await prisma.businessProfile.findFirst({
      where: { id: active.id, userId: user.id },
      select: { logo: true, logoType: true },
    });
    if (!profile?.logo || !profile.logoType) return new Response(null, { status: 404 });

    return new Response(new Uint8Array(profile.logo), {
      headers: {
        "Content-Type": profile.logoType,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (error) {
    // Lets the redirect to /login (no session) through.
    unstable_rethrow(error);
    console.error("Failed to load logo", error);
    return new Response(null, { status: 500 });
  }
}
