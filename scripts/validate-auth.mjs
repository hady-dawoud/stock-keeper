import { execFileSync, spawn } from "node:child_process";
import path from "node:path";

const projectDirectory = process.cwd();
const wranglerScript = path.join(
  projectDirectory,
  "node_modules",
  "wrangler",
  "bin",
  "wrangler.js"
);
const openNextScript = path.join(
  projectDirectory,
  "node_modules",
  "@opennextjs",
  "cloudflare",
  "dist",
  "cli",
  "index.js"
);
const validationDatabase = "stock-keeper-local";
const validationPersistencePath = path.join(
  projectDirectory,
  ".wrangler",
  `auth-validation-${Date.now()}`
);
const validationConfigPath = path.join(
  projectDirectory,
  ".wrangler",
  `auth-validation-config-${Date.now()}`
);
const validationEnvironment = {
  ...process.env,
  XDG_CONFIG_HOME: validationConfigPath
};
const port = 8788 + Math.floor(Math.random() * 1000);
const baseUrl = `http://localhost:${port}`;
const bootstrapSecret = "local-auth-validation-secret";
const providerPassword = "provider-validation-password";
const sellerPassword = "seller-validation-password";

function applyMigrations() {
  execFileSync(
    process.execPath,
    [
      wranglerScript,
      "d1",
      "migrations",
      "apply",
      validationDatabase,
      "--local",
      "--persist-to",
      validationPersistencePath
    ],
    { stdio: "inherit", env: validationEnvironment }
  );
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function waitForServer(serverProcess, serverOutput) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (serverProcess.exitCode !== null) {
      throw new Error(
        `Local Worker exited before starting: ${serverProcess.exitCode}\n${serverOutput.join("")}`
      );
    }

    try {
      const response = await fetch(`${baseUrl}/api/health`);

      if (response.ok) {
        return;
      }
    } catch (error) {
      if (!(error instanceof TypeError)) {
        throw error;
      }
    }

    await wait(500);
  }

  throw new Error("Timed out waiting for the local Worker");
}

function updateCookieJar(cookieJar, response) {
  const setCookies = response.headers.getSetCookie?.() ?? [];
  const fallbackCookie = response.headers.get("set-cookie");

  for (const setCookie of setCookies.length > 0 ? setCookies : fallbackCookie ? [fallbackCookie] : []) {
    const [cookiePair] = setCookie.split(";");
    const separatorIndex = cookiePair.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const cookieName = cookiePair.slice(0, separatorIndex);
    const cookieValue = cookiePair.slice(separatorIndex + 1);

    if (cookieValue === "") {
      cookieJar.delete(cookieName);
    } else {
      cookieJar.set(cookieName, cookieValue);
    }
  }
}

function cookieHeader(cookieJar) {
  return [...cookieJar.entries()]
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

function stopServerProcess(serverProcess) {
  if (serverProcess.exitCode !== null || serverProcess.killed) {
    return;
  }

  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(serverProcess.pid), "/T", "/F"], {
        stdio: "ignore"
      });
    } catch {
      // The preview may have exited between the status check and taskkill.
    }
    return;
  }

  serverProcess.kill();
}

async function requestJson(cookieJar, requestPath, options = {}) {
  const headers = new Headers(options.headers);
  if (!headers.has("Origin")) {
    headers.set("Origin", baseUrl);
  }
  headers.set("Content-Type", "application/json");

  if (cookieJar.size > 0) {
    headers.set("Cookie", cookieHeader(cookieJar));
  }

  const response = await fetch(`${baseUrl}${requestPath}`, {
    ...options,
    headers
  });
  updateCookieJar(cookieJar, response);
  return response;
}

async function assertStatus(response, expectedStatus, description) {
  if (response.status !== expectedStatus) {
    const responseText = await response.text();
    throw new Error(
      `${description}: expected ${expectedStatus}, received ${response.status}: ${responseText}`
    );
  }
}

