/**
 * QA FAIL 2 (14. 12. 2026, prohlížeč): registrace učitele se
 * schválenou webovou licencí vytvořila druhou pending žádost
 * a limit 30 platil před ověřením e-mailu. Oprava: existující
 * žádost se neduplikuje a schválená licence se použije až po
 * ověření e-mailu účtu.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { TERMS_VERSION, createEmailVerificationToken } from "./server/auth.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-fail2-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-fail2-0123456789";
process.env.CONTROL_BASE_URL = "";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
test.after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }); });

async function req(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
function dbGet(sql, ...params) {
  const db = new DatabaseSync(dbPath);
  const out = db.prepare(sql).get(...params);
  db.close();
  return out;
}

test("schválená webová licence se neduplikuje a limit platí až po ověření e-mailu", async () => {
  const email = "ucitel-fail2@skola.cz";
  const seed = new DatabaseSync(dbPath);
  seed.prepare(
    `INSERT INTO license_requests (contact_email, organization_name, usage_type, status, email_verified_at, decided_at)
     VALUES (?, 'ZŠ Test', 'school', 'approved', datetime('now'), datetime('now'))`,
  ).run(email);
  seed.close();
  const r = await req("/api/auth/register", {
    email, password: "heslo-uzivatel-123",
    termsAccepted: true, termsVersion: TERMS_VERSION,
    parentGuardianDeclaration: true, usageTypes: ["school"],
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.deepEqual(r.body.pendingLicenseTypes, []);
  assert.deepEqual(r.body.approvedLicenseTypesAwaitingEmailVerification, ["school"]);
  assert.equal(dbGet("SELECT COUNT(*) AS n FROM license_requests WHERE contact_email = ?", email).n, 1);
  const before = JSON.parse(dbGet("SELECT usage_types AS u FROM users WHERE email = ?", email).u ?? "[]");
  assert.ok(!before.includes("school"), "limit 30 před ověřením e-mailu neplatí");
  const db = new DatabaseSync(dbPath);
  const userId = db.prepare("SELECT id FROM users WHERE email = ?").get(email).id;
  const token = createEmailVerificationToken(db, userId);
  db.close();
  const v = await req("/api/auth/verify-email", { token });
  assert.equal(v.status, 200, JSON.stringify(v.body));
  const after = JSON.parse(dbGet("SELECT usage_types AS u FROM users WHERE email = ?", email).u ?? "[]");
  assert.ok(after.includes("school"), "po ověření e-mailu licence platí");
  assert.equal(dbGet("SELECT COUNT(*) AS n FROM license_requests WHERE contact_email = ?", email).n, 1);
});

test("pending webová žádost se při registraci neduplikuje, jen naváže", async () => {
  const email = "ucitel-fail2b@skola.cz";
  const seed = new DatabaseSync(dbPath);
  seed.prepare(
    `INSERT INTO license_requests (contact_email, organization_name, usage_type, status, email_verified_at)
     VALUES (?, 'ZŠ Test', 'school', 'pending', datetime('now'))`,
  ).run(email);
  seed.close();
  const r = await req("/api/auth/register", {
    email, password: "heslo-uzivatel-123",
    termsAccepted: true, termsVersion: TERMS_VERSION,
    parentGuardianDeclaration: true, usageTypes: ["school"],
  });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.deepEqual(r.body.pendingLicenseTypes, ["school"]);
  const rows = dbGet("SELECT COUNT(*) AS n, MAX(user_id) AS uid FROM license_requests WHERE contact_email = ?", email);
  assert.equal(rows.n, 1);
  assert.ok(rows.uid, "žádost navázaná na účet");
});
