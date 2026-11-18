import type { z } from "zod";

export type ParsedForm<F extends string, T> =
  | { ok: true; data: T; values: Record<F, string> }
  | { ok: false; values: Record<F, string>; fieldErrors: Partial<Record<F, string>> };

// Reads the named fields as strings (missing -> "") and validates them, keeping
// the first error per field and echoing the raw values for the form to redisplay.
export function parseForm<F extends string, S extends z.ZodType>(
  schema: S,
  fields: readonly F[],
  formData: FormData,
): ParsedForm<F, z.output<S>> {
  const values = Object.fromEntries(
    fields.map((field) => {
      const value = formData.get(field);
      return [field, typeof value === "string" ? value : ""];
    }),
  ) as Record<F, string>;

  const parsed = schema.safeParse(values);
  if (parsed.success) return { ok: true, data: parsed.data, values };

  const fieldErrors: Partial<Record<F, string>> = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as F;
    fieldErrors[field] ??= issue.message;
  }
  return { ok: false, values, fieldErrors };
}

// Bound ids round-trip through the browser, so treat them as untrusted input.
export const isValidId = (id: unknown): id is string =>
  typeof id === "string" && id.length > 0 && id.length <= 64;
