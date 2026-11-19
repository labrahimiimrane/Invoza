"use client";

import Link from "next/link";
import { useActionState, useRef } from "react";
import { signIn } from "@/app/(auth)/actions";
import { Field, FormAlert, useFocusOnFailure } from "@/components/auth/form-parts";
import { Button } from "@/components/ui/button";
import { SIGN_IN_FIELDS, type SignInResult } from "@/lib/auth-forms";

export function SignInForm() {
  const [state, formAction, pending] = useActionState<SignInResult | null, FormData>(signIn, null);
  const formRef = useRef<HTMLFormElement>(null);
  const failed = state && !state.success ? state : null;
  const errors = failed?.fieldErrors;
  useFocusOnFailure(formRef, SIGN_IN_FIELDS, failed);

  return (
    <form ref={formRef} action={formAction} noValidate className="grid gap-4">
      {failed && !errors && <FormAlert>{failed.error}</FormAlert>}
      <Field name="email" label="Email" type="email" autoComplete="email" required defaultValue={failed?.values?.email} error={errors?.email} />
      <div className="grid gap-2">
        <Field name="password" label="Password" type="password" autoComplete="current-password" required error={errors?.password} />
        <Link href="/forgot-password" className="justify-self-end text-sm text-muted-foreground underline-offset-4 hover:underline">
          Forgot password?
        </Link>
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
