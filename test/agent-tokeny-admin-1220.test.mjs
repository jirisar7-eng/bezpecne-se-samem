/** Administrace agentních tokenů 1.20.20 (Jiří
 * 17. 12. 2026 22:33 picker místo ručního ID, 22:37
 * automatický název agenta, 22:40 bezpečnostní oprava
 * správy tokenů přes zrcadlo + whoami identita).
 * Testovací hodnoty nejsou skutečné. */
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp, VERSION } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";
import { CHANGELOG } from "../src/help.mjs";
import {
  generateAgentName, validateAgentName,
} from "../src/agent-tokens.mjs";
import { HARD_DENY_ACTIONS } from "../src/agent-policy.mjs";

const SUPER = "super-1220@tatovacesta.cz";
const PW = "testovaci-heslo-1220-1";
const FAST = { N: 4096 };
const SAM = "BEZPECNE_SE_SAMEM";
const SERVICE = "test-volunteer-service-token-0123456789";
const EMERGENCY = "test-emergency-admin-token-1220";
const MOD_PERMS = ["dashboard.read", "tickets.read", "content.read",
  "profile.read"];
const VOL_PERMS = ["dashboard.read", "profile.read"];

const USERS = {
  42: { id: 42, displayName: "Jan Novák",
    email: "jan.novak@example.cz", emailVerified: true,
    volunteerRole: "moderator", badge: "moderator",
    agreement: { active: true, status: "active" },
    training: { status: "completed" }, permissions: MOD_PERMS,
    eligible: true },
  43: { id: 43, displayName: "Eva Svobodová",
    email: "eva@example.cz", emailVerified: true,
    volunteerRole: "volunteer", badge: "volunteer",
    agreement: { active: true, status: "active" },
    permissions: VOL_PERMS, eligible: true },
  44: { id: 44, displayName: "Petr Bezrole",
    email: "petr@example.cz", emailVerified: true,
    volunteerRole: null, badge: null,
    agreement: { active: false, status: "pending" },
    permissions: [], eligible: false },
  45: { id: 45, displayName: "Marie Školení",
    email: "marie@example.cz", emailVerified: true,
    volunteerRole: "reviewer", badge: "reviewer",
    agreement: { active: true, status: "active" },
    training: [{ status: "completed" }, { status: "pending" }],
    permissions: ["profile.read", "audit.read"], eligible: false },
  46: { id: 46, displayName: "Jan Novák",
    email: "jan.novak2@example.cz", emailVerified: true,
    volunteerRole: "volunteer", badge: "volunteer",
    agreement: { active: true, status: "active" },
    trainingCompleted: true, permissions: VOL_PERMS,
    eligible: true },
};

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
  return { status: res.status, json, text, headers: res.headers };
}
async function loginAdmin(base) {
  const res = await fetch(`${base}/v1/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: SUPER, password: PW }),
  });
  const json = await res.json().catch(() => null);
  assert.equal(res.status, 200, JSON.stringify(json));
  return {
    cookie: (res.headers.get("set-cookie") || "").split(";")[0],
    csrf: json?.csrfToken,
  };
}
const admin = (s) => ({ cookie: s.cookie, csrf: s.csrf });

function mockSam() {
  return createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const send = (status, obj) => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      if (req.url === "/api/volunteer-admin/roles") {
        return send(200, {
          ok: true,
          users: Object.values(USERS).map(({ eligible, ...u }) => u),
          roles: [], trainingModules: [],
        });
      }
      if (req.url === "/api/volunteer-admin/me") {
        const user = USERS[req.headers["x-volunteer-user-id"]];
        if (!user) return send(404, { ok: false, code: "not_found" });
        if (!user.eligible) {
          return send(403, { ok: false, code: "access_revoked",
            error: "Role, e-smlouva nebo školení neplatí." });
        }
        return send(200, { ok: true, userId: user.id,
          name: user.displayName, email: user.email,
          role: user.volunteerRole, permissions: user.permissions });
      }
      if (req.url === "/api/volunteer-admin/control-login") {
        const body = raw ? JSON.parse(raw) : {};
        const user = Object.values(USERS)
          .find((u) => u.email === body.email && u.eligible);
        if (!user || body.password !== "heslo-dobrovolnika-1") {
          return send(401, { ok: false, code: "invalid_credentials" });
        }
        return send(200, { ok: true, userId: user.id,
          email: user.email, role: user.volunteerRole,
          badge: user.badge, permissions: user.permissions });
      }
      return send(404, { ok: false, error: "not_found" });
    });
  });
}

async function fixture({ withBackend = true, dbPath = ":memory:" } = {}) {
  const backend = withBackend ? mockSam() : null;
  if (backend) {
    await new Promise((r) => backend.listen(0, "127.0.0.1", r));
  }
  const app = createApp({
    dbPath,
    adminToken: EMERGENCY,
    ...(backend ? {
      samBackendUrl: `http://127.0.0.1:${backend.address().port}`,
      samVolunteerToken: SERVICE,
    } : {}),
    statusBaseUrl: "http://127.0.0.1:9",
    cookieSecure: false,
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  await createOrResetAdminUser(app.db, SUPER, PW, { scryptParams: FAST });
  return {
    app, base, backend,
    sup: await loginAdmin(base),
    async volunteer(email = "jan.novak@example.cz") {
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
      if (backend) await new Promise((r) => backend.close(r));
    },
  };
}
const approve = (f, body = {}) => req(f.base, "/v1/admin/agent-onboarding", {
  method: "POST", ...admin(f.sup),
  body: { confirm: true, subjectId: "42",
    subjectEmail: "jan.novak@example.cz", ...body },
});
async function createSofie(f, body = {}) {
  const res = await req(f.base, "/v1/admin/agent-tokens", {
    method: "POST", ...admin(f.sup),
    body: { name: "sofie", scopes: ["admin:write", "control:read",
      "help:read", "messages:read", "messages:write"],
      allProjects: true, ...body },
  });
  assert.equal(res.status, 201, res.text);
  return res.json;
}

