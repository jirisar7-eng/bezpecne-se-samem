/** Bezpečnostní oprava revize 1.20.19 (nález 17. 12. 2026
 * ~21:15 Europe/Prague): nasazená 1.20.17 v dispatchi
 * /v1/agent/admin/* technicky nevynucovala hard-deny
 * accounts.manage / roles.manage, ačkoli politika
 * i dokumentace konektoru správu účtů a rolí zakazují.
 * Agentní token nesmí přes žádnou cestu spravovat účty
 * ani role — ani se scopem admin:write a schvalovacím
 * záznamem. Jen lokální test, produkce se netestuje.
 * Testovací hesla nejsou skutečná. */
import test from "node:test";
import assert from "node:assert/strict";
import { createApp, VERSION } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";
import { setAdminProjectAccess } from "../src/project-admin.mjs";
import { evaluateAgentRequest, DEFAULT_AGENT_POLICY }
  from "../src/agent-policy.mjs";

const SUPER = "super-uctyrole@tatovacesta.cz";
const LIMITED = "omezeny-uctyrole@tatovacesta.cz";
const PW = "testovaci-heslo-uctyrole-1";
const FAST = { N: 4096 };
const SAM = "BEZPECNE_SE_SAMEM";
const MAT = "MATEMATIKA_SE_SAMEM";

