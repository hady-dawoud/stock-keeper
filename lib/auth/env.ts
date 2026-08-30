export type AuthEnv = CloudflareEnv & {
  BOOTSTRAP_SECRET?: string;
};

export function asAuthEnv(env: CloudflareEnv) {
  return env as AuthEnv;
}

