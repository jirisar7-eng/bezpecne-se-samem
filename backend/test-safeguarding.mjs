/**
 * Safeguarding dobrovolníků + GDPR evidence souhlasu rodiče:
 * věková hranice ČR 15 / SR 16, prohlášení zákonného zástupce,
 * evidence souhlasu (jazyk/země/role), školení a ověření
 * totožnosti podle role vč. expirace, zákaz soukromého kontaktu
 * s dítětem pro všechny role.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { TERMS_VERSION, createSession, hashPassword } from "./server/auth.mjs";
import { acceptVolunteerAgreement, decideVolunteerAgreement, volunteerDocuments } from "./server/volunteer.mjs";
import {
  CHILD_CONSENT_AGE,
  ROLE_SAFEGUARDING_REQUIREMENTS,
  recordIdentityVerification,
  recordVolunteerTraining,
  requiresParentalConsent,
  safeguardingStatus,
} from "./server/safeguarding.mjs";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-safeguarding-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-safeguarding";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");
const adminToken = { "x-admin-token": "test-admin-token-safeguarding" };

test.after(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: res.status, body };
}

function makeUser(email, { agreement = true } = {}) {
  const db = new DatabaseSync(dbPath);
  const info = db
    .prepare(
      `INSERT INTO users (email, password_hash, email_verified_at, terms_accepted_at, terms_version)
       VALUES (?, ?, ?, datetime('now'), ?)`,
    )
    .run(email, hashPassword("heslo-safeguarding-123"), new Date().toISOString(), TERMS_VERSION);
  const userId = Number(info.lastInsertRowid);
  if (agreement) { const a = acceptVolunteerAgreement(db, userId, { language: "cs" });
      decideVolunteerAgreement(db, a.agreement.id, "approved", "test-setup"); }
  const token = createSession(db, userId);
  db.close();
  return { userId, email, auth: { authorization: `Bearer ${token}` } };
}

test("věková hranice souhlasu dítěte: ČR 15, SR 16, neznámá země fail-closed", () => {
  assert.deepEqual(CHILD_CONSENT_AGE, { cz: 15, sk: 16 });
  assert.equal(requiresParentalConsent("cz", 14), true);
  assert.equal(requiresParentalConsent("cz", 15), false);
  assert.equal(requiresParentalConsent("sk", 15), true);
  assert.equal(requiresParentalConsent("sk", 16), false);
  assert.equal(requiresParentalConsent("xx", 15), true);
  assert.equal(requiresParentalConsent("cz", null), true);
});

test("žádná role neopravňuje ke kontaktu s dítětem; kodex to říká výslovně", () => {
  for (const [role, reqs] of Object.entries(ROLE_SAFEGUARDING_REQUIREMENTS)) {
    assert.equal(reqs.childContact, "prohibited", role);
  }
  for (const lang of ["cs", "sk"]) {
    const docs = volunteerDocuments(lang);
    assert.match(docs.codex, /soukrom| súkrom/);
    assert.match(docs.agreement, /12 měsíců|12 mesiacov/);
  }
});

test("role bez školení nejde udělit; po školení ano, moderator navíc ověření totožnosti", async () => {
  const user = makeUser("skoleni@example.cz");
  const denied = await req(`/api/volunteer-admin/roles/${user.userId}`, {
    method: "POST", headers: adminToken, body: JSON.stringify({ role: "volunteer" }),
  });
  assert.equal(denied.status, 409);
  assert.equal(denied.body.code, "training_incomplete");
  assert.deepEqual(denied.body.safeguarding.missingTraining, ["safeguarding_basics"]);

  const badModule = await req(`/api/volunteer-admin/training/${user.userId}`, {
    method: "POST", headers: adminToken, body: JSON.stringify({ module: "neexistuje" }),
  });
  assert.equal(badModule.status, 400);

  for (const module of ["safeguarding_basics", "gdpr_privacy", "incident_response"]) {
    const r = await req(`/api/volunteer-admin/training/${user.userId}`, {
      method: "POST", headers: adminToken, body: JSON.stringify({ module }),
    });
    assert.equal(r.status, 200, module);
    assert.ok(r.body.training.expiresAt > r.body.training.completedAt);
  }
  const modDenied = await req(`/api/volunteer-admin/roles/${user.userId}`, {
    method: "POST", headers: adminToken, body: JSON.stringify({ role: "moderator" }),
  });
  assert.equal(modDenied.status, 409);
  assert.equal(modDenied.body.code, "identity_not_verified");

  const identity = await req(`/api/volunteer-admin/identity/${user.userId}`, {
    method: "POST", headers: adminToken,
    body: JSON.stringify({ method: "coordinator_video_call" }),
  });
  assert.equal(identity.status, 200);
  // Evidence neobsahuje kopii ani číslo dokladu.
  assert.deepEqual(Object.keys(identity.body.identity).sort(),
    ["expiresAt", "id", "method", "verifiedAt"]);

  const granted = await req(`/api/volunteer-admin/roles/${user.userId}`, {
    method: "POST", headers: adminToken, body: JSON.stringify({ role: "moderator" }),
  });
  assert.equal(granted.status, 200);
  const me = await req("/api/volunteer-admin/me", { headers: user.auth });
  assert.equal(me.status, 200);
  assert.equal(me.body.childContact, "prohibited");
  assert.equal(me.body.safeguarding.ok, true);
});

test("vypršené školení přístup okamžitě zavře (fail-closed)", async () => {
  const user = makeUser("expirace@example.cz");
  const db = new DatabaseSync(dbPath);
  const old = new Date(Date.now() - 400 * 24 * 3600 * 1000).toISOString();
  recordVolunteerTraining(db, user.userId, "safeguarding_basics", "test", { completedAt: old });
  const status = safeguardingStatus(db, user.userId, "volunteer");
  db.close();
  assert.equal(status.ok, false);
  assert.deepEqual(status.expiredTraining, ["safeguarding_basics"]);
  const denied = await req(`/api/volunteer-admin/roles/${user.userId}`, {
    method: "POST", headers: adminToken, body: JSON.stringify({ role: "volunteer" }),
  });
  assert.equal(denied.status, 409);
  assert.equal(denied.body.code, "training_incomplete");
});

test("souhlas za dítě bez prohlášení zákonného zástupce nejde udělit, odvolat jde vždy", async () => {
  const user = makeUser("rodic@example.cz", { agreement: false });
  const denied = await req("/api/consent", {
    method: "POST", headers: user.auth,
    body: JSON.stringify({ kind: "sync_storage", consent: true, consentVersion: "sync-test" }),
  });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.code, "parental_declaration_required");
  assert.deepEqual(denied.body.childConsentAge, { cz: 15, sk: 16 });

  const granted = await req("/api/consent", {
    method: "POST", headers: user.auth,
    body: JSON.stringify({
      kind: "sync_storage", consent: true, consentVersion: "sync-test",
      parentGuardianDeclaration: true, language: "sk", country: "sk",
    }),
  });
  assert.equal(granted.status, 200);

  const revoked = await req("/api/consent", {
    method: "POST", headers: user.auth,
    body: JSON.stringify({ kind: "sync_storage", consent: false, consentVersion: "sync-test" }),
  });
  assert.equal(revoked.status, 200);

  // Evidence v DB: jazyk, země, role, prohlášení; žádná IP.
  const db = new DatabaseSync(dbPath);
  const rows = db
    .prepare(
      `SELECT kind, granted, consent_version AS v, language, country,
              actor_role AS actorRole, parental_declaration AS decl
         FROM consent_records WHERE user_id = ? ORDER BY rowid`,
    )
    .all(user.userId);
  const declared = db
    .prepare("SELECT parent_guardian_declared_at AS at FROM users WHERE id = ?")
    .get(user.userId);
  db.close();
  assert.equal(rows.length, 2);
  assert.deepEqual(
    { ...rows[0] },
    { kind: "sync_storage", granted: 1, v: "sync-test", language: "sk", country: "sk", actorRole: "parent_guardian", decl: 1 },
  );
  assert.equal(rows[1].granted, 0);
  assert.ok(declared.at);
});

test("registrace s výslovným odmítnutím prohlášení účet nezaloží", async () => {
  const r = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: "dite@example.cz", password: "heslo-dite-12345",
      termsAccepted: true, termsVersion: TERMS_VERSION,
      parentGuardianDeclaration: false,
    }),
  });
  assert.equal(r.status, 400);
  assert.equal(r.body.code, "parental_declaration_required");
});
