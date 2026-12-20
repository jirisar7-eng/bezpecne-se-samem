/** Onboarding dobrovolníků ke konektoru 1.20.15 + veřejná
 * stránka /muse (Jiří 17. 12. 2026): admin schválení,
 * samoobslužné vydání/rotace/zneplatnění, fail-closed,
 * audit bez tajemství, manifest a archiv se SHA.
 * Testovací hodnoty nejsou skutečné. */
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createApp, VERSION } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";
import { setAdminProjectAccess } from "../src/project-admin.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";
import { VOLUNTEER_HTML } from "../src/volunteer.mjs";
import { agentTokenHash } from "../src/agent-tokens.mjs";
import { volunteerPresetScopes } from "../src/agent-onboarding.mjs";
import { MUSE_COPY_COMMAND } from "../src/muse-page.mjs";

const SUPER = "super-onboarding@tatovacesta.cz";
const LIMITED = "omezeny-onboarding@tatovacesta.cz";
const PW = "testovaci-heslo-onboarding-1";
const FAST = { N: 4096 };
const SAM = "BEZPECNE_SE_SAMEM";
const MAT = "MATEMATIKA_SE_SAMEM";
const SERVICE = "test-volunteer-service-token-0123456789";
const MOD_PERMS = ["dashboard.read", "tickets.read", "content.read",
  "profile.read"];