test("slug názvu agenta: diakritika, klient, kolize -2, rezervované varianty", () => {
  assert.equal(generateAgentName({ displayName: "Jan Novák",
    email: "jan@example.cz", clientLabel: "Muse", taken: new Set() }),
    "jan-novak-muse");
  assert.equal(generateAgentName({ displayName: "Žluťoučký Kůň",
    clientLabel: "ChatGPT", taken: new Set() }),
    "zlutoucky-kun-chatgpt");
  assert.equal(generateAgentName({ email: "eva.svobodova@example.cz",
    clientLabel: "Codex", taken: new Set() }),
    "eva-svobodova-codex");
  assert.equal(generateAgentName({ displayName: "Jan Novák",
    clientLabel: "Muse", taken: new Set(["jan-novak-muse"]) }),
    "jan-novak-muse-2");
  // Rezervovaný první segment u dobrovolníka dostane prefix.
  assert.equal(generateAgentName({ displayName: "Sofie Nováková",
    clientLabel: "Muse", taken: new Set() }),
    "dobrovolnik-sofie-novakova-muse");
  assert.equal(validateAgentName("sofie", "agent").agentName, "sofie");
  for (const [name, type] of [
    ["sofie", "volunteer"], ["sofie-2", "volunteer"],
    ["sofie-2", "agent"], ["admin", "agent"],
    ["admin-foo", "agent"], ["system-x", "volunteer"],
    ["control", "agent"],
  ]) {
    assert.equal(validateAgentName(name, type).error,
      "reserved_agent_name", `${name}/${type}`);
  }
  for (const name of ["Jan Novák", "jan_novak", "-jan", "jan--novak",
    "a", "jan.novak"]) {
    assert.equal(validateAgentName(name, "volunteer").error,
      "invalid_agent_name", name);
  }
  assert.ok(HARD_DENY_ACTIONS.has("tokens.manage"));
});

