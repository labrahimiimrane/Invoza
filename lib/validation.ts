import { z } from "zod";

// Trimmed free text where an empty value is stored as null.
export const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer`)
    .transform((value) => (value === "" ? null : value));

export const optionalEmail = (label: string) =>
  optionalText(254, label).refine(
    (value) => value === null || z.email().safeParse(value).success,
    "Enter a valid email address",
  );