async function runValidation() {
  applyMigrations();
  const serverProcess = spawn(
    process.execPath,
    [
      openNextScript,
      "preview",
      "--persist-to",
      validationPersistencePath,
      "--port",
      String(port),
      "--var",
      `BOOTSTRAP_SECRET:${bootstrapSecret}`,
      "--log-level",
      "error"
    ],
    {
      cwd: projectDirectory,
      stdio: ["ignore", "pipe", "pipe"],
      env: validationEnvironment
    }
  );
  const serverOutput = [];
  serverProcess.stdout.on("data", (chunk) => serverOutput.push(chunk.toString()));
  serverProcess.stderr.on("data", (chunk) => serverOutput.push(chunk.toString()));

  const cookieJar = new Map();

  try {
    await waitForServer(serverProcess, serverOutput);

    const unauthenticatedResponse = await requestJson(cookieJar, "/api/auth/session", {
      method: "GET"
    });
    await assertStatus(unauthenticatedResponse, 401, "unauthenticated session check");

    const loginPageResponse = await requestJson(cookieJar, "/login", {
      method: "GET"
    });
    await assertStatus(loginPageResponse, 200, "login page");
    const loginPageHtml = await loginPageResponse.text();
    if (!loginPageHtml.includes("Sign in") || !loginPageHtml.includes("login-email")) {
      throw new Error("login page did not render the sign-in form");
    }

    const foreignOriginResponse = await requestJson(cookieJar, "/api/auth/bootstrap", {
      method: "POST",
      headers: { Origin: "https://foreign.example" },
      body: "{}"
    });
    await assertStatus(foreignOriginResponse, 403, "foreign-origin bootstrap rejection");

    const bootstrapResponse = await requestJson(cookieJar, "/api/auth/bootstrap", {
      method: "POST",
      headers: { "x-bootstrap-secret": bootstrapSecret },
      body: JSON.stringify({
        provider: {
          email: "provider@example.test",
          password: providerPassword,
          displayName: "Provider"
        },
        seller: {
          email: "seller@example.test",
          password: sellerPassword,
          displayName: "Seller"
        }
      })
    });
    await assertStatus(bootstrapResponse, 201, "initial user bootstrap");

    const replayResponse = await requestJson(cookieJar, "/api/auth/bootstrap", {
      method: "POST",
      headers: { "x-bootstrap-secret": bootstrapSecret },
      body: JSON.stringify({})
    });
    await assertStatus(replayResponse, 409, "bootstrap replay rejection");

    const invalidLoginResponse = await requestJson(cookieJar, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "provider@example.test", password: "wrong-password" })
    });
    await assertStatus(invalidLoginResponse, 401, "invalid login rejection");

    const loginResponse = await requestJson(cookieJar, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "provider@example.test", password: providerPassword })
    });
    await assertStatus(loginResponse, 200, "valid login");

    const sessionResponse = await requestJson(cookieJar, "/api/auth/session", {
      method: "GET"
    });
    await assertStatus(sessionResponse, 200, "authenticated session check");
    const sessionBody = await sessionResponse.json();

    if (sessionBody.user?.role !== "PROVIDER") {
      throw new Error("authenticated session returned the wrong role");
    }

    const csrfToken = cookieJar.get("stock_keeper_csrf");
    if (!csrfToken) {
      throw new Error("login did not set a CSRF cookie");
    }

    const authenticatedCatalogResponse = await requestJson(cookieJar, "/catalog", {
      method: "GET"
    });
    await assertStatus(authenticatedCatalogResponse, 200, "authenticated catalog page");
    const authenticatedCatalogHtml = await authenticatedCatalogResponse.text();
    if (!authenticatedCatalogHtml.includes("Catalog")) {
      throw new Error("authenticated catalog page did not render catalog content");
    }

    const authenticatedInventoryResponse = await requestJson(cookieJar, "/inventory", {
      method: "GET"
    });
    await assertStatus(authenticatedInventoryResponse, 200, "authenticated inventory page");
    const authenticatedInventoryHtml = await authenticatedInventoryResponse.text();
    if (!authenticatedInventoryHtml.includes("Current stock")) {
      throw new Error("authenticated inventory page did not render stock content");
    }

    const csrfFailureResponse = await requestJson(cookieJar, "/api/auth/logout", {
      method: "POST"
    });
    await assertStatus(csrfFailureResponse, 403, "missing CSRF rejection");

    const logoutResponse = await requestJson(cookieJar, "/api/auth/logout", {
      method: "POST",
      headers: { "x-csrf-token": csrfToken },
      body: "{}"
    });
    await assertStatus(logoutResponse, 200, "logout");

    const postLogoutResponse = await requestJson(cookieJar, "/api/auth/session", {
      method: "GET"
    });
    await assertStatus(postLogoutResponse, 401, "revoked session rejection");

    const unauthenticatedCatalogResponse = await requestJson(cookieJar, "/catalog", {
      method: "GET"
    });
    await assertStatus(unauthenticatedCatalogResponse, 200, "unauthenticated catalog page");
    const unauthenticatedCatalogHtml = await unauthenticatedCatalogResponse.text();
    if (!unauthenticatedCatalogHtml.includes("Sign in required")) {
      throw new Error("unauthenticated catalog page exposed protected content");
    }

    const unauthenticatedInventoryResponse = await requestJson(cookieJar, "/inventory", {
      method: "GET"
    });
    await assertStatus(unauthenticatedInventoryResponse, 200, "unauthenticated inventory page");
    const unauthenticatedInventoryHtml = await unauthenticatedInventoryResponse.text();
    if (!unauthenticatedInventoryHtml.includes("Sign in required")) {
      throw new Error("unauthenticated inventory page exposed protected content");
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failedLoginResponse = await requestJson(cookieJar, "/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: "seller@example.test", password: "wrong-password" })
      });
      await assertStatus(failedLoginResponse, 401, "failed login throttling step");
    }

    const lockedLoginResponse = await requestJson(cookieJar, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "seller@example.test", password: sellerPassword })
    });
    await assertStatus(lockedLoginResponse, 401, "temporary lockout");

    const secondLoginResponse = await requestJson(cookieJar, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "provider@example.test", password: providerPassword })
    });
    await assertStatus(secondLoginResponse, 200, "second valid login");

    const secondCsrfToken = cookieJar.get("stock_keeper_csrf");
    const passwordChangeResponse = await requestJson(cookieJar, "/api/auth/password", {
      method: "POST",
      headers: { "x-csrf-token": secondCsrfToken },
      body: JSON.stringify({
        currentPassword: providerPassword,
        newPassword: "provider-new-validation-password"
      })
    });
    await assertStatus(passwordChangeResponse, 200, "password change");

    const revokedAfterPasswordChange = await requestJson(cookieJar, "/api/auth/session", {
      method: "GET"
    });
    await assertStatus(revokedAfterPasswordChange, 401, "session revocation after password change");

    const newPasswordLoginResponse = await requestJson(cookieJar, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "provider@example.test",
        password: "provider-new-validation-password"
      })
    });
    await assertStatus(newPasswordLoginResponse, 200, "login with changed password");

    console.log("Local authentication validation passed");
  } finally {
    stopServerProcess(serverProcess);
  }
}

runValidation().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
