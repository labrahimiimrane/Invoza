// No email provider is configured yet (see the project plan), so reset links are
// printed to the server console in development and dropped in production. The
// caller always shows the same generic message, so nothing leaks either way.
export async function sendPasswordResetEmail(to: string, url: string): Promise<void> {
  if (process.env.NODE_ENV !== "production") {
    console.info(`[dev] Password reset link for ${to}: ${url}`);
    return;
  }
  console.error("Password reset requested but no email provider is configured.");
}
