const PASSWORD_HASH_ALGORITHM = "PBKDF2-SHA-256";
// Cloudflare Workers Web Crypto rejects PBKDF2 counts above 100,000.
const PASSWORD_ITERATIONS = 100_000;
const PASSWORD_KEY_LENGTH = 32;
const PASSWORD_SALT_LENGTH = 16;
export const MAX_PASSWORD_LENGTH = 1024;

type PasswordParameters = {
  iterations: number;
  key_length: number;
  salt: string;
};

export type PasswordRecord = {
  hash: string;
  algorithm: string;
  parameters: string;
};

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string) {
  const base64 = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

async function derivePasswordHash(
  password: string,
  salt: Uint8Array,
  iterations: number,
  keyLength: number
) {
  const saltBuffer = salt.buffer.slice(
    salt.byteOffset,
    salt.byteOffset + salt.byteLength
  ) as ArrayBuffer;
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  return crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBuffer,
      iterations
    },
    passwordKey,
    keyLength * 8
  );
}

export async function createPasswordRecord(password: string): Promise<PasswordRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(PASSWORD_SALT_LENGTH));
  const hash = await derivePasswordHash(
    password,
    salt,
    PASSWORD_ITERATIONS,
    PASSWORD_KEY_LENGTH
  );
  const parameters: PasswordParameters = {
    iterations: PASSWORD_ITERATIONS,
    key_length: PASSWORD_KEY_LENGTH,
    salt: bytesToBase64Url(salt)
  };

  return {
    hash: bytesToBase64Url(new Uint8Array(hash)),
    algorithm: PASSWORD_HASH_ALGORITHM,
    parameters: JSON.stringify(parameters)
  };
}

export async function verifyPassword(
  password: string,
  storedHash: string,
  storedAlgorithm: string,
  storedParameters: string
) {
  if (storedAlgorithm !== PASSWORD_HASH_ALGORITHM) {
    return false;
  }

  try {
    const parameters = JSON.parse(storedParameters) as Partial<PasswordParameters>;

    if (
      typeof parameters.iterations !== "number"
      || parameters.iterations < 100_000
      || parameters.iterations > 2_000_000
      || typeof parameters.key_length !== "number"
      || parameters.key_length <= 0
      || parameters.key_length > 128
      || typeof parameters.salt !== "string"
    ) {
      return false;
    }

    const derivedHash = await derivePasswordHash(
      password,
      base64UrlToBytes(parameters.salt),
      parameters.iterations,
      parameters.key_length
    );
    const expectedHash = base64UrlToBytes(storedHash);

    const timingSafeSubtle = crypto.subtle as unknown as {
      timingSafeEqual: (left: ArrayBuffer, right: Uint8Array) => boolean;
    };

    return expectedHash.byteLength === derivedHash.byteLength
      && timingSafeSubtle.timingSafeEqual(derivedHash, expectedHash);
  } catch (error) {
    if (error instanceof DOMException || error instanceof RangeError || error instanceof SyntaxError) {
      return false;
    }

    throw error;
  }
}

export async function hashToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return bytesToBase64Url(new Uint8Array(digest));
}

export function createOpaqueToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return bytesToBase64Url(bytes);
}