test("picker: hledání bez diakritiky, stránkování, eligible/důvody, preset, metadata", async () => {
  const f = await fixture();
  try {
    assert.equal(VERSION, "1.20.23");
    assert.equal(CHANGELOG[0].version, "1.20.23");
    // Opt-in + schválení pro metadata v pickeru.
    const optin = await req(f.base, "/v1/admin/agent-message-optins", {
      method: "POST", ...admin(f.sup),
      body: { subjectId: "42",
        subjectEmail: "jan.novak@example.cz", optedIn: true },
    });
    assert.equal(optin.status, 200, optin.text);
    const approved = await approve(f, { clientLabel: "ChatGPT" });
    assert.equal(approved.status, 201, approved.text);
    assert.equal(approved.json.approval.agentName, "jan-novak-chatgpt");
    assert.equal(approved.json.approval.clientLabel, "ChatGPT");

    const all = await req(f.base,
      "/v1/admin/agent-volunteers?limit=25", admin(f.sup));
    assert.equal(all.status, 200, all.text);
    assert.equal(all.json.total, 5);
    const byId = Object.fromEntries(
      all.json.volunteers.map((v) => [v.subjectId, v]));
    assert.equal(byId["42"].eligible, true);
    assert.equal(byId["42"].name, "Jan Novák");
    assert.equal(byId["42"].agreement.label, "aktivní");
    assert.equal(byId["42"].training.label, "dokončené");
    assert.equal(byId["42"].messageOptIn, true);
    assert.equal(byId["42"].approval.status, "active");
    assert.equal(byId["42"].tokens.active, 0);
    assert.deepEqual(byId["42"].presetScopes,
      ["control:read", "support:read", "content:read", "help:read",
       "messages:read", "messages:write"]);
    // Chybějící školení v seznamu = poctivě neznámé, způsobilost
    // rozhodlo upstream me.
    assert.equal(byId["43"].training.status, "unknown");
    assert.equal(byId["43"].training.label, "neznámé");
    assert.equal(byId["43"].eligible, true);
    // Nezpůsobilí s důvody.
    assert.equal(byId["44"].eligible, false);
    assert.ok(byId["44"].ineligibilityReasons
      .some((r) => r.includes("role")));
    assert.ok(byId["44"].ineligibilityReasons
      .some((r) => r.includes("E-smlouva")));
    assert.equal(byId["45"].eligible, false);
    assert.equal(byId["45"].training.label, "nedokončené");
    assert.ok(byId["45"].ineligibilityReasons.length >= 1);
    // Navržený název respektuje aktivní schválení (kolize -2).
    assert.equal(byId["42"].suggestedAgentName, "jan-novak-muse");
    assert.equal(byId["46"].suggestedAgentName, "jan-novak-muse-2");

    // Hledání bez diakritiky + stránkování.
    const search = await req(f.base,
      "/v1/admin/agent-volunteers?q=novak&limit=1&offset=0",
      admin(f.sup));
    assert.equal(search.json.total, 2);
    assert.equal(search.json.volunteers.length, 1);
    const page2 = await req(f.base,
      "/v1/admin/agent-volunteers?q=NOV%C3%81K&limit=1&offset=1",
      admin(f.sup));
    assert.equal(page2.json.total, 2);
    assert.equal(page2.json.volunteers.length, 1);
    assert.notEqual(search.json.volunteers[0].subjectId,
      page2.json.volunteers[0].subjectId);
    const byEmail = await req(f.base,
      "/v1/admin/agent-volunteers?q=eva%40example", admin(f.sup));
    assert.equal(byEmail.json.total, 1);
    assert.equal(byEmail.json.volunteers[0].subjectId, "43");

    // Audit čtení bez e-mailů a bez textu dotazu.
    const audits = f.app.db.prepare(
      "SELECT detail_json FROM audit WHERE action = 'agent_volunteers_listed'",
    ).all();
    assert.ok(audits.length >= 3);
    assert.ok(!JSON.stringify(audits).includes("@example.cz"));
    assert.ok(!JSON.stringify(audits).includes("novak"));
  } finally { await f.cleanup(); }
});

