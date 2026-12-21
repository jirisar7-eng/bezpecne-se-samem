/**
 * Testy RBAC rolí (1.18.15, ověření e-mailu 1.18.17) — role
 * user/admin, první admin přes ADMIN_EMAILS až po ověření
 * e-mailu, admin endpointy se session admina vedle ADMIN_TOKEN,
 * správa rolí jen adminem, posledního admina nejde snížit.
 * Ověření se tu simuluje zápisem do DB (tok přes e-mail testuje
 * test-mail.mjs a test-bezpecnost1817.mjs).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-rbac-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token";
process.env.ADMIN_EMAILS = "sef@example.cz, druhy@example.cz";

const { createApp } = await import("./server.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;

test.after(() => {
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
const bearer = (token) => ({ authorization: `Bearer ${token}` });
async function register(email) {
  return req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password: "heslo12345", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
  });
}

let adminToken;
let userToken;
let userId;
let adminId;

/** Simulace ověření e-mailu odkazem (zápis přímo do testovací DB). */
function markVerified(email) {
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  db.prepare("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?").run(email);
  db.close();
}
async function login(email) {
  return req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password: "heslo12345", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
  });
}

test("registrace: bez ověření e-mailu není admin ani e-mail z ADMIN_EMAILS", async () => {
  const admin = await register("sef@example.cz");
  assert.equal(admin.status, 201);
  assert.equal(admin.body.role, "user", "registrace sama admina nedá (1.18.17)");
  assert.equal(admin.body.emailVerified, false);

  const user = await register("rodic@example.cz");
  assert.equal(user.status, 201);
  assert.equal(user.body.role, "user");
  assert.equal(user.body.emailVerified, false);
  userToken = user.body.token;

  const meUnverified = await req("/api/auth/me", { headers: bearer(admin.body.token) });
  assert.equal(meUnverified.body.role, "user");
  assert.equal(meUnverified.body.emailVerified, false);
  const pendingUnverified = await req("/api/feedback/pending", {
    headers: bearer(admin.body.token),
  });
  assert.equal(pendingUnverified.status, 403);

  // Po ověření e-mailu dostane účet z ADMIN_EMAILS roli admin.
  markVerified("sef@example.cz");
  const loginAdmin = await login("sef@example.cz");
  assert.equal(loginAdmin.body.role, "admin");
  assert.equal(loginAdmin.body.emailVerified, true);
  adminToken = loginAdmin.body.token;

  const meAdmin = await req("/api/auth/me", { headers: bearer(adminToken) });
  assert.equal(meAdmin.body.role, "admin");
  const meUser = await req("/api/auth/me", { headers: bearer(userToken) });
  assert.equal(meUser.body.role, "user");
  assert.equal(meUser.body.emailVerified, false);
});

test("admin endpointy: session admina ano, běžný uživatel 403, bez přihlášení 401, ADMIN_TOKEN dál funguje", async () => {
  const asAdmin = await req("/api/feedback/pending", { headers: bearer(adminToken) });
  assert.equal(asAdmin.status, 200);
  const asUser = await req("/api/feedback/pending", { headers: bearer(userToken) });
  assert.equal(asUser.status, 403);
  const anon = await req("/api/feedback/pending");
  assert.equal(anon.status, 401);
  const viaToken = await req("/api/feedback/pending", {
    headers: { "x-admin-token": "test-admin-token" },
  });
  assert.equal(viaToken.status, 200);
  const wrongToken = await req("/api/feedback/pending", {
    headers: { "x-admin-token": "spatne" },
  });
  assert.equal(wrongToken.status, 401);
});

test("správa rolí: seznam a povýšení jen adminem", async () => {
  const listAsUser = await req("/api/admin/users", { headers: bearer(userToken) });
  assert.equal(listAsUser.status, 403);

  const list = await req("/api/admin/users", { headers: bearer(adminToken) });
  assert.equal(list.status, 200);
  assert.equal(list.body.users.length, 2);
  userId = list.body.users.find((u) => u.email === "rodic@example.cz").id;
  adminId = list.body.users.find((u) => u.email === "sef@example.cz").id;

  const promoteAsUser = await req(`/api/admin/users/${userId}/role`, {
    method: "POST",
    headers: bearer(userToken),
    body: JSON.stringify({ role: "admin" }),
  });
  assert.equal(promoteAsUser.status, 403);

  const badRole = await req(`/api/admin/users/${userId}/role`, {
    method: "POST",
    headers: bearer(adminToken),
    body: JSON.stringify({ role: "superadmin" }),
  });
  assert.equal(badRole.status, 400);

  const missing = await req("/api/admin/users/99999/role", {
    method: "POST",
    headers: bearer(adminToken),
    body: JSON.stringify({ role: "admin" }),
  });
  assert.equal(missing.status, 404);

  // Neověřeného uživatele povýšit nejde (1.18.17).
  const promoteUnverified = await req(`/api/admin/users/${userId}/role`, {
    method: "POST",
    headers: bearer(adminToken),
    body: JSON.stringify({ role: "admin" }),
  });
  assert.equal(promoteUnverified.status, 409);
  assert.equal(promoteUnverified.body.code, "email_not_verified");

  markVerified("rodic@example.cz");
  const promote = await req(`/api/admin/users/${userId}/role`, {
    method: "POST",
    headers: bearer(adminToken),
    body: JSON.stringify({ role: "admin" }),
  });
  assert.equal(promote.status, 200);
  assert.equal(promote.body.user.role, "admin");

  // Povýšený uživatel má admin přístup hned, bez nového přihlášení.
  const nowAdmin = await req("/api/tickets/pending", { headers: bearer(userToken) });
  assert.equal(nowAdmin.status, 200);
});

test("snížení role a ochrana posledního admina", async () => {
  const demote = await req(`/api/admin/users/${userId}/role`, {
    method: "POST",
    headers: bearer(adminToken),
    body: JSON.stringify({ role: "user" }),
  });
  assert.equal(demote.status, 200);

  const lastAdmin = await req(`/api/admin/users/${adminId}/role`, {
    method: "POST",
    headers: bearer(adminToken),
    body: JSON.stringify({ role: "user" }),
  });
  assert.equal(lastAdmin.status, 409);

  // Ani přes ADMIN_TOKEN nejde snížit posledního admina.
  const lastViaToken = await req(`/api/admin/users/${adminId}/role`, {
    method: "POST",
    headers: { "x-admin-token": "test-admin-token" },
    body: JSON.stringify({ role: "user" }),
  });
  assert.equal(lastViaToken.status, 409);
});

test("přihlášení vrací roli a ověření", async () => {
  const res = await login("sef@example.cz");
  assert.equal(res.status, 200);
  assert.equal(res.body.role, "admin");
  assert.equal(res.body.emailVerified, true);
});
