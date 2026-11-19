"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { resetPassword } from "@/app/(auth)/actions";
import { Field, FormAlert, useFocusOnFailure } from "@/components/auth/form-parts";
import { Button } from "@/components/ui/button";
import { RESET_PASSWORD_FIELDS, type ResetPasswordResult } from "@/lib/auth-forms";

export function InvalidResetLink({ message, focusOnMount }: { message: string; focusOnMount?: boolean }) {
  return (
    <FormAlert focusOnMount={focusOnMount}>
      {message}{" "}
      <Link href="/forgot-password" className="font-medium underline underline-offset-4">
        Request a new link
      </Link>
    </FormAlert>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState<ResetPasswordResult | null, FormData>(
    resetPassword.bind(null, token),
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const failed = state && !state.success ? state : null;
  const errors = failed?.fieldErrors;
  useFocusOnFailure(formRef, RESET_PASSWORD_FIELDS, failed);

  if (failed?.invalidToken) return <InvalidResetLink message={failed.error} focusOnMount />;

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failed && !errors && <FormAlert>{failed.error}</FormAlert>}
      <Field name="password" label="New password" type="password" autoComplete="new-password" required error={errors?.password} />
      <Field name="confirmPassword" label="Confirm new password" type="password" autoComplete="new-password" required error={errors?.confirmPassword} />
      <Button type="submit" disabled={pending}>
        {pending ? "Updating..." : "Update password"}
      </Button>
    </form>
  );
}