async function fixture() {
  const app = createApp({
    dbPath: ":memory:", cookieSecure: false,
    statusBaseUrl: "http://127.0.0.1:9",
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  await createOrResetAdminUser(app.db, SUPER, PW, { scryptParams: FAST });
  const limitedUser = await createOrResetAdminUser(
    app.db, LIMITED, PW, { scryptParams: FAST });
  setAdminProjectAccess(app.db, limitedUser.id, "restricted", [MAT], "test");
  const loginRes = await fetch(`${base}/v1/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: SUPER, password: PW }),
  });
  const loginJson = await loginRes.json();
  const session = {
    cookie: (loginRes.headers.get("set-cookie") || "").split(";")[0],
    csrf: loginJson.csrfToken,
  };
  const tok = await req(base, "/v1/admin/agent-tokens", {
    method: "POST", ...session,
    body: { name: "sofie", subjectType: "agent",
      scopes: ["control:read", "admin:write"], allProjects: true },
  });
  assert.equal(tok.status, 201, JSON.stringify(tok.json));
  return { app, base, session, limitedId: limitedUser.id,
    tokenId: tok.json.agentToken.id, bearer: tok.json.agentTokenValue };
}
async function req(base, path, {
  method = "GET", body, cookie, csrf, bearer, headers = {},
} = {}) {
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
let seq = 0;
const idem = () => ({ "idempotency-key": `test-idem-${++seq}-uctyrole` });

test("politika: accounts.manage a roles.manage jsou never i pro admin:write a schválení", () => {
  assert.equal(VERSION, "1.20.23");
  const tokenRow = { id: 1, subject_type: "agent",
    project_scope: "all", project_ids_json: "[]",
    scopes_json: JSON.stringify(["control:read", "admin:write"]) };
  for (const action of ["accounts.manage", "roles.manage"]) {
    const verdict = evaluateAgentRequest({
      policy: { version: 0, rules: { ...DEFAULT_AGENT_POLICY } },
      tokenRow, action, scope: "admin:write",
      approval: { status: "active", action, product_id: null,
        token_id: 1, expires_at: new Date(Date.now() + 3_600_000)
          .toISOString(), used_at: null, revoked_at: null },
    });
    assert.equal(verdict.allow, false, action);
    assert.equal(verdict.rule, "hard_deny", action);
    assert.equal(verdict.class, "forbidden", action);
  }
});

test("zrcadlo konektoru: agent nesprávuje účty, pozvánky ani role; člověk dál může", async () => {
  const f = await fixture();
  try {
    // Čekající pozvánka založená člověkem; agent ji nesmí zrušit.
    const invite = await req(f.base, "/v1/admin/invites", {
      method: "POST", ...f.session,
      body: { email: "pozvany@example.cz", scope: "restricted",
        productIds: [SAM] },
    });
    assert.equal(invite.status, 201, JSON.stringify(invite.json));
    const inviteId = invite.json.invite.id;

    // Schvalovací záznam vložený přímo do DB (přes API ho pro
    // tvrdě zakázanou akci vydat nejde) nesmí zákaz přebít.
    const approval = f.app.db.prepare(
      `INSERT INTO agent_approvals
         (token_id, action, product_id, range_json, status,
          expires_at, issued_by, created_at)
       VALUES (?, 'accounts.manage', NULL, '{}', 'active', ?, ?, ?)`,
    ).run(f.tokenId,
      new Date(Date.now() + 3_600_000).toISOString(),
      SUPER, new Date().toISOString());
    const approvalHeader = {
      "x-agent-approval-id": String(approval.lastInsertRowid) };
    const approvalViaApi = await req(f.base, "/v1/admin/agent-approvals", {
      method: "POST", ...f.session,
      body: { tokenId: f.tokenId, action: "roles.manage",
        expiresHours: 1, confirm: true },
    });
    assert.equal(approvalViaApi.status, 403,
      "schválení pro roles.manage nejde ani vydat");

    const attempts = [
      ["PUT", `/v1/agent/admin/admin-accounts/${f.limitedId}/project-access`,
        { scope: "all", productIds: [] }],
      ["POST", "/v1/agent/admin/invites",
        { email: "novy-admin@example.cz", scope: "all", confirm: true }],
      ["POST", `/v1/agent/admin/invites/${inviteId}/revoke`, {}],
      ["POST", "/v1/agent/admin/account/password",
        { currentPassword: "x", newPassword: "y".repeat(14),
          confirmPassword: "y".repeat(14) }],
      ["POST", "/v1/agent/admin/sam/users/7/role", { role: "admin" }],
      ["POST", "/v1/agent/admin/volunteers/roles/7",
        { role: "admin", confirm: true }],
      ["POST", "/v1/agent/admin/volunteers/roles/7/permissions",
        { permissions: ["roles.manage"] }],
      ["DELETE", "/v1/agent/admin/volunteers/roles/7", {}],
      ["POST", "/v1/agent/admin/volunteers/agreements/7/approve", {}],
      ["POST", "/v1/agent/admin/volunteers/training/7",
        { completed: true }],
      ["POST", "/v1/agent/admin/volunteers/identity/7",
        { verified: true }],
    ];
    for (const [method, path, body] of attempts) {
      const r = await req(f.base, path, {
        method, bearer: f.bearer,
        headers: { ...idem(), ...approvalHeader }, body,
      });
      assert.equal(r.status, 403, `${method} ${path}: ${r.text}`);
      assert.equal(r.json.rule, "hard_deny", `${method} ${path}`);
    }
    // Nic se nezměnilo: omezený účet zůstal omezený, pozvánka
    // člověka dál čeká a žádná nová pozvánka nevznikla.
    const limitedRow = f.app.db.prepare(
      "SELECT project_scope FROM admin_users WHERE id = ?",
    ).get(f.limitedId);
    assert.equal(limitedRow.project_scope, "restricted");
    assert.equal(f.app.db.prepare(
      "SELECT COUNT(*) AS c FROM admin_invites WHERE email = ?",
    ).get("novy-admin@example.cz").c, 0);
    const inviteRow = f.app.db.prepare(
      "SELECT revoked_at, accepted_at FROM admin_invites WHERE id = ?",
    ).get(inviteId);
    assert.equal(inviteRow.revoked_at, null);
    assert.equal(inviteRow.accepted_at, null);
    // Zamítnutí se auditují jako hard_deny.
    const denied = f.app.db.prepare(
      `SELECT detail_json FROM audit
        WHERE action = 'agent_request_denied'`,
    ).all();
    assert.ok(denied.some((a) => a.detail_json.includes("hard_deny")));

    // Čtení seznamu účtů přes zrcadlo dál jde (správa ne).
    const read = await req(f.base, "/v1/agent/admin/admin-accounts",
      { bearer: f.bearer });
    assert.equal(read.status, 200, read.text);

    // Člověk (neomezený admin v Controlu) správu dál může.
    const humanPut = await req(f.base,
      `/v1/admin/admin-accounts/${f.limitedId}/project-access`, {
        method: "PUT", ...f.session,
        body: { scope: "restricted", productIds: [MAT, SAM] },
      });
    assert.equal(humanPut.status, 200, humanPut.text);
    const humanInvite = await req(f.base, "/v1/admin/invites", {
      method: "POST", ...f.session,
      body: { email: "druhy-pozvany@example.cz", scope: "restricted",
        productIds: [SAM] },
    });
    assert.equal(humanInvite.status, 201, humanInvite.text);
  } finally { f.app.close(); }
});