test("picker/detail/zpráva: agentní i nouzový token 403 + audit, bez backendu 503", async () => {
  const f = await fixture();
  try {
    const sofie = await createSofie(f);
    const emergency = { headers: { "x-control-admin-token": EMERGENCY } };
    for (const path of ["/v1/admin/agent-volunteers",
      "/v1/admin/agent-people/42"]) {
      assert.equal((await req(f.base, path, emergency)).status, 403, path);
      const viaMirror = await req(f.base,
        `/v1/agent/admin/${path.replace("/v1/admin/", "")}`,
        { bearer: sofie.agentTokenValue });
      assert.equal(viaMirror.status, 403, viaMirror.text);
      assert.equal(viaMirror.json.rule, "hard_deny");
    }
    const msgBody = { confirm: true, recipientSubjectId: "42",
      subject: "Test", body: "Text zprávy" };
    assert.equal((await req(f.base, "/v1/admin/agent-messages", {
      method: "POST", ...emergency, body: msgBody,
    })).status, 403);
    const viaMirrorMsg = await req(f.base,
      "/v1/agent/admin/agent-messages", {
        method: "POST", bearer: sofie.agentTokenValue,
        headers: { "idempotency-key": "msg-denied-1220" },
        body: msgBody,
      });
    assert.equal(viaMirrorMsg.status, 403, viaMirrorMsg.text);
    assert.equal(viaMirrorMsg.json.rule, "hard_deny");
    const denied = f.app.db.prepare(
      `SELECT COUNT(*) AS c FROM audit
        WHERE action IN ('agent_people_denied',
          'agent_token_management_denied', 'agent_request_denied')`,
    ).get();
    assert.ok(Number(denied.c) >= 4);
  } finally { await f.cleanup(); }

  const noBackend = await fixture({ withBackend: false });
  try {
    const res = await req(noBackend.base, "/v1/admin/agent-volunteers",
      admin(noBackend.sup));
    assert.equal(res.status, 503);
    assert.equal(res.json.error, "volunteers_not_configured");
    assert.ok(res.json.message.includes("fail-closed") ||
      res.json.message.includes("není propojený"));
  } finally { await noBackend.cleanup(); }
});

test("bezpečnostní díra zrcadla: agent s admin:write nespravuje tokeny/policy/schválení/opt-iny", async () => {
  const f = await fixture();
  try {
    const sofie = await createSofie(f);
    const bearer = sofie.agentTokenValue;
    let n = 0;
    const mirror = (path, body) => req(f.base, `/v1/agent/admin/${path}`, {
      method: "POST", bearer,
      headers: { "idempotency-key": `tokens-manage-${++n}` },
      body,
    });
    // Vytvoření, rotace, zneplatnění tokenu přes zrcadlo.
    for (const [path, body] of [
      ["agent-tokens", { name: "helper-x", scopes: ["admin:write"],
        allProjects: true }],
      [`agent-tokens/${sofie.agentToken.id}/rotate`, { confirm: true }],
      [`agent-tokens/${sofie.agentToken.id}/revoke`, { confirm: true }],
      ["agent-approvals", { confirm: true, tokenId: sofie.agentToken.id,
        action: "features.sensitive_toggle" }],
      ["agent-message-optins", { subjectId: "42", optedIn: true }],
      ["agent-onboarding", { confirm: true, subjectId: "42",
        subjectEmail: "jan.novak@example.cz" }],
      ["agent-messages", { confirm: true, recipientSubjectId: "42",
        subject: "x", body: "y" }],
    ]) {
      const res = await mirror(path, body);
      assert.equal(res.status, 403, `${path}: ${res.text}`);
      assert.equal(res.json.rule, "hard_deny", path);
    }
    // Politika PUT přes zrcadlo.
    const policy = await req(f.base, "/v1/agent/admin/agent-policy", {
      method: "PUT", bearer,
      headers: { "idempotency-key": "tokens-manage-policy" },
      body: { confirm: true, maxListLimit: 5 },
    });
    assert.equal(policy.status, 403, policy.text);
    assert.equal(policy.json.rule, "hard_deny");
    // Token dál aktivní, žádný nový nevznikl.
    const list = await req(f.base, "/v1/admin/agent-tokens", admin(f.sup));
    assert.equal(list.json.agentTokens.length, 1);
    assert.equal(list.json.agentTokens[0].status, "active");
    // Čtení metadat přes zrcadlo dál jde; onboarding seznam
    // nese e-maily osob, ten agent nedostane ani číst.
    for (const path of ["agent-onboarding", "agent-messages",
      "agent-message-optins"]) {
      assert.equal((await req(f.base, `/v1/agent/admin/${path}`,
        { bearer })).status, 403, path);
    }
    for (const path of ["agent-tokens", "agent-policy",
      "agent-approvals"]) {
      const res = await req(f.base, `/v1/agent/admin/${path}`,
        { bearer });
      assert.equal(res.status, 200, `${path}: ${res.text}`);
    }
    // Nouzový token mutace správy tokenů také ne (druhá pojistka).
    const emergency = { headers: { "x-control-admin-token": EMERGENCY } };
    assert.equal((await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...emergency,
      body: { name: "helper-y", scopes: ["control:read"],
        projectIds: [SAM] },
    })).status, 403);
    assert.equal((await req(f.base, "/v1/admin/agent-policy", {
      method: "PUT", ...emergency,
      body: { confirm: true, maxListLimit: 5 },
    })).status, 403);
    // Session admin může.
    const created = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...admin(f.sup),
      body: { name: "helper-y", scopes: ["control:read"],
        projectIds: [SAM] },
    });
    assert.equal(created.status, 201, created.text);
    // Audit zamítnutí nese identitu tokenu.
    const denied = f.app.db.prepare(
      `SELECT detail_json FROM audit
        WHERE action = 'agent_request_denied'
          AND detail_json LIKE '%tokens.manage%'
           OR detail_json LIKE '%hard_deny%'`,
    ).all();
    assert.ok(denied.length >= 1);
    assert.ok(JSON.stringify(denied).includes("tokenId"));
    assert.ok(JSON.stringify(denied).includes(sofie.agentToken.prefix));
  } finally { await f.cleanup(); }
});

