import type { Metadata } from "next";
import Link from "next/link";
import { InvalidResetLink, ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Choose a new password - Invoza" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token, error } = await searchParams;
  // Better Auth redirects here with ?error=INVALID_TOKEN for a bad or expired link.
  const validToken = typeof token === "string" && token.length > 0 && token.length <= 256 && !error ? token : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Choose a new password</CardTitle>
        <CardDescription>Use at least 8 characters.</CardDescription>
      </CardHeader>
      <CardContent>
        {validToken ? (
          <ResetPasswordForm token={validToken} />
        ) : (
          <InvalidResetLink message="This reset link is invalid or has expired." />
        )}
      </CardContent>
      <CardFooter className="justify-center text-sm">
        <Link href="/login" className="font-medium underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </CardFooter>
    </Card>
  );
}
