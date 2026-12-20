/** Oprava 1.20.23 (Jiří 20. 12. 2026): agentní token Sofie
 * admin:write zakládá projekt prepared s vypnutými přepínači
 * a publikuje kartu rozcestníku; mazání dál nejde. */
import test from "node:test";
import assert from "node:assert/strict";
import { createApp, VERSION } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";

const PW = "testovaci-heslo-agent-projekty-1";
async function req(base, path, { method = "GET", body, cookie, csrf, bearer, headers = {} } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { status: res.status, json };
}

test("agent admin:write založí prepared projekt a publikuje kartu", async () => {
  const app = createApp({ dbPath: ":memory:", cookieSecure: false, statusBaseUrl: "http://127.0.0.1:9" });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    assert.equal(VERSION, "1.20.23");
    await createOrResetAdminUser(app.db, "super@tatovacesta.cz", PW, { scryptParams: { N: 4096 } });
    const login = await req(base, "/v1/admin/login", {
      method: "POST", body: { email: "super@tatovacesta.cz", password: PW },
    });
    assert.equal(login.status, 200);
    const superAuth = { cookie: login.json.cookie ?? undefined, csrf: login.json.csrfToken };
    // cookie z hlavičky
    const raw = await fetch(`${base}/v1/admin/login`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "super@tatovacesta.cz", password: PW }),
    });
    const rawJson = await raw.json();
    superAuth.cookie = raw.headers.get("set-cookie")?.split(";")[0];
    superAuth.csrf = rawJson.csrfToken;
    const tokenRes = await req(base, "/v1/admin/agent-tokens", {
      method: "POST", ...superAuth,
      body: { name: "sofie", subjectType: "agent", scopes: ["control:read", "admin:write"], projectIds: ["BEZPECNE_SE_SAMEM"] },
    });
    assert.equal(tokenRes.status, 201, JSON.stringify(tokenRes.json));
    const token = tokenRes.json.agentTokenValue;
    const created = await req(base, "/v1/agent/admin/projects", {
      method: "POST", bearer: token,
      headers: { "idempotency-key": "agent-projekty-1223-a" },
      body: {
        productId: "PRVNI_POMOC_SE_SAMEM", name: "První pomoc se Samem",
        features: [
          { key: "volnyAiHovor", name: "Volný AI hovor", sensitive: true, defaultEnabled: true },
          { key: "krizovaKartaSdileni", name: "Sdílení krizové karty", sensitive: true, defaultEnabled: true },
        ],
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    assert.equal(created.json.product.status, "prepared");
    assert.ok(created.json.product.features.every((f) => f.enabled === false));
    const slug = created.json.directoryEntry.slug;
    const publish = await req(base, `/v1/agent/admin/project-directory/${slug}`, {
      method: "PATCH", bearer: token,
      headers: { "idempotency-key": "agent-projekty-1223-b" },
      body: { visibility: "public", url: "https://pomoc.tatovacesta.cz/", badge: "new" },
    });
    assert.equal(publish.status, 200, JSON.stringify(publish.json));
    assert.equal(publish.json.entry.visibility, "public");
    const del = await req(base, `/v1/agent/admin/project-directory/${slug}`, {
      method: "DELETE", bearer: token,
      headers: { "idempotency-key": "agent-projekty-1223-c" },
      body: { confirm: true },
    });
    assert.equal(del.status, 403);
  } finally { await app.close(); }
});
