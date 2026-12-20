/** Plná administrativní práva Sofie 1.20.14 (Jiří 17. 12.
 * 2026 08:06): scope admin:write jen pro agentní subjekt,
 * zrcadlo admin API, citlivý přepínač jen se schválením
 * v Controlu, idempotence, redakce hodnot klíčů. */
import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";

const SUPER = "super-admin1214@tatovacesta.cz";
const PW = "testovaci-heslo-1214-1";
const SAM = "BEZPECNE_SE_SAMEM";

async function start() {
  const app = createApp({ dbPath: ":memory:" });
  await createOrResetAdminUser(app.db, SUPER, PW,
    { scryptParams: { N: 4096 } });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  return { app, base: `http://127.0.0.1:${app.server.address().port}` };
}
async function req(base, path, { method = "GET", body, cookie, csrf,
  bearer, headers = {} } = {}) {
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
  try { json = JSON.parse(text); } catch { /* HTML */ }
  return { status: res.status, json, text };
}
async function login(base) {
  const res = await fetch(`${base}/v1/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: SUPER, password: PW }),
  });
  const json = await res.json();
  const cookie = res.headers.get("set-cookie")?.split(";")[0];
  return { cookie, csrf: json.csrfToken };
}
const close = (app) => new Promise((r) => app.server.close(r));
let seq = 0;
const idem = () => ({ "idempotency-key": `test-idem-${++seq}-1214` });

async function makeToken(base, s, scopes, extra = {}) {
  const r = await req(base, "/v1/admin/agent-tokens", {
    method: "POST", ...s,
    body: { name: "sofie", subjectType: "agent", scopes,
      allProjects: true, ...extra },
  });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return r.json;
}

test("admin:write jen agent; dobrovolník scope nedostane", async () => {
  const { app, base } = await start();
  try {
    const s = await login(base);
    const bad = await req(base, "/v1/admin/agent-tokens", {
      method: "POST", ...s,
      body: { name: "dobro", subjectType: "volunteer",
        subjectId: "42", subjectEmail: "d@example.cz",
        scopes: ["admin:write"], projectIds: [SAM] },
    });
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error, "volunteer_admin_write_forbidden");
    const tok = await makeToken(base, s,
      ["control:read", "admin:write"]);
    assert.ok(tok.agentTokenValue?.startsWith("syn_agent_"));
    const me = await req(base, "/v1/agent/me", { bearer: tok.agentTokenValue });
    assert.equal(me.json.adminWrite, true);
    assert.equal(me.json.writeEnabled, true);
  } finally { await close(app); }
});

test("admin zápis přepínače, idempotence a audit aktéra", async () => {
  const { app, base } = await start();
  try {
    const s = await login(base);
    const tok = await makeToken(base, s, ["control:read", "admin:write"]);
    const path = `/v1/agent/admin/products/${SAM}/features/sync`;
    const noKey = await req(base, path, {
      method: "POST", bearer: tok.agentTokenValue, body: { enabled: false },
    });
    assert.equal(noKey.status, 400);
    assert.equal(noKey.json.error, "idempotency_key_required");
    const h = idem();
    const r1 = await req(base, path, {
      method: "POST", bearer: tok.agentTokenValue, headers: h,
      body: { enabled: false },
    });
    assert.equal(r1.status, 200, JSON.stringify(r1.json));
    assert.equal(r1.json.features.sync, false);
    const r2 = await req(base, path, {
      method: "POST", bearer: tok.agentTokenValue, headers: h,
      body: { enabled: false },
    });
    assert.equal(r2.status, 200);
    assert.equal(r2.json.feature.version, r1.json.feature.version);
    const conflict = await req(base, path, {
      method: "POST", bearer: tok.agentTokenValue, headers: h,
      body: { enabled: true },
    });
    assert.equal(conflict.status, 409);
    const audit = app.db.prepare(
      "SELECT detail_json FROM audit WHERE action='agent_admin_write'",
    ).all();
    assert.ok(audit.some((a) => a.detail_json.includes("agent:sofie")));
    const toggled = app.db.prepare(
      "SELECT detail_json FROM audit WHERE action='feature_toggled'",
    ).all();
    assert.ok(toggled.some((a) => a.detail_json.includes("agent:sofie")));
  } finally { await close(app); }
});

test("citlivý přepínač jen se schválením v Controlu", async () => {
  const { app, base } = await start();
  try {
    const s = await login(base);
    const tok = await makeToken(base, s, ["control:read", "admin:write"]);
    const path = `/v1/agent/admin/products/${SAM}/features/freeCall`;
    const denied = await req(base, path, {
      method: "POST", bearer: tok.agentTokenValue, headers: idem(),
      body: { enabled: true, confirm: true, jiriApproved: true },
    });
    assert.equal(denied.status, 403);
    assert.equal(app.db.prepare(
      "SELECT enabled FROM features WHERE product_id=? AND key='freeCall'",
    ).get(SAM).enabled, 0);
    const appr = await req(base, "/v1/admin/agent-approvals", {
      method: "POST", ...s,
      body: { tokenId: tok.agentToken.id,
        action: "features.sensitive_toggle", productId: SAM,
        expiresHours: 1, confirm: true },
    });
    assert.equal(appr.status, 201, JSON.stringify(appr.json));
    const ok = await req(base, path, {
      method: "POST", bearer: tok.agentTokenValue,
      headers: { ...idem(),
        "x-agent-approval-id": String(appr.json.approval.id) },
      body: { enabled: true },
    });
    assert.equal(ok.status, 200, JSON.stringify(ok.json));
    assert.equal(ok.json.features.freeCall, true);
    // Schválení je jednorázové.
    const again = await req(base, path, {
      method: "POST", bearer: tok.agentTokenValue,
      headers: { ...idem(),
        "x-agent-approval-id": String(appr.json.approval.id) },
      body: { enabled: false },
    });
    assert.equal(again.status, 403);
  } finally { await close(app); }
});

test("bez admin:write zápis nejde; účet a export zakázané", async () => {
  const { app, base } = await start();
  try {
    const s = await login(base);
    const read = await makeToken(base, s, ["control:read"]);
    const denied = await req(base,
      `/v1/agent/admin/products/${SAM}/features/sync`, {
        method: "POST", bearer: read.agentTokenValue, headers: idem(),
        body: { enabled: false },
      });
    assert.equal(denied.status, 403);
    // 1.20.20: druhý aktivní token „sofie“ nejde vytvořit
    // (unikátnost názvů), proto jiný název agenta.
    const tok = await makeToken(base, s, ["control:read", "admin:write"],
      { name: "pomocnik" });
    for (const p of ["/v1/agent/admin/account/password",
      "/v1/agent/admin/audit.csv"]) {
      const r = await req(base, p, {
        method: "POST", bearer: tok.agentTokenValue, headers: idem(), body: {},
      });
      assert.equal(r.status, 403, p);
    }
  } finally { await close(app); }
});

test("správa klíčů a tokenů bez vrácení hodnoty", async () => {
  const { app, base } = await start();
  try {
    const s = await login(base);
    const tok = await makeToken(base, s, ["control:read", "admin:write"]);
    const key = await req(base,
      `/v1/agent/admin/projects/${SAM}/api-keys`, {
        method: "POST", bearer: tok.agentTokenValue, headers: idem(),
        body: { name: "test", environment: "production",
          scopes: ["heartbeat"] },
      });
    assert.ok([200, 201].includes(key.status), JSON.stringify(key.json));
    assert.ok(!/syn_(prod|test)_[A-Za-z0-9_-]{8,}/.test(key.text),
      "hodnota API klíče se nesmí vrátit");
    // 1.20.20 bezpečnostní oprava: správa tokenů přes
    // zrcadlo je hard_deny (dřív šla, perzistence
    // oprávnění); hodnota se nevrací ani při zamítnutí.
    const created = await req(base, "/v1/agent/admin/agent-tokens", {
      method: "POST", bearer: tok.agentTokenValue, headers: idem(),
      body: { name: "druhy", subjectType: "agent",
        scopes: ["control:read"], allProjects: true },
    });
    assert.equal(created.status, 403, JSON.stringify(created.json));
    assert.equal(created.json.rule, "hard_deny");
    assert.ok(!/syn_agent_[A-Za-z0-9_-]{8,}/.test(created.text),
      "hodnota tokenu se nesmí vrátit");
    const projects = await req(base, "/v1/agent/admin/projects/" + SAM,
      { bearer: tok.agentTokenValue });
    assert.equal(projects.status, 200);
  } finally { await close(app); }
});

test("Provoz: interní kontroly bez veřejného statusu", async () => {
  const { createServer } = await import("node:http");
  const backend = createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ version: "1.20.9",
      release: { version: "1.20.9" },
      apk: { available: true, version: "1.20.5" } }));
  });
  await new Promise((r) => backend.listen(0, "127.0.0.1", r));
  const app = createApp({ dbPath: ":memory:",
    samBackendUrl: `http://127.0.0.1:${backend.address().port}`,
    samVolunteerToken: "test-token-1214",
    // Veřejný status nedostupný (hairpin): interní kontroly
    // musí stačit pro web/app/api/apk/control.
    statusBaseUrl: "http://127.0.0.1:1", statusTimeoutMs: 500 });
  await createOrResetAdminUser(app.db, SUPER, PW,
    { scryptParams: { N: 4096 } });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const s = await login(base);
    const ops = await req(base, "/v1/admin/operations", s);
    assert.equal(ops.status, 200);
    const byId = Object.fromEntries(
      ops.json.services.map((x) => [x.id, x]));
    for (const id of ["web", "app", "api", "apk", "control"]) {
      assert.equal(byId[id].state, "ok", `${id}: ${JSON.stringify(byId[id])}`);
    }
    assert.equal(byId.control.version, "1.20.23");
    assert.equal(byId.api.version, "1.20.9");
    // Pošta bez interní adresy poctivě neověřená.
    assert.equal(byId.mail.state, "unknown");
  } finally {
    await close(app);
    await new Promise((r) => backend.close(r));
  }
});
