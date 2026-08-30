import { getCloudflareContext } from "@opennextjs/cloudflare";
import { createPasswordRecord, MAX_PASSWORD_LENGTH } from "@/lib/auth/crypto";
import { asAuthEnv } from "@/lib/auth/env";
import {
  isNonEmptyString,
  jsonResponse,
  readJsonObject,
  requireSameOrigin
} from "@/lib/auth/http";

type BootstrapUser = {
  email: string;
  password: string;
  displayName: string;
  role: "PROVIDER" | "SELLER";
};

function readBootstrapUser(value: unknown, role: BootstrapUser["role"]): BootstrapUser | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  const candidate = value as Record<string, unknown>;

  if (
    !isNonEmptyString(candidate.email)
    || !isNonEmptyString(candidate.password)
    || !isNonEmptyString(candidate.displayName)
    || candidate.email.length > 254
    || !candidate.email.includes("@")
    || candidate.password.length < 12
    || candidate.password.length > MAX_PASSWORD_LENGTH
  ) {
    return null;
  }

  return {
    email: candidate.email.trim().toLowerCase(),
    password: candidate.password,
    displayName: candidate.displayName.trim(),
    role
  };
}

export async function POST(request: Request) {
  if (!requireSameOrigin(request)) {
    return jsonResponse({ error: "Invalid request origin" }, 403);
  }

  const { env: cloudflareEnv } = await getCloudflareContext({ async: true });
  const env = asAuthEnv(cloudflareEnv);
  const bootstrapSecret = request.headers.get("x-bootstrap-secret");

  if (!env.BOOTSTRAP_SECRET || bootstrapSecret !== env.BOOTSTRAP_SECRET) {
    return jsonResponse({ error: "Bootstrap is unavailable" }, 404);
  }

  const existingUsers = await env.DB.prepare("SELECT COUNT(*) AS count FROM users").first<{ count: number }>();

  if ((existingUsers?.count ?? 0) !== 0) {
    return jsonResponse({ error: "Bootstrap has already been completed" }, 409);
  }

  const requestBody = await readJsonObject(request);
  const provider = readBootstrapUser(requestBody?.provider, "PROVIDER");
  const seller = readBootstrapUser(requestBody?.seller, "SELLER");

  if (!provider || !seller || provider.email === seller.email) {
    return jsonResponse({ error: "Two distinct valid users are required" }, 400);
  }

  const providerPassword = await createPasswordRecord(provider.password);
  const sellerPassword = await createPasswordRecord(seller.password);

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO users
       (id, role, display_name, email_normalized, password_hash,
        password_hash_algorithm, password_hash_parameters)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(),
      provider.role,
      provider.displayName,
      provider.email,
      providerPassword.hash,
      providerPassword.algorithm,
      providerPassword.parameters
    ),
    env.DB.prepare(
      `INSERT INTO users
       (id, role, display_name, email_normalized, password_hash,
        password_hash_algorithm, password_hash_parameters)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      crypto.randomUUID(),
      seller.role,
      seller.displayName,
      seller.email,
      sellerPassword.hash,
      sellerPassword.algorithm,
      sellerPassword.parameters
    )
  ]);

  return jsonResponse({ bootstrapped: true }, 201);
}