test("schválení: nezpůsobilý nejde, nad preset odmítnuté, rezervované/duplicitní jméno", async () => {
  const f = await fixture();
  try {
    // Nezpůsobilý (upstream me fail).
    const ineligible = await approve(f, { subjectId: "44",
      subjectEmail: "petr@example.cz" });
    assert.equal(ineligible.status, 400);
    assert.equal(ineligible.json.error, "volunteer_not_verified");
    const training = await approve(f, { subjectId: "45",
      subjectEmail: "marie@example.cz" });
    assert.equal(training.status, 400);
    // Scopes nad preset (audit:read moderátor nemá).
    const above = await approve(f, { maxScopes: ["audit:read"] });
    assert.equal(above.status, 400);
    assert.equal(above.json.error, "scopes_exceed_role_preset");
    // Rezervované jméno dobrovolníkovi i varianta.
    for (const agentName of ["sofie", "sofie-2", "admin-foo"]) {
      const res = await approve(f, { agentName });
      assert.equal(res.status, 400, agentName);
      assert.equal(res.json.error, "reserved_agent_name");
      assert.ok(res.json.message.includes("rezervované"));
    }
    // Neplatný tvar.
    const invalid = await approve(f, { agentName: "Jan Novák" });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.error, "invalid_agent_name");
    // Platné schválení s automatickým názvem.
    const ok = await approve(f);
    assert.equal(ok.status, 201, ok.text);
    assert.equal(ok.json.approval.agentName, "jan-novak-muse");
    assert.equal(ok.json.approval.clientLabel, "Muse");
    // Duplicitní aktivní název: jiný dobrovolník stejné jméno.
    const dup = await approve(f, { subjectId: "46",
      subjectEmail: "jan.novak2@example.cz",
      agentName: "jan-novak-muse" });
    assert.equal(dup.status, 409, dup.text);
    assert.equal(dup.json.error, "agent_name_taken");
    assert.ok(dup.json.message.includes("už existuje"));
    // Automatické generování kolizi vyřeší příponou -2.
    const auto = await approve(f, { subjectId: "46",
      subjectEmail: "jan.novak2@example.cz" });
    assert.equal(auto.status, 201, auto.text);
    assert.equal(auto.json.approval.agentName, "jan-novak-muse-2");
  } finally { await f.cleanup(); }
});

