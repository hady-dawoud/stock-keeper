import { getCloudflareContext } from "@opennextjs/cloudflare";
import { appendClearedAuthCookies } from "@/lib/auth/cookies";
import { jsonResponse } from "@/lib/auth/http";
import { getAuthenticatedUser } from "@/lib/auth/service";

export async function GET(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  const user = await getAuthenticatedUser(env.DB, request);

  if (!user) {
    const response = jsonResponse({ authenticated: false }, 401);
    appendClearedAuthCookies(response, request);
    return response;
  }

  return jsonResponse({ authenticated: true, user });
}

