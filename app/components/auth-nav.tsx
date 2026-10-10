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
    <div className="tools">
      <button className="btn btn-line" disabled={pending} onClick={signOut} type="button">
        {pending ? signingOutLabel : signOutLabel}
      </button>
      {error ? <p className="down" role="alert">{error}</p> : null}
      <span className="sr-only">{displayName}</span>
    </div>
  );
}