test("sofie jen jednou aktivně, duplicitní název tokenu 409, rotace název zachová", async () => {
  const f = await fixture();
  try {
    const sofie = await createSofie(f);
    assert.equal(sofie.agentToken.name, "sofie");
    assert.equal(sofie.agentToken.clientLabel, "Muse");
    // Druhý aktivní token sofie nejde (ani automaticky).
    const dup = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...admin(f.sup),
      body: { scopes: ["control:read"], projectIds: [SAM] },
    });
    assert.equal(dup.status, 409, dup.text);
    assert.equal(dup.json.error, "agent_name_taken");
    // Rezervované varianty jinému agentovi.
    for (const name of ["sofie-2", "admin", "system-x"]) {
      const res = await req(f.base, "/v1/admin/agent-tokens", {
        method: "POST", ...admin(f.sup),
        body: { name, scopes: ["control:read"], projectIds: [SAM] },
      });
      assert.equal(res.status, 400, name);
      assert.equal(res.json.error, "reserved_agent_name");
    }
    // Rotace existujícího tokenu název zachová (výjimka).
    const rotated = await req(f.base,
      `/v1/admin/agent-tokens/${sofie.agentToken.id}/rotate`, {
        method: "POST", ...admin(f.sup), body: { confirm: true },
      });
    assert.equal(rotated.status, 201, rotated.text);
    assert.equal(rotated.json.agentToken.name, "sofie");
    // Po zneplatnění obou jde sofie vydat znovu.
    for (const id of [sofie.agentToken.id, rotated.json.agentToken.id]) {
      const revoked = await req(f.base,
        `/v1/admin/agent-tokens/${id}/revoke`, {
          method: "POST", ...admin(f.sup), body: { confirm: true },
        });
      assert.equal(revoked.status, 200, revoked.text);
    }
    // Zneplatněný token: 401 agent_token_invalid.
    const who = await req(f.base, "/v1/agent/me",
      { bearer: sofie.agentTokenValue });
    assert.equal(who.status, 401);
    assert.equal(who.json.error, "agent_token_invalid");
    const again = await createSofie(f);
    assert.equal(again.agentToken.name, "sofie");
  } finally { await f.cleanup(); }
});

