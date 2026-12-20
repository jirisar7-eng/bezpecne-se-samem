/** Stránka Agentní tokeny — revize balíčku 1.20.19
 * (Jiří 17. 12. 2026 21:07): projekty zaškrtávátky + ALL
 * místo ručního psaní ID, kopírování hodnoty jen při
 * jednorázovém zobrazení, výběr všech práv / zrušení
 * výběru, vizuálně odlišené části. Oprávnění serveru
 * beze změny. Testovací hesla nejsou skutečná. */
import test from "node:test";
import assert from "node:assert/strict";
import { createApp, VERSION } from "../src/server.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";
import { setAdminProjectAccess } from "../src/project-admin.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";
import { AGENT_SCOPES } from "../src/agent-tokens.mjs";

const SUPER = "super-agentui@tatovacesta.cz";
const LIMITED = "omezeny-agentui@tatovacesta.cz";
const PW = "testovaci-heslo-agentui-1";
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
  async function login(email) {
    const res = await fetch(`${base}/v1/admin/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: PW }),
    });
    const json = await res.json().catch(() => null);
    assert.equal(res.status, 200);
    return {
      cookie: (res.headers.get("set-cookie") || "").split(";")[0],
      csrf: json?.csrfToken,
    };
  }
  return {
    app, base,
    super: await login(SUPER),
    limited: await login(LIMITED),
  };
}
async function req(base, path, { method = "GET", body, cookie, csrf } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* HTML */ }
  return { status: res.status, json, text };
}

test("UI: zaškrtávátka projektů + ALL, všechna práva, kopírování, odlišené části", () => {
  assert.equal(VERSION, "1.20.23");
  // Vnitřní skript administrace musí jít zparsovat (šablona
  // stránky nesmí do JS řetězců vložit skutečné zalomení).
  const scripts = [...ADMIN_HTML.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1]);
  assert.ok(scripts.length >= 2);
  for (const script of scripts) {
    assert.doesNotThrow(() => new Function(script));
  }
  // Ruční psaní ID projektů je pryč, výběr je z položek.
  assert.ok(!ADMIN_HTML.includes('id="agentTokenProjects"'));
  assert.ok(!ADMIN_HTML.includes("ID oddělená čárkou"));
  assert.ok(ADMIN_HTML.includes('id="agentTokenProjectChecks"'));
  assert.ok(ADMIN_HTML.includes('id="agentTokenAllProjects"'));
  assert.ok(ADMIN_HTML.includes("Všechny projekty (ALL)"));
  assert.ok(ADMIN_HTML.includes("renderAgentProjectChecks"));
  // Výběr všech práv a zrušení výběru.
  assert.ok(ADMIN_HTML.includes('id="agentTokenScopesAll"'));
  assert.ok(ADMIN_HTML.includes("Vybrat všechna práva"));
  assert.ok(ADMIN_HTML.includes('id="agentTokenScopesNone"'));
  assert.ok(ADMIN_HTML.includes("Zrušit výběr"));
  // Kopírování jen v jednorázovém zobrazení: clipboard API
  // s fallbackem a potvrzením; seznam hodnotu nenabízí.
  assert.ok(ADMIN_HTML.includes("⧉ Zkopírovat token"));
  assert.ok(ADMIN_HTML.includes("navigator.clipboard.writeText"));
  assert.ok(ADMIN_HTML.includes('document.execCommand("copy")'));
  assert.ok(ADMIN_HTML.includes("Token je zkopírovaný."));
  assert.ok(ADMIN_HTML.includes(
    "Hodnota tokenu se tady nezobrazuje a nejde zkopírovat"));
  // Vizuálně odlišené části stránky.
  for (const cls of ["agent-section create", "agent-section list",
    "agent-section onboarding", "agent-section policy"]) {
    assert.ok(ADMIN_HTML.includes(cls), cls);
  }
  assert.ok(ADMIN_HTML.includes("Vytvoření tokenu"));
  assert.ok(ADMIN_HTML.includes("Seznam tokenů"));
  assert.ok(ADMIN_HTML.includes("Onboarding dobrovolníků"));
  // Dobrovolník v UI nedostane ALL ani zakázaná práva.
  assert.ok(ADMIN_HTML.includes("VOLUNTEER_FORBIDDEN_SCOPES_UI"));
  assert.ok(ADMIN_HTML.includes("all.disabled = volunteer"));
});

test("ALL + všechna práva: jen neomezený admin pro Sofii, hodnota mimo seznam i DB", async () => {
  const f = await fixture();
  try {
    const created = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...f.super,
      body: { name: "sofie", subjectType: "agent",
        scopes: [...AGENT_SCOPES], allProjects: true, expiresDays: 90 },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    assert.equal(created.json.agentToken.projectScope, "all");
    assert.deepEqual(
      [...created.json.agentToken.scopes].sort(),
      [...AGENT_SCOPES].sort());
    const value = created.json.agentTokenValue;
    assert.ok(value.startsWith("syn_agent_"));
    // Seznam hodnotu nikdy nevrací (kopírovat jde jen při
    // vytvoření/rotaci) a v DB je jen hash, ne hodnota.
    const list = await req(f.base, "/v1/admin/agent-tokens", f.super);
    assert.equal(list.status, 200);
    assert.ok(!list.text.includes(value));
    const row = f.app.db.prepare(
      "SELECT * FROM agent_tokens WHERE id = ?",
    ).get(created.json.agentToken.id);
    assert.ok(!JSON.stringify(row).includes(value));
    assert.match(row.token_hash, /^[0-9a-f]{64}$/);
    // Omezený admin token nevydá ani s ALL a všemi právy.
    const limited = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...f.limited,
      body: { name: "sofie", subjectType: "agent",
        scopes: [...AGENT_SCOPES], allProjects: true },
    });
    assert.equal(limited.status, 403);
  } finally { f.app.close(); }
});

test("dobrovolník: ALL ani všechna práva server odmítne, vybraný projekt Sama projde validací", async () => {
  const f = await fixture();
  try {
    const all = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...f.super,
      body: { name: "dobrovolnik", subjectType: "volunteer",
        subjectId: "7", subjectEmail: "dobrovolnik@example.cz",
        scopes: ["control:read"], allProjects: true },
    });
    assert.equal(all.status, 400);
    assert.equal(all.json.error, "volunteer_all_projects_forbidden");
    const allScopes = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...f.super,
      body: { name: "dobrovolnik", subjectType: "volunteer",
        subjectId: "7", subjectEmail: "dobrovolnik@example.cz",
        scopes: [...AGENT_SCOPES], projectIds: [SAM] },
    });
    assert.equal(allScopes.status, 400);
    assert.ok(["volunteer_admin_write_forbidden",
      "volunteer_licences_read_forbidden"].includes(allScopes.json.error));
    const otherProject = await req(f.base, "/v1/admin/agent-tokens", {
      method: "POST", ...f.super,
      body: { name: "dobrovolnik", subjectType: "volunteer",
        subjectId: "7", subjectEmail: "dobrovolnik@example.cz",
        scopes: ["control:read"], projectIds: [MAT] },
    });
    assert.equal(otherProject.status, 400);
    assert.equal(otherProject.json.error,
      "volunteer_project_not_supported");
  } finally { f.app.close(); }
});
