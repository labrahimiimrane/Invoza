"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { APIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import {
  FORGOT_PASSWORD_FIELDS,
  INVALID_ERROR,
  RESET_PASSWORD_FIELDS,
  RESET_REQUESTED_MESSAGE,
  SIGN_IN_FIELDS,
  SIGN_UP_FIELDS,
  UNEXPECTED_ERROR,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  type ForgotPasswordResult,
  type ResetPasswordResult,
  type SignInResult,
  type SignUpResult,
} from "@/lib/auth-forms";
import { parseForm } from "@/lib/form";

const errorCode = (error: unknown) => (error instanceof APIError ? error.body?.code : undefined);

export async function signUp(_prev: SignUpResult | null, formData: FormData): Promise<SignUpResult> {
  const parsed = parseForm(signUpSchema, SIGN_UP_FIELDS, formData);
  const values = { name: parsed.values.name, email: parsed.values.email };
  if (!parsed.ok) return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors, values };

  try {
    await auth.api.signUpEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    const code = errorCode(error);
    if (code === "USER_ALREADY_EXISTS" || code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      return { success: false, error: "An account with this email already exists.", values };
    }
    console.error("Failed to sign up", error);
    return { success: false, error: UNEXPECTED_ERROR, values };
  }
  redirect("/");
}

export async function signIn(_prev: SignInResult | null, formData: FormData): Promise<SignInResult> {
  const parsed = parseForm(signInSchema, SIGN_IN_FIELDS, formData);
  const values = { email: parsed.values.email };
  if (!parsed.ok) return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors, values };

  try {
    await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (error) {
    if (errorCode(error) === "INVALID_EMAIL_OR_PASSWORD") {
      return { success: false, error: "Invalid email or password.", values };
    }
    console.error("Failed to sign in", error);
    return { success: false, error: UNEXPECTED_ERROR, values };
  }
  redirect("/");
}

export async function signOut(): Promise<void> {
  try {
    await auth.api.signOut({ headers: await headers() });
  } catch (error) {
    // The session may already be gone; either way the user ends up signed out.
    console.error("Failed to sign out", error);
  }
  redirect("/login");
}

export async function requestPasswordReset(
  _prev: ForgotPasswordResult | null,
  formData: FormData,
): Promise<ForgotPasswordResult> {
  const parsed = parseForm(forgotPasswordSchema, FORGOT_PASSWORD_FIELDS, formData);
  if (!parsed.ok) {
    return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors, values: parsed.values };
  }

  try {
    // Better Auth answers the same way for unknown emails, so this never reveals
    // whether an account exists.
    await auth.api.requestPasswordReset({
      body: { email: parsed.data.email, redirectTo: "/reset-password" },
      headers: await headers(),
    });
  } catch (error) {
    console.error("Failed to request a password reset", error);
    return { success: false, error: UNEXPECTED_ERROR, values: parsed.values };
  }
  return { success: true, message: RESET_REQUESTED_MESSAGE };
}

export async function resetPassword(
  token: string,
  _prev: ResetPasswordResult | null,
  formData: FormData,
): Promise<ResetPasswordResult> {
  const parsed = parseForm(resetPasswordSchema, RESET_PASSWORD_FIELDS, formData);
  if (!parsed.ok) return { success: false, error: INVALID_ERROR, fieldErrors: parsed.fieldErrors };

  try {
    await auth.api.resetPassword({
      body: { newPassword: parsed.data.password, token },
      headers: await headers(),
    });
  } catch (error) {
    if (errorCode(error) === "INVALID_TOKEN") {
      return { success: false, error: "This reset link is invalid or has expired.", invalidToken: true };
    }
    console.error("Failed to reset password", error);
    return { success: false, error: UNEXPECTED_ERROR };
  }
  redirect("/login?reset=1");
}
