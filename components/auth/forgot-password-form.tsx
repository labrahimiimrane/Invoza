"use client";

import { useActionState, useEffect, useRef } from "react";
import { requestPasswordReset } from "@/app/(auth)/actions";
import { Field, FormAlert, useFocusOnFailure } from "@/components/auth/form-parts";
import { Button } from "@/components/ui/button";
import { FORGOT_PASSWORD_FIELDS, type ForgotPasswordResult } from "@/lib/auth-forms";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState<ForgotPasswordResult | null, FormData>(
    requestPasswordReset,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const failed = state && !state.success ? state : null;
  const errors = failed?.fieldErrors;
  useFocusOnFailure(formRef, FORGOT_PASSWORD_FIELDS, failed);
  const statusRef = useRef<HTMLParagraphElement>(null);
  // The submit button was disabled while pending, so move focus to the result.
  useEffect(() => {
    if (state?.success) statusRef.current?.focus();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failed && !errors && <FormAlert>{failed.error}</FormAlert>}
      <p ref={statusRef} role="status" tabIndex={-1} className={state?.success ? "rounded-md border bg-muted px-3 py-2 text-sm" : "sr-only"}>
        {state?.success ? state.message : ""}
      </p>
      <Field name="email" label="Email" type="email" autoComplete="email" required defaultValue={failed?.values?.email} error={errors?.email} />
      <Button type="submit" disabled={pending}>
        {pending ? "Sending..." : "Send reset link"}
      </Button>
    </form>
  );
}
