export const SESSION_COOKIE_NAME = "stock_keeper_session";
export const CSRF_COOKIE_NAME = "stock_keeper_csrf";

function parseCookieHeader(cookieHeader: string | null) {
  const cookies = new Map<string, string>();

  for (const segment of cookieHeader?.split(";") ?? []) {
    const separatorIndex = segment.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const name = segment.slice(0, separatorIndex).trim();
    const value = segment.slice(separatorIndex + 1).trim();

    if (name) {
      cookies.set(name, value);
    }
  }

  return cookies;
}

export function getCookie(request: Request, name: string) {
  return parseCookieHeader(request.headers.get("cookie")).get(name) ?? null;
}

function cookieAttributes(request: Request) {
  const isSecure = new URL(request.url).protocol === "https:";
  return `Path=/; SameSite=Lax${isSecure ? "; Secure" : ""}`;
}

export function appendSessionCookies(
  response: Response,
  request: Request,
  sessionToken: string,
  csrfToken: string,
  expiresAt: string
) {
  const maxAge = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  const attributes = cookieAttributes(request);

  response.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=${sessionToken}; HttpOnly; Max-Age=${maxAge}; ${attributes}`
  );
  response.headers.append(
    "Set-Cookie",
    `${CSRF_COOKIE_NAME}=${csrfToken}; Max-Age=${maxAge}; ${attributes}`
  );
}

export function appendClearedAuthCookies(response: Response, request: Request) {
  const attributes = cookieAttributes(request);
  response.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE_NAME}=; HttpOnly; Max-Age=0; ${attributes}`
  );
  response.headers.append(
    "Set-Cookie",
    `${CSRF_COOKIE_NAME}=; Max-Age=0; ${attributes}`
  );
}

