"use client";

import { useEffect, useRef } from "react";

/**
 * The emailed link's landing page signs the person straight in: the form submits itself as
 * soon as the page loads. The button stays as a fallback if scripts are off.
 */
export function AutoSubmitSignIn({ token }: { token: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    formRef.current?.requestSubmit();
  }, []);
  return (
    <form ref={formRef} method="post" action="/api/auth/email-link/verify" className="mt-6">
      <input type="hidden" name="token" value={token} />
      <p className="mb-4 text-sm text-slate-600">Signing you in…</p>
      <button
        type="submit"
        className="w-full rounded-full bg-[#13254a] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1c3566]"
      >
        Sign me in
      </button>
    </form>
  );
}
