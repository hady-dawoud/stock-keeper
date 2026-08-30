import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { CSRF_COOKIE_NAME, getCookie } from "@/lib/auth/cookies";
import { requireSameOrigin } from "@/lib/auth/http";
import { getAuthenticatedUser, validateCsrfToken, type AuthenticatedUser } from "@/lib/auth/service";

type ServerAuthContext = {
  db: D1Database;
  request: Request;
  user: AuthenticatedUser | null;
};

async function createServerRequest(pathname: string, csrfToken?: string) {
  const incomingHeaders = await headers();
  const requestHeaders = new Headers(incomingHeaders);
  const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim() ?? "http";
  const origin = `${protocol}://${requestHeaders.get("host") ?? "localhost"}`;

  if (!requestHeaders.has("origin") && !requestHeaders.has("referer")) {
    requestHeaders.set("origin", origin);
  }
  if (csrfToken) {
    requestHeaders.set("x-csrf-token", csrfToken);
  }

  return new Request(new URL(pathname, origin), { headers: requestHeaders });
}

export async function getServerAuthContext(pathname = "/") {
  const request = await createServerRequest(pathname);
  const { env } = await getCloudflareContext({ async: true });
  const user = await getAuthenticatedUser(env.DB, request);

  return { db: env.DB, request, user } satisfies ServerAuthContext;
}

export async function requireServerActionAuth(formData: FormData, pathname = "/catalog") {
  const submittedCsrfToken = formData.get("csrfToken");
  const csrfToken = typeof submittedCsrfToken === "string" ? submittedCsrfToken : undefined;
  const request = await createServerRequest(pathname, csrfToken);
  const { env } = await getCloudflareContext({ async: true });
  const user = await getAuthenticatedUser(env.DB, request);
  const context = { db: env.DB, request, user };

  if (!context.user) {
    throw new Error("Authentication required");
  }

  if (!requireSameOrigin(context.request)) {
    throw new Error("Invalid request origin");
  }

  if (!(await validateCsrfToken(context.db, context.request))) {
    throw new Error("Invalid CSRF token");
  }

  return { db: context.db, user: context.user, csrfToken: getCookie(context.request, CSRF_COOKIE_NAME) };
}
