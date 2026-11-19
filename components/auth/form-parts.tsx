"use client";

import { useEffect, useRef, type ComponentProps, type RefObject } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// focusOnMount is for an alert that replaces the form, where no form exists to
// move focus within.
export function FormAlert({ children, focusOnMount = false }: { children: React.ReactNode; focusOnMount?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focusOnMount) ref.current?.focus();
  }, [focusOnMount]);

  return (
    <div
      ref={ref}
      id="form-error"
      role="alert"
      tabIndex={-1}
      className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {children}
    </div>
  );
}

type FieldProps = Omit<ComponentProps<typeof Input>, "id" | "name"> & {
  name: string;
  label: string;
  error?: string;
};

export function Field({ name, label, error, ...inputProps }: FieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        {...(error ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {})}
        {...inputProps}
      />
      {error && (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

type FailedResult<F extends string> = { fieldErrors?: Partial<Record<F, string>> } | null;

// After a failed submit, move focus to the first invalid field in form order, or
// to the form-level alert when there are no field errors (the submit button is
// disabled while pending, so focus would otherwise fall back to the page body).
export function useFocusOnFailure<F extends string>(
  formRef: RefObject<HTMLFormElement | null>,
  fields: readonly F[],
  failed: FailedResult<F>,
) {
  useEffect(() => {
    if (!failed) return;
    const fieldErrors = failed.fieldErrors;
    const first = fieldErrors && fields.find((field) => fieldErrors[field]);
    const target = first ? `#${first}` : "#form-error";
    formRef.current?.querySelector<HTMLElement>(target)?.focus();
  }, [formRef, fields, failed]);
}
