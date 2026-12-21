/** Odeslání záznamů hovorů k vylepšení odpovědí (1.19.1). */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const tmp = mkdtempSync(join(tmpdir(), "mz-logrep-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-token-logrep";
const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const server = await new Promise((r) => { const s = createApp().listen(0, "127.0.0.1", () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }); });
async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, { ...options, headers: { "content-type": "application/json", ...(options.headers ?? {}) } });
  return { status: res.status, body: await res.json() };
}
const admin = { "x-admin-token": "test-token-logrep" };
const payload = {
  consent: true, appVersion: "1.19.1", language: "cs",
  logs: [{ kind: "free", line: "112", personaName: "Operátor Sam", day: "2026-12-13",
    profileName: "Tajné Jméno", profileId: "p1",
    entries: [{ role: "child", text: "Hoří, volejte 606 123 456 nebo a@b.cz" },
              { role: "dispatcher", text: "Kde jsi?", source: "ai" }] }],
};
test("bez souhlasu 400, se souhlasem uloží anonymizovaně", async () => {
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
  assert.equal((await req("/api/call-log-reports", { method: "POST", body: JSON.stringify({ ...payload, consent: false }) })).status, 400);
  const ok = await req("/api/call-log-reports", { method: "POST", body: JSON.stringify(payload) });
  assert.equal(ok.status, 201);
  assert.equal((await req("/api/admin/call-log-reports")).status, 401);
  const list = await req("/api/admin/call-log-reports", { headers: admin });
  assert.equal(list.body.reports.length, 1);
  const detail = await req(`/api/admin/call-log-reports/${ok.body.id}`, { headers: admin });
  const text = JSON.stringify(detail.body.report.logs);
  assert.ok(!text.includes("Tajné") && !text.includes("606") && !text.includes("a@b.cz"), text);
  assert.ok(text.includes("[TELEFON]") && text.includes("[E-MAIL]"));
  const del = await req(`/api/admin/call-log-reports/${ok.body.id}`, { method: "DELETE", headers: admin });
  assert.equal(del.status, 200);
  assert.equal((await req("/api/admin/call-log-reports", { headers: admin })).body.reports.length, 0);
});
