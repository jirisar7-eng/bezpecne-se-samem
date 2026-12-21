/** Přepínače funkcí + administrace (1.19.0). */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
const tmp = mkdtempSync(join(tmpdir(), "mz-flags-"));
process.env.DATA_DIR = tmp;
process.env.CONTROL_BASE_URL = ""; // izolace od skutečného Controlu
process.env.ADMIN_TOKEN = "test-token-flags";
process.env.ADMIN_EMAILS = "sef@example.cz";
const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const server = await new Promise((r) => { const s = createApp().listen(0, "127.0.0.1", () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }); });
async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, { ...options, headers: { "content-type": "application/json", ...(options.headers ?? {}) } });
  return { status: res.status, body: await res.json() };
}
const admin = { "x-admin-token": "test-token-flags" };
test("veřejné čtení: SAFETY_EXIT výchozí vypnuté, ostatní zapnuté", async () => {
  const r = await req("/api/features");
  assert.equal(r.status, 200);
  assert.equal(r.body.flags.safetyExit, false);
  assert.equal(r.body.flags.freeCall, false); // 1.20.1: do revize výchozí vypnuté
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
});
test("admin seznam jen pro admina, běžný uživatel 403, nepřihlášený 401", async () => {
  assert.equal((await req("/api/admin/features")).status, 401);
  const reg = await req("/api/auth/register", { method: "POST", body: JSON.stringify({ email: "rodic@example.cz", password: "heslo12345", termsAccepted: true, termsVersion: "podminky-2026-12-15" }) });
  const denied = await req("/api/admin/features", { headers: { authorization: `Bearer ${reg.body.token}` } });
  assert.equal(denied.status, 403);
  const ok = await req("/api/admin/features", { headers: admin });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.features.some((f) => f.key === "safetyExit" && f.sensitive && !f.enabled));
  assert.ok(Array.isArray(ok.body.audit));
});
test("citlivá funkce bez potvrzení 409 a nic se nezmění, s potvrzením projde + audit", async () => {
  const no = await req("/api/admin/features/safetyExit", { method: "POST", headers: admin, body: JSON.stringify({ enabled: true }) });
  assert.equal(no.status, 409);
  assert.equal(no.body.code, "confirmation_required");
  assert.equal((await req("/api/features")).body.flags.safetyExit, false);
  const yes = await req("/api/admin/features/safetyExit", { method: "POST", headers: admin, body: JSON.stringify({ enabled: true, confirm: true }) });
  assert.equal(yes.status, 200);
  assert.equal(yes.body.feature.enabled, true);
  const list = await req("/api/admin/features", { headers: admin });
  assert.ok(list.body.audit.some((a) => a.target === "feature:safetyExit" && a.detail === "off->on"));
  // Vrátit do bezpečného stavu.
  await req("/api/admin/features/safetyExit", { method: "POST", headers: admin, body: JSON.stringify({ enabled: false, confirm: true }) });
});
test("neznámá funkce 404, neplatný stav 400", async () => {
  assert.equal((await req("/api/admin/features/neexistuje", { method: "POST", headers: admin, body: JSON.stringify({ enabled: true, confirm: true }) })).status, 404);
  assert.equal((await req("/api/admin/features/sync", { method: "POST", headers: admin, body: JSON.stringify({ enabled: "ano" }) })).status, 400);
});

test("server vynucuje vypnutou registraci a podněty", async () => {
  await req("/api/admin/features/registration", { method: "POST", headers: admin, body: JSON.stringify({ enabled: false, confirm: true }) });
  const reg = await req("/api/auth/register", { method: "POST", body: JSON.stringify({ email: "druhy@example.cz", password: "heslo12345", termsAccepted: true }) });
  assert.equal(reg.status, 403);
  assert.equal(reg.body.code, "feature_disabled");
  await req("/api/admin/features/registration", { method: "POST", headers: admin, body: JSON.stringify({ enabled: true, confirm: true }) });
  await req("/api/admin/features/feedback", { method: "POST", headers: admin, body: JSON.stringify({ enabled: false }) });
  const fb = await req("/api/feedback", { method: "POST", body: JSON.stringify({ text: "Podnět při vypnuté funkci." }) });
  assert.equal(fb.status, 403);
  assert.equal(fb.body.code, "feature_disabled");
  await req("/api/admin/features/feedback", { method: "POST", headers: admin, body: JSON.stringify({ enabled: true }) });
});