test("štítek klienta a název: schválení → samoobslužný token, detail, zpráva jen s opt-inem", async () => {
  const f = await fixture();
  try {
    const approved = await approve(f, { clientLabel: "Codex",
      maxScopes: ["control:read", "help:read", "messages:read",
        "messages:write"] });
    assert.equal(approved.status, 201, approved.text);
    assert.equal(approved.json.approval.agentName, "jan-novak-codex");
    const vol = await f.volunteer();
    // Bez opt-inu zpráva z detailu nejde.
    const noOptin = await req(f.base, "/v1/admin/agent-messages", {
      method: "POST", ...admin(f.sup),
      body: { confirm: true, recipientSubjectId: "42",
        subject: "Úkol", body: "Tajné tělo zprávy 1220" },
    });
    assert.equal(noOptin.status, 403);
    assert.equal(noOptin.json.error, "recipient_not_opted_in");
    // Opt-in přes picker cestu (subjectId z výběru).
    await req(f.base, "/v1/admin/agent-message-optins", {
      method: "POST", ...admin(f.sup),
      body: { subjectId: "42",
        subjectEmail: "jan.novak@example.cz", optedIn: true },
    });
    const issued = await req(f.base, "/v1/volunteer/connector/token", {
      method: "POST", cookie: vol.cookie, csrf: vol.csrf, body: {},
    });
    assert.equal(issued.status, 201, issued.text);
    assert.equal(issued.json.agentToken.name, "jan-novak-codex");
    assert.equal(issued.json.agentToken.clientLabel, "Codex");
    // Zpráva s opt-inem projde, audit bez těla i předmětu.
    const sent = await req(f.base, "/v1/admin/agent-messages", {
      method: "POST", ...admin(f.sup),
      body: { confirm: true, recipientSubjectId: "42",
        subject: "Úkol pro Muse", body: "Tajné tělo zprávy 1220" },
    });
    assert.equal(sent.status, 201, sent.text);
    const audits = f.app.db.prepare(
      "SELECT detail_json FROM audit WHERE action LIKE 'agent_message%'",
    ).all();
    assert.ok(!JSON.stringify(audits).includes("Tajné tělo"));
    assert.ok(!JSON.stringify(audits).includes("Úkol pro Muse"));
    // Detail osoby.
    const detail = await req(f.base, "/v1/admin/agent-people/42",
      admin(f.sup));
    assert.equal(detail.status, 200, detail.text);
    assert.equal(detail.json.person.name, "Jan Novák");
    assert.equal(detail.json.person.role, "moderator");
    assert.equal(detail.json.person.messageOptIn, true);
    assert.equal(detail.json.person.onboarding.approved, true);
    assert.equal(detail.json.person.onboarding.tokenIssued, true);
    assert.equal(detail.json.approvals[0].agentName, "jan-novak-codex");
    assert.equal(detail.json.tokens[0].clientLabel, "Codex");
    assert.equal(detail.json.messages.length, 1);
    assert.equal(detail.json.messages[0].subject, "Úkol pro Muse");
    assert.ok(!("body" in detail.json.messages[0]));
    assert.ok(detail.json.audit.length >= 2);
    assert.ok(!JSON.stringify(detail.json.audit)
      .includes("Tajné tělo"));
    assert.ok(!JSON.stringify(detail.json)
      .includes(issued.json.agentTokenValue));
    // Whoami dobrovolníka.
    const who = await req(f.base, "/v1/agent/me",
      { bearer: issued.json.agentTokenValue });
    assert.equal(who.status, 200, who.text);
    assert.equal(who.json.subjectType, "volunteer");
    assert.equal(who.json.name, "jan-novak-codex");
    assert.equal(who.json.role, "moderator");
    assert.equal(who.json.roleLabel, "dobrovolník: moderator");
    assert.equal(who.json.tokenId, issued.json.agentToken.id);
    assert.equal(who.json.prefix, issued.json.agentToken.prefix);
    assert.equal(who.json.clientLabel, "Codex");
    assert.equal(who.json.adminWrite, false);
    assert.ok(who.json.expiresAt);
    // Detail po použití ukáže první použití.
    const detail2 = await req(f.base, "/v1/admin/agent-people/42",
      admin(f.sup));
    assert.ok(detail2.json.person.onboarding.firstUsedAt);
    // Neznámá osoba 404.
    assert.equal((await req(f.base, "/v1/admin/agent-people/999",
      admin(f.sup))).status, 404);
  } finally { await f.cleanup(); }
});

test("whoami agenta Sofie: roleLabel, tokenId, prefix, adminWrite", async () => {
  const f = await fixture();
  try {
    const sofie = await createSofie(f);
    const who = await req(f.base, "/v1/agent/me",
      { bearer: sofie.agentTokenValue });
    assert.equal(who.status, 200, who.text);
    assert.equal(who.json.subjectType, "agent");
    assert.equal(who.json.name, "sofie");
    assert.equal(who.json.role, null);
    assert.equal(who.json.roleLabel, "agent Sofie");
    assert.equal(who.json.tokenId, sofie.agentToken.id);
    assert.equal(who.json.prefix, sofie.agentToken.prefix);
    assert.equal(who.json.projectScope, "all");
    assert.equal(who.json.adminWrite, true);
    assert.equal(who.json.writeEnabled, true);
    assert.ok(who.json.scopes.includes("admin:write"));
    // /connect alias veřejné stránky.
    const connect = await req(f.base, "/connect");
    assert.equal(connect.status, 200);
    assert.ok(connect.text.includes("Konektor Synthesis Control"));
  } finally { await f.cleanup(); }
});

