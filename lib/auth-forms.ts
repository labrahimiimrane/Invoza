import { z } from "zod";

// Better Auth's default password bounds, checked here so errors show inline.
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your email address")
  .max(254, "Email must be 254 characters or fewer")
  .pipe(z.email("Enter a valid email address"));

const newPassword = z
  .string()
  .min(1, "Enter a password")
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .max(PASSWORD_MAX, `Password must be ${PASSWORD_MAX} characters or fewer`);

export const SIGN_UP_FIELDS = ["name", "email", "password"] as const;
export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100, "Name must be 100 characters or fewer"),
  email,
  password: newPassword,
});

export const SIGN_IN_FIELDS = ["email", "password"] as const;
export const signInSchema = z.object({
  email,
  // Existing passwords are only checked for presence; Better Auth verifies them.
  password: z.string().min(1, "Enter your password").max(PASSWORD_MAX, "Invalid email or password."),
});

export const FORGOT_PASSWORD_FIELDS = ["email"] as const;
export const forgotPasswordSchema = z.object({ email });

export const RESET_PASSWORD_FIELDS = ["password", "confirmPassword"] as const;
export const resetPasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string().min(1, "Confirm your new password") })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ["confirmPassword"],
  });

// Field values echoed back to the form never include passwords.
export type AuthFormResult<F extends string> =
  | { success: true; message?: string }
  | {
      success: false;
      error: string;
      fieldErrors?: Partial<Record<F, string>>;
      values?: Partial<Record<F, string>>;
      invalidToken?: boolean;
    };

export const INVALID_ERROR = "Please fix the highlighted fields.";
export const UNEXPECTED_ERROR = "Something went wrong. Try again.";
export const RESET_REQUESTED_MESSAGE = "If an account exists for that email, we've sent a reset link.";

export type SignUpResult = AuthFormResult<(typeof SIGN_UP_FIELDS)[number]>;
export type SignInResult = AuthFormResult<(typeof SIGN_IN_FIELDS)[number]>;
export type ForgotPasswordResult = AuthFormResult<(typeof FORGOT_PASSWORD_FIELDS)[number]>;
export type ResetPasswordResult = AuthFormResult<(typeof RESET_PASSWORD_FIELDS)[number]>;
