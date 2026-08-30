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
    <form className="mt-8 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6" onSubmit={onSubmit}>
      {error ? <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}
      <label className="block text-sm font-medium text-slate-700" htmlFor="login-email">
        {t(locale, "login.email")}
        <input
          autoComplete="email"
          className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base sm:text-sm"
          id="login-email"
          name="email"
          required
          type="email"
        />
      </label>
      <label className="block text-sm font-medium text-slate-700" htmlFor="login-password">
        {t(locale, "login.password")}
        <input
          autoComplete="current-password"
          className="mt-2 min-h-12 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base sm:text-sm"
          id="login-password"
          name="password"
          required
          type="password"
        />
      </label>
      <button
        className="min-h-12 w-full rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto"
        disabled={pending}
        type="submit"
      >
        {pending ? t(locale, "login.submitting") : t(locale, "login.submit")}
      </button>
    </form>
  );
}
