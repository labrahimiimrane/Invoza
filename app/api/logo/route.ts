import { unstable_rethrow } from "next/navigation";
import { requireUser } from "@/lib/auth-session";
import { prisma } from "@/lib/prisma";

// Serves the signed-in user's own logo. The URL takes no id, so no other user's
// logo is reachable; the ?v= cache-busting parameter is ignored.
export async function GET() {
  try {
    const { id: userId } = await requireUser();
    const profile = await prisma.businessProfile.findUnique({
      where: { userId },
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
    // Lets requireUser's redirect to /login through.
    unstable_rethrow(error);
    console.error("Failed to load logo", error);
    return new Response(null, { status: 500 });
  }
}