test("existující duplicity v DB: start i seznam projdou, nové vytvoření odmítnuté", async () => {
  const dir = mkdtempSync(join(tmpdir(), "control-1220-"));
  const dbPath = join(dir, "control.sqlite");
  try {
    const first = await fixture({ dbPath });
    const insert = first.app.db.prepare(
      `INSERT INTO agent_tokens
         (name, subject_type, token_prefix, token_hash, scopes_json,
          project_scope, project_ids_json, expires_at, created_by,
          created_at, client_label)
       VALUES ('sofie', 'agent', ?, ?, '["control:read"]', 'all',
          '[]', ?, 'test', ?, 'Muse')`);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    insert.run("syn_agent_aaa111", "a".repeat(64), future,
      new Date().toISOString());
    insert.run("syn_agent_bbb222", "b".repeat(64), future,
      new Date().toISOString());
    await first.cleanup();
    // Restart nad DB s duplicitami nesmí spadnout.
    const second = await fixture({ dbPath });
    try {
      const list = await req(second.base, "/v1/admin/agent-tokens",
        admin(second.sup));
      assert.equal(list.status, 200, list.text);
      assert.deepEqual(list.json.duplicateActiveNames,
        [{ name: "sofie", count: 2 }]);
      const dup = await req(second.base, "/v1/admin/agent-tokens", {
        method: "POST", ...admin(second.sup),
        body: { name: "sofie", scopes: ["control:read"],
          projectIds: [SAM] },
      });
      assert.equal(dup.status, 409);
      assert.equal(dup.json.error, "agent_name_taken");
    } finally { await second.cleanup(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("UI: picker, náhled názvu, přehled, filtry, detail, OAuth poctivě, bez ručních polí", () => {
  const scripts = [...ADMIN_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1]);
  for (const script of scripts) {
    assert.doesNotThrow(() => new Function(script));
  }
  // Ruční pole ID/e-mailu v hlavním toku nejsou.
  for (const id of ["agentTokenSubjectId", "agentTokenSubjectEmail",
    "onboardingSubjectId", "onboardingSubjectEmail",
    "agentOptinSubjectId", "agentOptinEmail"]) {
    assert.ok(!ADMIN_HTML.includes(`id="${id}"`), id);
  }
  // Picker sdílený pro tři formuláře.
  for (const id of ["onboardingPickerSearch", "agentTokenPickerSearch",
    "agentOptinPickerSearch", "onboardingPickerResults",
    "agentTokenPickerResults", "agentOptinPickerResults"]) {
    assert.ok(ADMIN_HTML.includes(`id="${id}"`), id);
  }
  assert.ok(ADMIN_HTML.includes("Vyberte dobrovolníka ze seznamu"));
  assert.ok(ADMIN_HTML.includes("initVolunteerPicker"));
  assert.ok(ADMIN_HTML.includes("Nezpůsobilý pro schválení"));
  // Automatický název + stabilní id náhledu pro screenshot.
  for (const id of ["onboardingAgentName", "onboardingAgentNamePreview",
    "agentTokenName", "agentTokenNamePreview"]) {
    assert.ok(ADMIN_HTML.includes(`id="${id}"`), id);
  }
  assert.ok(ADMIN_HTML.includes("generateAgentNameUi"));
  assert.ok(ADMIN_HTML.includes("Název agenta (automaticky, lze upravit)"));
  // Přehled, filtry, seskupení, detail, duplicity.
  for (const id of ["agentOverviewCards", "agentTokenSearch",
    "agentTokenStatusFilter", "agentTokenExpiryFilter",
    "agentPersonSection", "agentPersonDetail",
    "agentDuplicateNamesWarning", "onboardingSummary",
    "onboardingClientLabel", "agentTokenClientLabel"]) {
    assert.ok(ADMIN_HTML.includes(`id="${id}"`), id);
  }
  assert.ok(ADMIN_HTML.includes("Tokeny před expirací (do 14 dní)"));
  assert.ok(ADMIN_HTML.includes("Nikdy nepoužité aktivní tokeny"));
  assert.ok(ADMIN_HTML.includes("Duplicitní aktivní názvy agentů"));
  assert.ok(ADMIN_HTML.includes("Detail osoby"));
  assert.ok(ADMIN_HTML.includes("/connect"));
  assert.ok(ADMIN_HTML.includes("Příkaz pro Muse (jeden blok)"));
  // OAuth poctivě: není v této verzi, žádné falešné tlačítko.
  assert.ok(ADMIN_HTML.includes("OAuth ani MCP v této verzi nejsou"));
  assert.ok(!ADMIN_HTML.includes('id="oauth'));
});
