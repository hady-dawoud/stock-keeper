export function jsonResponse(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

export function requireSameOrigin(request: Request) {
  const requestOrigin = new URL(request.url).origin;
  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  let requestOriginHeader = originHeader;

  if (!requestOriginHeader && refererHeader) {
    try {
      requestOriginHeader = new URL(refererHeader).origin;
    } catch (error) {
      if (error instanceof TypeError) {
        return false;
      }

      throw error;
    }
  }

  return requestOriginHeader === requestOrigin;
}

export async function readJsonObject(request: Request) {
  try {
    const requestBody = await request.json();

    if (typeof requestBody !== "object" || requestBody === null || Array.isArray(requestBody)) {
      return null;
    }

    return requestBody as Record<string, unknown>;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return null;
    }

    throw error;
  }
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
