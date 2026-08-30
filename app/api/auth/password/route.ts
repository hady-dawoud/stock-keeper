import { getCloudflareContext } from "@opennextjs/cloudflare";
import { appendClearedAuthCookies } from "@/lib/auth/cookies";
import {
  createPasswordRecord,
  MAX_PASSWORD_LENGTH,
  verifyPassword
} from "@/lib/auth/crypto";
import {
  isNonEmptyString,
  jsonResponse,
  readJsonObject,
  requireSameOrigin
} from "@/lib/auth/http";
import { getAuthenticatedUser, validateCsrfToken } from "@/lib/auth/service";

export async function POST(request: Request) {
  if (!requireSameOrigin(request)) {
    return jsonResponse({ error: "Invalid request origin" }, 403);
  }

  const { env } = await getCloudflareContext({ async: true });
  const user = await getAuthenticatedUser(env.DB, request);

  if (!user) {
    return jsonResponse({ error: "Authentication required" }, 401);
  }

  if (!(await validateCsrfToken(env.DB, request))) {
    return jsonResponse({ error: "Invalid CSRF token" }, 403);
  }

  const requestBody = await readJsonObject(request);
  const currentPassword = requestBody?.currentPassword;
  const newPassword = requestBody?.newPassword;

  if (
    !isNonEmptyString(currentPassword)
    || !isNonEmptyString(newPassword)
    || currentPassword.length > MAX_PASSWORD_LENGTH
    || newPassword.length < 12
    || newPassword.length > MAX_PASSWORD_LENGTH
  ) {
    return jsonResponse({ error: "A new password of at least 12 characters is required" }, 400);
  }

  const currentCredentials = await env.DB.prepare(
    `SELECT password_hash, password_hash_algorithm, password_hash_parameters
     FROM users
     WHERE id = ? AND is_active = 1`
  ).bind(user.id).first<{
    password_hash: string;
    password_hash_algorithm: string;
    password_hash_parameters: string;
  }>();

  if (!currentCredentials || !(await verifyPassword(
    currentPassword,
    currentCredentials.password_hash,
    currentCredentials.password_hash_algorithm,
    currentCredentials.password_hash_parameters
  ))) {
    return jsonResponse({ error: "Current password is incorrect" }, 401);
  }

  const passwordRecord = await createPasswordRecord(newPassword);
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE users
       SET password_hash = ?, password_hash_algorithm = ?,
           password_hash_parameters = ?, failed_login_count = 0,
           locked_until = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).bind(
      passwordRecord.hash,
      passwordRecord.algorithm,
      passwordRecord.parameters,
      user.id
    ),
    env.DB.prepare(
      `UPDATE sessions
       SET revoked_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND revoked_at IS NULL`
    ).bind(user.id),
    env.DB.prepare(
      `INSERT INTO audit_log
       (id, actor_user_id, action, entity_type, entity_id, reason)
       VALUES (?, ?, 'PASSWORD_CHANGED', 'USER', ?, 'User changed their password')`
    ).bind(crypto.randomUUID(), user.id, user.id)
  ]);

  const response = jsonResponse({ passwordChanged: true });
  appendClearedAuthCookies(response, request);
  return response;
}