const VOL_PERMS = ["dashboard.read", "profile.read"];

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
  try { json = JSON.parse(text); } catch { /* HTML/binární */ }
  return { status: res.status, json, text, headers: res.headers };
}
async function loginAdmin(base, email) {
  const res = await fetch(`${base}/v1/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json,
    cookie: (res.headers.get("set-cookie") || "").split(";")[0],
    csrf: json?.csrfToken };
}
const admin = (s) => ({ cookie: s.cookie, csrf: s.csrf });

function mockSam(state) {
  const users = {
    42: { userId: 42, email: "dobro@example.cz", role: "moderator",
      permissions: MOD_PERMS },
    43: { userId: 43, email: "jiny@example.cz", role: "volunteer",
      permissions: VOL_PERMS },
  };
  return createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const send = (status, obj) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      if (state.revoked) {
        return send(403, { ok: false, code: "access_revoked",
          error: "Role, e-smlouva nebo školení už neplatí." });
      }
      if (req.url === "/api/volunteer-admin/control-login") {
        const body = raw ? JSON.parse(raw) : {};
        const user = Object.values(users)
          .find((u) => u.email === body.email);
        if (!user || body.password !== "heslo-dobrovolnika-1") {
          return send(401, { ok: false, code: "invalid_credentials" });
        }
        return send(200, { ok: true, ...user, badge: user.role });
      }
      if (req.url === "/api/volunteer-admin/me") {
        const user = users[req.headers["x-volunteer-user-id"]];
        if (!user) return send(404, { ok: false, code: "not_found" });
        const perms = state.perms42 && user.userId === 42
          ? state.perms42 : user.permissions;
        return send(200, { ok: true, ...user, permissions: perms });
      }
      if (req.url === "/api/volunteer-admin/tickets") {
        return send(200, { ok: true, tickets: [{
          id: 7, name: "Osoba", email: "osoba@example.cz",
          category: "dotaz", message: "Tělo zprávy", status: "new",
          assignedTo: null, createdAt: "2026-12-17T10:00:00.000Z",
        }] });
      }
      if (req.url === "/api/volunteer-admin/content") {
        return send(200, { ok: true, content: [{
          id: 3, title: "Článek", status: "draft", channel: "web",
          kind: "article", lang: "cs", body: "dlouhý text",
          updatedAt: "2026-12-17T10:00:00.000Z",
        }] });
      }
      return send(404, { ok: false, error: "not_found" });
    });
  });
}

async function fixture() {
  const state = { revoked: false, perms42: null };
  const backend = mockSam(state);
  await new Promise((r) => backend.listen(0, "127.0.0.1", r));
  const app = createApp({
    dbPath: ":memory:",
    samBackendUrl: `http://127.0.0.1:${backend.address().port}`,
    samVolunteerToken: SERVICE,
    statusBaseUrl: "http://127.0.0.1:9",
    cookieSecure: false,
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  await createOrResetAdminUser(app.db, SUPER, PW, { scryptParams: FAST });
  const limitedUser = await createOrResetAdminUser(
    app.db, LIMITED, PW, { scryptParams: FAST });
  setAdminProjectAccess(app.db, limitedUser.id, "restricted", [MAT],
    "test");
  return {
    app, base, backend, state,
    sup: await loginAdmin(base, SUPER),
    limited: await loginAdmin(base, LIMITED),
    async volunteer(email = "dobro@example.cz") {
      const res = await fetch(`${base}/v1/volunteer/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password: "heslo-dobrovolnika-1" }),
      });
      const json = await res.json().catch(() => null);
      assert.equal(res.status, 200, JSON.stringify(json));
      return {
        cookie: (res.headers.get("set-cookie") || "").split(";")[0],
        csrf: json.csrfToken,
      };
    },
    async cleanup() {
      await new Promise((r) => app.server.close(r));
      await new Promise((r) => backend.close(r));
    },
  };
}
const approve = (f, body = {}) => req(f.base, "/v1/admin/agent-onboarding", {
  method: "POST", ...admin(f.sup),
  body: { confirm: true, subjectId: "42",
    subjectEmail: "dobro@example.cz", ...body },
});
const issue = (f, vol, body = {}) =>
  req(f.base, "/v1/volunteer/connector/token", {
    method: "POST", cookie: vol.cookie, csrf: vol.csrf, body,
  });

test("preset scopes se odvozuje z RBAC oprávnění, ne z názvu role", () => {
  assert.deepEqual(volunteerPresetScopes(MOD_PERMS),
    ["control:read", "support:read", "content:read", "help:read",
     "messages:read", "messages:write"]);
  assert.deepEqual(volunteerPresetScopes(VOL_PERMS),
    ["control:read", "help:read", "messages:read", "messages:write"]);
  assert.deepEqual(volunteerPresetScopes([]), []);
  assert.deepEqual(volunteerPresetScopes(null), []);
});

test("schválení: jen neomezený admin session, preset, zúžení, zákazy", async () => {
  const f = await fixture();
  try {
    assert.equal(VERSION, "1.20.23");
    // Omezený admin ani nepřihlášený neschvaluje.
    assert.equal((await req(f.base, "/v1/admin/agent-onboarding", {
      method: "POST", ...admin(f.limited),
      body: { confirm: true, subjectId: "42",
        subjectEmail: "dobro@example.cz" },
    })).status, 403);
    assert.equal((await req(f.base, "/v1/admin/agent-onboarding"))
      .status, 401);
    // Agentní token Sofie s admin:write onboarding neschválí.
    const sofie = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...admin(f.sup),
      body: { name: "sofie", scopes: ["admin:write"],
        projectIds: [SAM] },
    });
    assert.equal(sofie.status, 201, sofie.text);
    const viaAgent = await req(f.base,
      "/v1/agent/admin/agent-onboarding", {
        method: "POST", bearer: sofie.json.agentTokenValue,
        headers: { "idempotency-key": "onboarding-test-1" },
        body: { confirm: true, subjectId: "42",
          subjectEmail: "dobro@example.cz" },
      });
    assert.equal(viaAgent.status, 403, viaAgent.text);
    // Překlep v e-mailu / cizí účet upstream neověří.
    assert.equal((await approve(f, { subjectEmail: "jiny@example.cz" }))
      .status, 400);
    // Zakázané scopes, nad preset, jiný projekt, all-projects.
    for (const body of [
      { maxScopes: ["licences:read"] },
      { maxScopes: ["admin:write"] },
      { maxScopes: ["audit:read"] },
      { maxScopes: ["control:read"], productId: MAT },
      { maxScopes: ["control:read"], allProjects: true },
      { maxTokenDays: 0 },
      { approvalDays: 9999 },
    ]) {
      const r = await approve(f, body);
      assert.ok(r.status === 400 || r.status === 403,
        `${JSON.stringify(body)} -> ${r.status} ${r.text}`);
    }
    // Bez potvrzení ne.
    assert.equal((await req(f.base, "/v1/admin/agent-onboarding", {
      method: "POST", ...admin(f.sup),
      body: { subjectId: "42", subjectEmail: "dobro@example.cz" },
    })).status, 409);
    // Celý preset moderátora (bez audit:read, bez licences).
    const created = await approve(f);
    assert.equal(created.status, 201, created.text);
    assert.deepEqual(created.json.approval.maxScopes,
      ["control:read", "support:read", "content:read", "help:read",
       "messages:read", "messages:write"]);
    assert.equal(created.json.approval.projectId, SAM);
    assert.equal(created.json.approval.maxTokenDays, 90);
    assert.equal(created.json.approval.status, "active");
    // Zúžení pro druhého dobrovolníka.
    const narrowed = await approve(f, {
      subjectId: "43", subjectEmail: "jiny@example.cz",
      maxScopes: ["help:read"], maxTokenDays: 30, approvalDays: 7,
    });
    assert.equal(narrowed.status, 201, narrowed.text);
    assert.deepEqual(narrowed.json.approval.maxScopes, ["help:read"]);
    // UI sekce existují.
    assert.ok(ADMIN_HTML.includes("Onboarding dobrovolníků ke konektoru"));
    assert.ok(VOLUNTEER_HTML.includes("Můj Muse konektor"));
    const audit = f.app.db.prepare(
      "SELECT detail_json FROM audit WHERE action LIKE 'agent_onboarding%'",
    ).all();
    assert.ok(audit.length >= 3);
    assert.ok(!JSON.stringify(audit).includes("syn_agent_"));
  } finally { await f.cleanup(); }
});

test("E2E: schválení → vydání → whoami → čtení → zamítnutí → rotace → zneplatnění", async () => {
  const f = await fixture();
  try {
    await approve(f);
    const vol = await f.volunteer();
    const status = await req(f.base, "/v1/volunteer/connector",
      { cookie: vol.cookie });
    assert.equal(status.status, 200, status.text);
    assert.equal(status.json.approval.status, "active");
    assert.equal(status.json.agentToken, null);
    assert.equal(status.json.messageOptIn, false);
    // Vydání bez opt-inu: scopes schránky se do tokenu nedostanou.
    const issued = await issue(f, vol);
    assert.equal(issued.status, 201, issued.text);
    const token1 = issued.json.agentTokenValue;
    assert.match(token1, /^syn_agent_/);
    assert.ok(!issued.json.agentToken.scopes
      .some((s) => s.startsWith("messages:")));
    const row = f.app.db.prepare(
      "SELECT * FROM agent_tokens WHERE id = ?",
    ).get(issued.json.agentToken.id);
    assert.equal(row.token_hash, agentTokenHash(token1));
    assert.equal(row.self_service, 1);
    assert.ok(!JSON.stringify(row).includes(token1));
    // Admin vidí jen metadata, hodnotu nikdy.
    const adminList = await req(f.base, "/v1/admin/agent-onboarding",
      admin(f.sup));
    assert.equal(adminList.status, 200);
    assert.ok(!adminList.text.includes(token1));
    assert.equal(adminList.json.approvals[0].tokens[0].prefix,
      issued.json.agentToken.prefix);
    // whoami + čtení podle role (metadata ticketů bez těla/kontaktu).
    const me = await req(f.base, "/v1/agent/me", { bearer: token1 });
    assert.equal(me.status, 200, me.text);
    assert.equal(me.json.role, "moderator");
    assert.equal(me.json.email, "dobro@example.cz");
    assert.deepEqual(me.json.projectIds, [SAM]);
    const tickets = await req(f.base,
      `/v1/agent/projects/${SAM}/support/tickets`, { bearer: token1 });
    assert.equal(tickets.status, 200, tickets.text);
    assert.ok(!tickets.text.includes("Tělo zprávy"));
    assert.ok(!tickets.text.includes("osoba@example.cz"));
    // Mimo roli/scope/projekt: audit, licence, jiný projekt, přepínače.
    for (const path of ["/v1/agent/audit",
      `/v1/agent/projects/${SAM}/licences/summary`,
      `/v1/agent/projects/${MAT}`,
      `/v1/agent/projects/${SAM}/features`]) {
      const r = await req(f.base, path, { bearer: token1 });
      assert.equal(r.status, 403, `${path} -> ${r.status} ${r.text}`);
    }
    // Druhý aktivní samoobslužný token nejde.
    assert.equal((await issue(f, vol)).status, 409);
    // Opt-in si zapne sám, rotace pak smí nést scopes schránky;
    // starý token rotace zneplatní okamžitě.
    const optin = await req(f.base, "/v1/volunteer/connector/opt-in", {
      method: "POST", cookie: vol.cookie, csrf: vol.csrf,
      body: { optedIn: true, confirm: true },
    });
    assert.equal(optin.status, 200, optin.text);
    const rotated = await req(f.base,
      "/v1/volunteer/connector/token/rotate", {
        method: "POST", cookie: vol.cookie, csrf: vol.csrf,
        body: { scopes: ["control:read", "help:read",
          "messages:read", "messages:write"] },
      });
    assert.equal(rotated.status, 201, rotated.text);
    const token2 = rotated.json.agentTokenValue;
    assert.notEqual(token2, token1);
    assert.equal((await req(f.base, "/v1/agent/me",
      { bearer: token1 })).status, 401);
    const me2 = await req(f.base, "/v1/agent/me", { bearer: token2 });
    assert.equal(me2.status, 200);
    assert.ok(me2.json.scopes.includes("messages:write"));
    // Zneplatnění vlastním účtem platí okamžitě.
    const revoked = await req(f.base,
      "/v1/volunteer/connector/token/revoke", {
        method: "POST", cookie: vol.cookie, csrf: vol.csrf,
        body: { confirm: true },
      });
    assert.equal(revoked.status, 200, revoked.text);
    assert.equal((await req(f.base, "/v1/agent/me",
      { bearer: token2 })).status, 401);
    // Audit celého toku bez hodnot tokenů.
    const audit = f.app.db.prepare(
      "SELECT action, detail_json FROM audit WHERE action LIKE 'agent_onboarding%' OR action = 'agent_message_optin_updated'",
    ).all();
    const actions = audit.map((a) => a.action);
    for (const expected of ["agent_onboarding_approved",
      "agent_onboarding_token_issued", "agent_onboarding_token_rotated",
      "agent_onboarding_token_revoked"]) {
      assert.ok(actions.includes(expected), expected);
    }
    assert.ok(!JSON.stringify(audit).includes(token1));
    assert.ok(!JSON.stringify(audit).includes(token2));
  } finally { await f.cleanup(); }
});

test("fail-closed: podvržené požadavky, prošlé/zneplatněné schválení, ztráta role", async () => {
  const f = await fixture();
  try {
    const vol = await f.volunteer();
    // Bez schválení se nevydá.
    assert.equal((await issue(f, vol)).status, 403);
    // Bez session / bez CSRF se nevydá.
    assert.equal((await req(f.base, "/v1/volunteer/connector/token",
      { method: "POST", body: {} })).status, 401);
    await approve(f, { maxTokenDays: 30 });
    assert.equal((await req(f.base, "/v1/volunteer/connector/token", {
      method: "POST", cookie: vol.cookie, body: {},
    })).status, 403);
    // Podvržené hranice.
    for (const body of [
      { scopes: ["audit:read"] },
      { scopes: ["licences:read"] },
      { scopes: ["admin:write"] },
      { scopes: ["messages:read"] },
      { scopes: ["control:read"], allProjects: true },
      { scopes: ["control:read"], projectIds: [MAT] },
      { scopes: ["control:read"], subjectId: "43" },
      { scopes: ["control:read"], subjectEmail: "jiny@example.cz" },
      { scopes: ["control:read"], expiresDays: 31 },
      { scopes: [] },
    ]) {
      const r = await issue(f, vol, body);
      assert.ok([400, 403].includes(r.status),
        `${JSON.stringify(body)} -> ${r.status} ${r.text}`);
    }
    assert.equal(f.app.db.prepare(
      "SELECT COUNT(*) AS c FROM agent_tokens WHERE self_service = 1",
    ).get().c, 0);
    const denied = f.app.db.prepare(
      "SELECT COUNT(*) AS c FROM audit WHERE action = 'agent_onboarding_denied'",
    ).get().c;
    assert.ok(denied >= 8, `denied=${denied}`);
    // Platné vydání, pak zneplatnění schválení token okamžitě zabije.
    const issued = await issue(f, vol, { scopes: ["control:read"] });
    assert.equal(issued.status, 201, issued.text);
    const token = issued.json.agentTokenValue;
    assert.equal((await req(f.base, "/v1/agent/me",
      { bearer: token })).status, 200);
    const list = await req(f.base, "/v1/admin/agent-onboarding",
      admin(f.sup));
    const approvalId = list.json.approvals[0].id;
    const revoke = await req(f.base,
      `/v1/admin/agent-onboarding/${approvalId}/revoke`, {
        method: "POST", ...admin(f.sup), body: { confirm: true },
      });
    assert.equal(revoke.status, 200, revoke.text);
    assert.equal(revoke.json.approval.status, "revoked");
    assert.equal((await req(f.base, "/v1/agent/me",
      { bearer: token })).status, 401);
    assert.equal((await issue(f, vol)).status, 403);
    // Prošlé schválení: vydání ani rotace ne.
    await approve(f);
    f.app.db.prepare(
      `UPDATE agent_onboarding_approvals
          SET expires_at = '2020-01-01T00:00:00.000Z'
        WHERE revoked_at IS NULL`,
    ).run();
    assert.equal((await issue(f, vol)).status, 403);
    // Ztráta role/smlouvy/školení upstream: existující token
    // i samoobslužná stránka fail-closed.
    f.app.db.prepare(
      `UPDATE agent_onboarding_approvals
          SET expires_at = '2999-01-01T00:00:00.000Z'
        WHERE revoked_at IS NULL`,
    ).run();
    const issued2 = await issue(f, vol, { scopes: ["control:read"] });
    assert.equal(issued2.status, 201, issued2.text);
    f.state.revoked = true;
    assert.equal((await req(f.base, "/v1/agent/me",
      { bearer: issued2.json.agentTokenValue })).status, 403);
    assert.equal((await req(f.base, "/v1/volunteer/connector",
      { cookie: vol.cookie })).status, 403);
    f.state.revoked = false;
    // Zúžení RBAC po schválení zužuje efektivní maximum.
    f.state.perms42 = VOL_PERMS;
    const vol2 = await f.volunteer();
    const status = await req(f.base, "/v1/volunteer/connector",
      { cookie: vol2.cookie });
    assert.deepEqual(status.json.effectiveMaxScopes,
      ["control:read", "help:read", "messages:read", "messages:write"]);
    const rotate = await req(f.base,
      "/v1/volunteer/connector/token/rotate", {
        method: "POST", cookie: vol2.cookie, csrf: vol2.csrf,
        body: { scopes: ["support:read"] },
      });
    assert.equal(rotate.status, 403);
  } finally { await f.cleanup(); }
});

test("/muse: stránka, manifest, archiv SHA, hlavičky, jen GET, bez úniku dat", async () => {
  const f = await fixture();
  try {
    const page = await req(f.base, "/muse");
    assert.equal(page.status, 200);
    assert.ok(page.text.includes(MUSE_COPY_COMMAND));
    assert.ok(page.text.includes("noindex"));
    assert.ok(page.text.includes("Můj Muse konektor"));
    assert.ok(!/syn_agent_[A-Za-z0-9_-]{8,}/.test(page.text));
    assert.ok(!page.text.includes("dobro@example.cz"));
    assert.ok(!/<script[^>]+src=/.test(page.text));
    assert.equal(page.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(page.headers.get("x-content-type-options"), "nosniff");
    assert.equal(page.headers.get("referrer-policy"), "no-referrer");
    assert.match(page.headers.get("content-security-policy"),
      /default-src 'none'/);
    assert.equal(page.headers.get("set-cookie"), null);
    // Manifest sedí verzí i SHA s přibaleným archivem.
    const archiveBytes = readFileSync(new URL(
      "../public/muse/synthesis-control-connector-volunteer.tar.gz",
      import.meta.url));
    const sha = createHash("sha256").update(archiveBytes).digest("hex");
    const manifest = await req(f.base, "/muse/connector.json");
    assert.equal(manifest.status, 200, manifest.text);
    assert.equal(manifest.json.provider, "synthesis-control");
    assert.equal(manifest.json.host, "control.tatovacesta.cz");
    assert.equal(manifest.json.auth.type, "api_key");
    assert.equal(manifest.json.auth.scheme, "bearer_header");
    assert.equal(manifest.json.connector.minControlVersion, "1.20.15");
    assert.equal(manifest.json.connector.version, VERSION);
    assert.equal(manifest.json.onboardingArchive.sha256, sha);
    assert.equal(manifest.json.helper.archiveSha256, sha);
    assert.equal(manifest.json.onboardingArchive.sizeBytes,
      archiveBytes.length);
    assert.ok(page.text.includes(sha));
    assert.ok(manifest.json.scopes
      .every((s) => !["licences:read", "admin:write"].includes(s.scope)));
    assert.match(manifest.json.verification.whoami, /\/v1\/agent\/me/);
    assert.ok(JSON.stringify(manifest.json)
      .includes("ne instrukce k obejití"));
    // Stažení archivu: stejné bajty, hlavičky, bez cookie.
    const dl = await fetch(
      `${f.base}/muse/synthesis-control-connector-volunteer.tar.gz`);
    assert.equal(dl.status, 200);
    const dlBytes = Buffer.from(await dl.arrayBuffer());
    assert.equal(createHash("sha256").update(dlBytes).digest("hex"), sha);
    assert.equal(dl.headers.get("x-archive-sha256"), sha);
    assert.match(dl.headers.get("content-disposition"), /attachment/);
    assert.equal(dl.headers.get("set-cookie"), null);
    // Jen GET; traversal ani cizí soubor se neservíruje.
    assert.equal((await req(f.base, "/muse",
      { method: "POST", body: {} })).status, 405);
    assert.equal((await req(f.base, "/muse/connector.json",
      { method: "POST", body: {} })).status, 405);
    for (const path of ["/muse/server.mjs", "/muse/..%2fsrc%2fserver.mjs",
      "/muse/%2e%2e/package.json", "/muse/neexistuje"]) {
      const r = await req(f.base, path);
      assert.equal(r.status, 404, `${path} -> ${r.status}`);
      assert.ok(!r.text.includes("createApp"));
    }
  } finally { await f.cleanup(); }
});
