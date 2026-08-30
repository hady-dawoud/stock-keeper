"use client";

import { useState } from "react";
import { t, type Locale } from "@/lib/i18n";

type AuthNavProps = {
  csrfToken: string;
  displayName: string;
  locale: Locale;
  labels?: {
    signOut?: string;
    signingOut?: string;
    error?: string;
  };
};

export default function AuthNav({ csrfToken, displayName, locale, labels }: AuthNavProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signOutLabel = labels?.signOut ?? t(locale, "nav.signOut");
  const signingOutLabel = labels?.signingOut ?? t(locale, "nav.signingOut");
  const errorLabel = labels?.error ?? t(locale, "auth.signOutError");

  async function signOut() {
    setPending(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: {
          "x-csrf-token": csrfToken
        }
      });

      if (!response.ok) {
        setError(errorLabel);
        setPending(false);
        return;
      }

      window.location.assign("/login");
    } catch {
      setError(errorLabel);
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        className="min-h-11 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400"
        disabled={pending}
        onClick={signOut}
        type="button"
      >
        {pending ? signingOutLabel : signOutLabel}
      </button>
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      <span className="sr-only">{displayName}</span>
    </div>
  );
}
