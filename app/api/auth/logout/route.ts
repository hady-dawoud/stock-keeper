import { getCloudflareContext } from "@opennextjs/cloudflare";
import { appendClearedAuthCookies } from "@/lib/auth/cookies";
import { jsonResponse, requireSameOrigin } from "@/lib/auth/http";
import { getAuthenticatedUser, revokeSession, validateCsrfToken } from "@/lib/auth/service";

export async function POST(request: Request) {
  if (!requireSameOrigin(request)) {
    return jsonResponse({ error: "Invalid request origin" }, 403);
  }

  const { env } = await getCloudflareContext({ async: true });
  const user = await getAuthenticatedUser(env.DB, request);

  if (user && !(await validateCsrfToken(env.DB, request))) {
    return jsonResponse({ error: "Invalid CSRF token" }, 403);
  }

  await revokeSession(env.DB, request);
  const response = jsonResponse({ authenticated: false });
  appendClearedAuthCookies(response, request);
  return response;
}

