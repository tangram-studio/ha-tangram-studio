// Sets up a fresh Home Assistant for the checks in CI (.github/workflows/ci.yaml, job `ha`): waits
// for it, onboards it with a user made up here, adds Tangram Studio, and writes that user to
// dev/config/.dev-login for dev/login.mjs. Only for a throwaway instance: never run it against
// dev Home Assistant, which is onboarded already, or any other.
//
//   HA_URL=http://127.0.0.1:8123 node dev/ci-setup.mjs
import { randomBytes } from "node:crypto";
import { access, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DEV = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.HA_URL ?? "http://127.0.0.1:8123";
const client_id = `${BASE}/`;

// An instance with a login already is not a fresh one.
const LOGIN = join(DEV, "config/.dev-login");
if (
  await access(LOGIN).then(
    () => true,
    () => false,
  )
) {
  console.error(`${LOGIN} exists: this is not a fresh Home Assistant, so nothing is done`);
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function call(path, { body, token, form } = {}) {
  const response = await fetch(BASE + path, {
    method: body === undefined && !form ? "GET" : "POST",
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(form
        ? { "Content-Type": "application/x-www-form-urlencoded" }
        : body !== undefined && { "Content-Type": "application/json" }),
    },
    body: form ? new URLSearchParams(form) : body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${path}: ${response.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : undefined;
}

// Home Assistant answers onboarding once it has started; the first start can take minutes.
for (let waited = 0; ; waited += 5) {
  try {
    await call("/api/onboarding");
    break;
  } catch (error) {
    if (waited >= 600)
      throw new Error(`Home Assistant did not start: ${error.message}`, { cause: error });
    await sleep(5000);
  }
}

const username = "ci";
const password = randomBytes(18).toString("base64url");
const { auth_code } = await call("/api/onboarding/users", {
  body: { client_id, name: "CI", username, password, language: "en" },
});
const { access_token: token } = await call("/auth/token", {
  form: { grant_type: "authorization_code", code: auth_code, client_id },
});
await call("/api/onboarding/core_config", { body: {}, token });
await call("/api/onboarding/analytics", { body: {}, token });
await call("/api/onboarding/integration", { body: { client_id, redirect_uri: client_id }, token });

// Tangram Studio's set-up has one step with nothing to fill in.
const flow = await call("/api/config/config_entries/flow", {
  body: { handler: "tangram_studio" },
  token,
});
const done = await call(`/api/config/config_entries/flow/${flow.flow_id}`, { body: {}, token });
if (done.type !== "create_entry") throw new Error(`Tangram Studio was not added: ${done.type}`);

await writeFile(LOGIN, `username=${username}\npassword=${password}\n`, {
  mode: 0o600,
});
console.log("Home Assistant onboarded, Tangram Studio added");
