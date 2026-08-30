import { getCloudflareContext } from "@opennextjs/cloudflare";
import { appendSessionCookies } from "@/lib/auth/cookies";
import { MAX_PASSWORD_LENGTH } from "@/lib/auth/crypto";
import { authenticateUser } from "@/lib/auth/service";
import {
  isNonEmptyString,
  jsonResponse,
  readJsonObject,
  requireSameOrigin
} from "@/lib/auth/http";

export async function POST(request: Request) {
  if (!requireSameOrigin(request)) {
    return jsonResponse({ error: "Invalid request origin" }, 403);
  }

  const requestBody = await readJsonObject(request);
  const email = requestBody?.email;
  const password = requestBody?.password;

  if (
    !isNonEmptyString(email)
    || !isNonEmptyString(password)
    || email.length > 254
    || password.length > MAX_PASSWORD_LENGTH
  ) {
    return jsonResponse({ error: "Email and password are required" }, 400);
  }

  const { env } = await getCloudflareContext({ async: true });
  const authentication = await authenticateUser(env.DB, email, password);

  if (!authentication) {
    return jsonResponse({ error: "Invalid email or password" }, 401);
  }

  const response = jsonResponse({
    authenticated: true,
    user: authentication.user
  });
  appendSessionCookies(
    response,
    request,
    authentication.sessionToken,
    authentication.csrfToken,
    authentication.expiresAt
  );
  return response;
}
