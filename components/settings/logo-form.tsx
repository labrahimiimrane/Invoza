"use client";

import { useActionState, useEffect, useRef, useState, type ChangeEvent } from "react";
import { removeLogo, uploadLogo, type LogoResult } from "@/app/(app)/settings/actions";
import { LOGO_ERRORS, LOGO_MAX_BYTES } from "@/lib/logo";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

type Intent = "upload" | "remove";
type State = { intent: Intent; result: LogoResult } | null;

type Props = {
  // From the page, which re-renders after each action revalidates /settings.
  logoUrl: string | null;
  hasProfile: boolean;
};

// Both forms share one action state, so the status and errors always describe
// the most recent submission.
async function logoAction(_prev: State, formData: FormData): Promise<State> {
  const intent: Intent = formData.get("intent") === "remove" ? "remove" : "upload";
  const result = intent === "remove" ? await removeLogo() : await uploadLogo(null, formData);
  return { intent, result };
}

export function LogoForm({ logoUrl, hasProfile }: Props) {
  const [state, formAction, pending] = useActionState<State, FormData>(logoAction, null);
  // Which form is pending; state still holds the previous result until it settles.
  const [submitting, setSubmitting] = useState<Intent>("upload");
  const [fileError, setFileError] = useState<string | null>(null);
  // The result whose message (error or status) the user has since dismissed by
  // picking another file.
  const [dismissed, setDismissed] = useState<State>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const failed = state && !state.result.success && state !== dismissed ? state : null;
  const uploadError = fileError ?? (failed?.intent === "upload" && !failed.result.success ? failed.result.error : null);
  const removeError = failed?.intent === "remove" && !failed.result.success ? failed.result.error : null;
  const status =
    state?.result.success && state !== dismissed && !pending ? (state.intent === "upload" ? "Logo saved" : "Logo removed") : "";

  useEffect(() => {
    if (state?.intent === "upload" && !state.result.success) inputRef.current?.focus();
  }, [state]);

  if (!hasProfile) {
    return <p className="text-sm text-muted-foreground">Save your business profile first to add a logo.</p>;
  }

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Checked here too so an oversized file never reaches the Server Action body
    // limit; the server re-checks every upload.
    setFileError(file && file.size > LOGO_MAX_BYTES ? LOGO_ERRORS.tooLarge : null);
    setDismissed(state);
  };

  return (
    <div className="grid gap-3">
      <div className="flex min-h-16 items-center">
        {logoUrl ? (
          // A same-origin, auth-checked route: not a next/image candidate.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Current logo" className="max-h-16 max-w-48 object-contain" />
        ) : (
          <p className="text-sm text-muted-foreground">No logo uploaded</p>
        )}
      </div>

      <form action={formAction} onSubmit={() => setSubmitting("upload")} className="grid gap-2">
        <input type="hidden" name="intent" value="upload" />
        <Label htmlFor="logo">Logo</Label>
        <input
          ref={inputRef}
          type="file"
          id="logo"
          name="logo"
          accept="image/png,image/jpeg,image/webp"
          onChange={onFileChange}
          aria-invalid={uploadError ? true : undefined}
          aria-describedby={uploadError ? "logo-help logo-error" : "logo-help"}
          className="text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-transparent file:px-2.5 file:py-1 file:text-sm file:font-medium aria-invalid:text-destructive"
        />
        <p id="logo-help" className="text-sm text-muted-foreground">
          PNG, JPEG or WebP, up to 512 KB.
        </p>
        {uploadError && (
          <p id="logo-error" className="text-sm text-destructive">
            {uploadError}
          </p>
        )}
        <div>
          <Button type="submit" variant="outline" disabled={pending || fileError !== null}>
            {pending && submitting === "upload" ? "Uploading..." : logoUrl ? "Replace logo" : "Upload logo"}
          </Button>
        </div>
      </form>

      {logoUrl && (
        <form action={formAction} onSubmit={() => setSubmitting("remove")}>
          <input type="hidden" name="intent" value="remove" />
          <Button type="submit" variant="ghost" disabled={pending}>
            {pending && submitting === "remove" ? "Removing..." : "Remove logo"}
          </Button>
        </form>
      )}

      {removeError && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {removeError}
        </p>
      )}
      <p role="status" className={`text-sm ${status === "Logo removed" ? "text-destructive" : "text-muted-foreground"}`}>
        {status}
      </p>
    </div>
  );
}
