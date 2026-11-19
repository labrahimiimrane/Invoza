"use client";

import { useActionState, useRef } from "react";
import { signUp } from "@/app/(auth)/actions";
import { Field, FormAlert, useFocusOnFailure } from "@/components/auth/form-parts";
import { Button } from "@/components/ui/button";
import { SIGN_UP_FIELDS, type SignUpResult } from "@/lib/auth-forms";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState<SignUpResult | null, FormData>(signUp, null);
  const formRef = useRef<HTMLFormElement>(null);
  const failed = state && !state.success ? state : null;
  const errors = failed?.fieldErrors;
  useFocusOnFailure(formRef, SIGN_UP_FIELDS, failed);

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failed && !errors && <FormAlert>{failed.error}</FormAlert>}
      <Field name="name" label="Name" autoComplete="name" required defaultValue={failed?.values?.name} error={errors?.name} />
      <Field name="email" label="Email" type="email" autoComplete="email" required defaultValue={failed?.values?.email} error={errors?.email} />
      <Field name="password" label="Password" type="password" autoComplete="new-password" required error={errors?.password} />
      <Button type="submit" disabled={pending}>
        {pending ? "Creating account..." : "Create account"}
      </Button>
    </form>
  );
}
