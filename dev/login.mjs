// Logs in to the dev Home Assistant with dev/config/.dev-login (username and password lines) and
// gives the tokens the frontend keeps in localStorage.hassTokens. For the scripts in dev/.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DEV = dirname(fileURLToPath(import.meta.url));
export const BASE = process.env.HA_URL ?? "http://127.0.0.1:8123";

export async function login() {
  const text = await readFile(join(DEV, "config/.dev-login"), "utf8");
  const fields = Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => {
        const at = line.search(/[=:]/);
        return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
      }),
  );
  const client_id = `${BASE}/`;
  const post = (path, body) =>
    fetch(BASE + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => r.json());
  const flow = await post("/auth/login_flow", {
    client_id,
    handler: ["homeassistant", null],
    redirect_uri: client_id,
  });
  const done = await post(`/auth/login_flow/${flow.flow_id}`, {
    client_id,
    username: fields.username,
    password: fields.password,
  });
  if (done.type !== "create_entry") throw new Error(`Login failed: ${done.type}`);
  const tokens = await fetch(`${BASE}/auth/token`, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "authorization_code", code: done.result, client_id }),
  }).then((r) => r.json());
  return {
    ...tokens,
    hassUrl: BASE,
    clientId: client_id,
    expires: Date.now() + tokens.expires_in * 1000,
  };
}

/**
 * For a context's init script: the instance's global tangram theme does not apply, so pictures
 * show the defaults whatever theme the instance was last given.
 */
export function withoutGlobalTheme() {
  new MutationObserver(() => {
    const sheet = document.getElementById("tangram-studio-theme");
    if (sheet && sheet.media !== "not all") sheet.media = "not all";
  }).observe(document, { childList: true, subtree: true });
}
