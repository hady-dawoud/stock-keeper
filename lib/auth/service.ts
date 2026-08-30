import { CSRF_COOKIE_NAME, getCookie, SESSION_COOKIE_NAME } from "@/lib/auth/cookies";
import { hashToken, verifyPassword } from "@/lib/auth/crypto";

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_DURATION_SECONDS = 15 * 60;

export type AuthenticatedUser = {
  id: string;
  role: "PROVIDER" | "SELLER";
  displayName: string;
  email: string;
};

type UserCredentialRow = {
  id: string;
  role: "PROVIDER" | "SELLER";
  display_name: string;
  email_normalized: string;
  password_hash: string;
  password_hash_algorithm: string;
  password_hash_parameters: string;
  is_active: number;
  failed_login_count: number;
  locked_until: string | null;
};

type SessionUserRow = {
  id: string;
  role: "PROVIDER" | "SELLER";
  display_name: string;
  email_normalized: string;
};

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function mapAuthenticatedUser(user: SessionUserRow): AuthenticatedUser {
  return {
    id: user.id,
    role: user.role,
    displayName: user.display_name,
    email: user.email_normalized
  };
}

function isLocked(user: UserCredentialRow, now: number) {
  return user.locked_until !== null && Date.parse(user.locked_until) > now;
}

async function recordFailedLogin(db: D1Database, user: UserCredentialRow, now: Date) {
  const failedLoginCount = user.failed_login_count + 1;
  const lockedUntil = failedLoginCount >= LOCKOUT_THRESHOLD
    ? new Date(now.getTime() + LOCKOUT_DURATION_SECONDS * 1000).toISOString()
    : null;

  await db.prepare(
    `UPDATE users
     SET failed_login_count = ?, locked_until = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`
  ).bind(failedLoginCount, lockedUntil, user.id).run();
}

export async function authenticateUser(
  db: D1Database,
  email: string,
  password: string
) {
  const normalizedEmail = normalizeEmail(email);
  const user = await db.prepare(
    `SELECT id, role, display_name, email_normalized, password_hash,
            password_hash_algorithm, password_hash_parameters, is_active,
            failed_login_count, locked_until
     FROM users
     WHERE email_normalized = ?`
  ).bind(normalizedEmail).first<UserCredentialRow>();

  if (!user || user.is_active !== 1 || isLocked(user, Date.now())) {
    return null;
  }

  const passwordMatches = await verifyPassword(
    password,
    user.password_hash,
    user.password_hash_algorithm,
    user.password_hash_parameters
  );

  if (!passwordMatches) {
    await recordFailedLogin(db, user, new Date());
    return null;
  }

  const sessionToken = crypto.randomUUID() + crypto.randomUUID();
  const csrfToken = crypto.randomUUID() + crypto.randomUUID();
  const tokenHash = await hashToken(sessionToken);
  const csrfTokenHash = await hashToken(csrfToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  await db.batch([
    db.prepare(
      `UPDATE users
       SET failed_login_count = 0, locked_until = NULL,
           last_login_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`
    ).bind(user.id),
    db.prepare(
      `INSERT INTO sessions
       (id, user_id, token_hash, csrf_token_hash, expires_at)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(crypto.randomUUID(), user.id, tokenHash, csrfTokenHash, expiresAt)
  ]);

  return {
    user: {
      id: user.id,
      role: user.role,
      displayName: user.display_name,
      email: user.email_normalized
    } satisfies AuthenticatedUser,
    sessionToken,
    csrfToken,
    expiresAt
  };
}

export async function getAuthenticatedUser(db: D1Database, request: Request) {
  const sessionToken = getCookie(request, SESSION_COOKIE_NAME);

  if (!sessionToken) {
    return null;
  }

  const tokenHash = await hashToken(sessionToken);
  const sessionUser = await db.prepare(
    `SELECT users.id, users.role, users.display_name, users.email_normalized
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = ?
       AND sessions.revoked_at IS NULL
       AND sessions.expires_at > CURRENT_TIMESTAMP
       AND users.is_active = 1`
  ).bind(tokenHash).first<SessionUserRow>();

  if (!sessionUser) {
    return null;
  }

  await db.prepare(
    `UPDATE sessions
     SET last_seen_at = CURRENT_TIMESTAMP
     WHERE token_hash = ?`
  ).bind(tokenHash).run();

  return mapAuthenticatedUser(sessionUser);
}

export async function validateCsrfToken(db: D1Database, request: Request) {
  const sessionToken = getCookie(request, SESSION_COOKIE_NAME);
  const csrfCookie = getCookie(request, CSRF_COOKIE_NAME);
  const csrfHeader = request.headers.get("x-csrf-token");

  if (!sessionToken || !csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
    return false;
  }

  const sessionHash = await hashToken(sessionToken);
  const csrfHash = await hashToken(csrfHeader);
  const matchingSession = await db.prepare(
    `SELECT id
     FROM sessions
     WHERE token_hash = ?
       AND csrf_token_hash = ?
       AND revoked_at IS NULL
       AND expires_at > CURRENT_TIMESTAMP`
  ).bind(sessionHash, csrfHash).first<{ id: string }>();

  return matchingSession !== null;
}

export async function revokeSession(db: D1Database, request: Request) {
  const sessionToken = getCookie(request, SESSION_COOKIE_NAME);

  if (!sessionToken) {
    return;
  }

  const tokenHash = await hashToken(sessionToken);
  await db.prepare(
    `UPDATE sessions
     SET revoked_at = CURRENT_TIMESTAMP
     WHERE token_hash = ? AND revoked_at IS NULL`
  ).bind(tokenHash).run();
}
