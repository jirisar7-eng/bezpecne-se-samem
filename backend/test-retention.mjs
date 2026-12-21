/**
 * Testy retence a zálohy backendu (1.15.4) — node:test, bez externích závislostí.
 * Spustí server na náhodném portu s dočasnou databází a ověří:
 * - kontakt se po vyřízení podnětu smaže (anonymizace),
 * - purge smaže jen prošlé záznamy podle retence (schválený 365 dnů,
 *   zamítnutý 30 dnů, události 730 dnů), čekající nechá,
 * - záloha přes VACUUM INTO a obnova kopírováním vrátí všechna data.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-retention-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-token-123";

const { createApp, purgeExpired, RETENTION_DAYS } = await import("./server.mjs");

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
const dbPath = join(tmp, "maly-zachranar.db");

test.after(() => {
  server.closeAllConnections?.();
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  return { status: res.status, body: await res.json() };
}

function openDb() {
  return new DatabaseSync(dbPath);
}

test("kontakt se po schválení podnětu smaže z databáze", async () => {
  const created = await req("/api/feedback", {
    method: "POST",
    body: JSON.stringify({
      text: "Podnět s kontaktem, který se po vyřízení smaže.",
      contact: "rodic@example.cz",
      publishConsent: true,
    }),
  });
  assert.equal(created.status, 201);
  const id = created.body.id;

  // Před vyřízením je kontakt v čekajících (moderace ho potřebuje).
  const pending = await req("/api/feedback/pending", {
    headers: { "x-admin-token": "test-token-123" },
  });
  const row = pending.body.feedback.find((f) => f.id === id);
  assert.equal(row.contact, "rodic@example.cz");

  const approved = await req(`/api/feedback/${id}/approve`, {
    method: "POST",
    body: "{}",
    headers: { "x-admin-token": "test-token-123" },
  });
  assert.equal(approved.status, 200);

  // Po vyřízení je kontakt pryč a je zapsán čas vyřízení.
  const db = openDb();
  try {
    const after = db.prepare("SELECT contact, decided_at AS decidedAt, status FROM feedback WHERE id = ?").get(id);
    assert.equal(after.contact, null);
    assert.equal(after.status, "approved");
    assert.ok(after.decidedAt, "decided_at má být vyplněné");
  } finally {
    db.close();
  }
});

test("purge smaže jen prošlé záznamy podle retence", async () => {
  const db = openDb();
  try {
    // Staré záznamy vložené přímo s upraveným created_at.
    const oldApproved = new Date(Date.now() - (RETENTION_DAYS.feedbackApproved + 5) * 86400000)
      .toISOString().slice(0, 19).replace("T", " ");
    const oldRejected = new Date(Date.now() - (RETENTION_DAYS.feedbackRejected + 5) * 86400000)
      .toISOString().slice(0, 19).replace("T", " ");
    const oldEvent = new Date(Date.now() - (RETENTION_DAYS.events + 5) * 86400000)
      .toISOString().slice(0, 19).replace("T", " ");
    db.prepare(
      "INSERT INTO feedback (text, contact, publish_consent, status, created_at) VALUES (?, NULL, 1, 'approved', ?)",
    ).run("Starý schválený podnět k promazání.", oldApproved);
    db.prepare(
      "INSERT INTO feedback (text, contact, publish_consent, status, created_at) VALUES (?, NULL, 1, 'rejected', ?)",
    ).run("Starý zamítnutý podnět k promazání.", oldRejected);
    db.prepare("INSERT INTO feedback (text, contact, publish_consent, status) VALUES (?, NULL, 1, 'pending')")
      .run("Čekající podnět, který se mazat nesmí.");
    db.prepare("INSERT INTO events (type, app_version, created_at) VALUES ('visit', '1.15.4', ?)")
      .run(oldEvent);
    db.prepare("INSERT INTO events (type, app_version) VALUES ('visit', '1.15.4')").run();
  } finally {
    db.close();
  }

  const purged = await req("/api/admin/purge", {
    method: "POST",
    body: "{}",
    headers: { "x-admin-token": "test-token-123" },
  });
  assert.equal(purged.status, 200);
  assert.equal(purged.body.purged.feedbackApproved, 1);
  assert.equal(purged.body.purged.feedbackRejected, 1);
  assert.equal(purged.body.purged.events, 1);

  // Čekající podnět a čerstvá událost zůstaly.
  const db2 = openDb();
  try {
    const pending = db2.prepare("SELECT COUNT(*) AS n FROM feedback WHERE status = 'pending'").get();
    assert.equal(pending.n, 1);
    const events = db2.prepare("SELECT COUNT(*) AS n FROM events").get();
    assert.equal(events.n, 1);
  } finally {
    db2.close();
  }

  // purgeExpired je čistá funkce — jde volat i přímo.
  const directDb = openDb();
  try {
    const direct = purgeExpired(directDb);
    assert.equal(direct.feedbackApproved, 0);
    assert.equal(direct.feedbackRejected, 0);
    assert.equal(direct.events, 0);
    // BE-071: klíče expirovaných tokenů/sessions jsou v výsledku.
    for (const k of ["sessions","resetTokens","emailVerificationTokens","passkeyChallenges","googleOauthStates","googleLoginCodes","oauthStates","adminAuditLog"]) {
      assert.equal(typeof direct[k], "number", k);
    }
  } finally {
    directDb.close();
  }
});

test("záloha (VACUUM INTO) a obnova vrátí všechna data", async () => {
  // Nějaká data: událost + schválený podnět.
  const event = await req("/api/stats/event", {
    method: "POST",
    body: JSON.stringify({ type: "training_completed", scenarioId: "pozar", appVersion: "1.15.4" }),
  });
  assert.equal(event.status, 202);
  const created = await req("/api/feedback", {
    method: "POST",
    body: JSON.stringify({ text: "Podnět pro zálohu, dostatečně dlouhý text.", publishConsent: true }),
  });
  assert.equal(created.status, 201);

  // VACUUM INTO = konzistentní snímek včetně WAL transakcí, i za běhu.
  const backupPath = join(tmp, "backup.db");
  const db = openDb();
  try {
    db.exec(`VACUUM INTO '${backupPath.replace(/'/g, "''")}'`);
  } finally {
    db.close();
  }
  assert.ok(existsSync(backupPath));

  // Obnova = otevření záložního souboru jako databáze.
  const restored = new DatabaseSync(backupPath, { readOnly: true });
  try {
    const events = restored.prepare("SELECT type, scenario_id AS scenarioId FROM events WHERE type = 'training_completed'").all();
    assert.equal(events.length, 1);
    assert.equal(events[0].scenarioId, "pozar");
    const feedback = restored.prepare("SELECT text FROM feedback WHERE text LIKE 'Podnět pro zálohu%'").all();
    assert.equal(feedback.length, 1);
  } finally {
    restored.close();
  }
});

// BE-071/BE-072/KOD-007 (1.18.21): purge maže expirované tokeny,
// admin akce se zapisuje do audit logu, schéma má user_version.
test("purge smaže expirované sessions/tokeny a zapíše audit log", async () => {
  const d = openDb();
  try {
    assert.equal(Number(d.prepare("PRAGMA user_version").get().user_version), 17); // 17 = šablony odpovědí podpory
    d.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)").run("purge@test.local", "x");
    const uid = d.prepare("SELECT id FROM users WHERE email = ?").get("purge@test.local").id;
    d.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '-1 day'))").run("old-session", uid);
    d.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '+1 day'))").run("new-session", uid);
    d.prepare("INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, datetime('now', '-1 hour'))").run("old-reset", uid);
  } finally { d.close(); }
  const purged = await req("/api/admin/purge", { method: "POST", headers: { "x-admin-token": "test-token-123" }, body: "{}" });
  assert.equal(purged.status, 200);
  assert.equal(purged.body.purged.sessions, 1);
  assert.equal(purged.body.purged.resetTokens, 1);
  const d2 = openDb();
  try {
    assert.equal(d2.prepare("SELECT COUNT(*) AS n FROM sessions").get().n, 1);
    const audit = d2.prepare("SELECT actor, action FROM admin_audit_log ORDER BY id DESC LIMIT 1").get();
    assert.equal(audit.action, "admin.purge");
    assert.equal(audit.actor, "token");
  } finally { d2.close(); }
});
