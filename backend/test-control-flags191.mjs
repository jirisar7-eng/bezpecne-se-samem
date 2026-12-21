/** Vynucení přepínačů z Controlu v backendu (1.19.1). */
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// Stub Controlu: freeCall a registration vypnuté.
const control = createServer((req, res) => {
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ ok: true, features: { safetyExit: false, freeCall: false, serverAi: true, sync: true, feedback: true, registration: false } }));
});
await new Promise((r) => control.listen(0, "127.0.0.1", r));
process.env.CONTROL_BASE_URL = `http://127.0.0.1:${control.address().port}`;
const tmp = mkdtempSync(join(tmpdir(), "mz-ctlflags-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-token-ctlflags";
const { createApp } = await import("./server.mjs");
const server = await new Promise((r) => { const s = createApp().listen(0, "127.0.0.1", () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); control.close(); rmSync(tmp, { recursive: true, force: true }); });
test("Control vypnutá registrace a freeCall platí i na serveru", async () => {
  const flags = await (await fetch(`${base}/api/features`)).json();
  assert.equal(flags.flags.registration, false);
  assert.equal(flags.flags.freeCall, false);
  assert.equal(flags.flags.serverAi, true);
  const reg = await fetch(`${base}/api/auth/register`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "x@example.cz", password: "heslo12345", termsAccepted: true, termsVersion: "podminky-2026-12-15" }) });
  assert.equal(reg.status, 403);
  assert.equal((await reg.json()).code, "feature_disabled");
});
