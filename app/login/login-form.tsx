"use client";

import { FormEvent, useState } from "react";
import { t, translateKnownError, type Locale } from "@/lib/i18n";

type LoginFormProps = {
  locale: Locale;
  nextPath: string;
};

export default function LoginForm({ locale, nextPath }: LoginFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const formData = new FormData(event.currentTarget);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password")
        })
      });
      const body: unknown = await response.json().catch(() => null);
      const apiError =
        body && typeof body === "object" && "error" in body && typeof body.error === "string"
          ? body.error
          : "Unable to sign in.";

      if (!response.ok) {
        setError(translateKnownError(locale, apiError));
        setPending(false);
        return;
      }

      window.location.assign(nextPath);
    } catch {
      setError(t(locale, "errors.unreachable"));
      setPending(false);
    }
  }

  return (
    <form className="stack" onSubmit={onSubmit}>
      {error ? <p className="alert" role="alert">{error}</p> : null}
      <label htmlFor="login-email">
        {t(locale, "login.email")}
        <input autoComplete="email" id="login-email" name="email" required type="email" />
      </label>
      <label htmlFor="login-password">
        {t(locale, "login.password")}
        <input autoComplete="current-password" id="login-password" name="password" required type="password" />
      </label>
      <button aria-busy={pending} className="btn btn-green" disabled={pending} type="submit">
        {pending ? t(locale, "login.submitting") : t(locale, "login.submit")}
      </button>
    </form>
  );
}
