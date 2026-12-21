/**
 * Testy serverové cesty AI a účtů (1.16.0) — node:test, bez externích závislostí.
 * Spustí server na náhodném portu s dočasnou databází a projde:
 * registrace/přihlášení → souhlas → /api/ai/chat (401/403/200, redakce,
 * validace, rate limit) → OAuth ChatGPT endpointy → reset hesla → výmaz účtu.
 *
 * Poskytovatel Groq je nahrazený místním stub serverem přes env
 * GROQ_API_BASE — žádný skutečný klíč ani síť ven.
 */
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Stub Groq: chová se jako OpenAI-kompatibilní chat completions.
let stubMode = "ok"; // "ok" | "fallback404" | "badReply"
let lastStubBody = null;
const stub = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
  });
  req.on("end", () => {
    lastStubBody = raw;
    let body = {};
    try {
      body = JSON.parse(raw);
    } catch {
      // Neplatný JSON — stub odpoví 400.
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "bad json" }));
      return;
    }
    if (stubMode === "fallback404" && body.model === "openai/gpt-oss-20b") {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "model not found" } }));
      return;
    }
    const reply =
      stubMode === "badReply" ? "Pomoc už jede k vám." : "Dobře, rozumím. Děkuji, že jsi zavolal/a.";
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ choices: [{ message: { content: reply } }] }));
  });
});
await new Promise((resolve) => stub.listen(0, "127.0.0.1", resolve));
const stubPort = stub.address().port;

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-ai160-"));
process.env.DATA_DIR = tmp;
// Izolace od skutečného Controlu: flagy jen lokální (freeCall=false).
process.env.CONTROL_BASE_URL = "";
process.env.ADMIN_TOKEN = "test-admin-token";
process.env.GROQ_API_KEY = "test-groq-key";
process.env.GROQ_API_BASE = `http://127.0.0.1:${stubPort}`;

// Dynamický import až po nastavení env — server.mjs čte env při načtení.
const { createApp } = await import("./server.mjs");

const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;

test.after(() => {
  server.close();
  stub.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { _raw: text };
  }
  return { status: res.status, body };
}

async function register(email, password = "tajne-heslo-123") {
  return req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
  });
}

test("registrace: 201 + token, duplikát 409, krátké heslo 400, špatný e-mail 400", async () => {
  const first = await register("rodic@example.cz");
  assert.equal(first.status, 201);
  assert.equal(first.body.ok, true);
  assert.match(first.body.token, /^[0-9a-f]{64}$/);
  assert.equal(first.body.email, "rodic@example.cz");

  const dup = await register("rodic@example.cz");
  assert.equal(dup.status, 409);
  const short = await register("jiny@example.cz", "kratke");
  assert.equal(short.status, 400);
  const badEmail = await register("neni-email");
  assert.equal(badEmail.status, 400);
});

test("přihlášení: špatné heslo 401, správné 200 + token", async () => {
  const wrong = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "rodic@example.cz", password: "spatne-heslo", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
  });
  assert.equal(wrong.status, 401);
  const ok = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "rodic@example.cz", password: "tajne-heslo-123", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
  });
  assert.equal(ok.status, 200);
  assert.match(ok.body.token, /^[0-9a-f]{64}$/);
});

let token = "";
test("přihlášení pro další testy", async () => {
  const { body } = await req("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "rodic@example.cz", password: "tajne-heslo-123", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
  });
  token = body.token;
  assert.ok(token);
});

const auth = () => ({ Authorization: `Bearer ${token}` });

test("/api/ai/chat bez přihlášení 401, bez souhlasu 403", async () => {
  const noAuth = await req("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify({ provider: "groq", scenarioId: "alergie", stepId: "co", optionIndex: 0, systemPrompt: "Jsi dispečer.", history: [{ role: "user", text: "Hoří u nás doma." }] }),
  });
  assert.equal(noAuth.status, 401);

  const noConsent = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "groq", scenarioId: "alergie", stepId: "co", optionIndex: 0, systemPrompt: "Jsi dispečer.", history: [{ role: "user", text: "Hoří u nás doma." }] }),
  });
  assert.equal(noConsent.status, 403);
});

test("SEC-022: neověřený účet + souhlas → /api/ai/chat 403 email_not_verified, poskytovatel se nevolá", async () => {
  const consent = await req("/api/consent", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ consent: true, parentGuardianDeclaration: true }),
  });
  assert.equal(consent.status, 200);
  assert.equal(consent.body.consent, true);
  lastStubBody = null;
  const chat = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "groq", history: [{ role: "user", text: "Hoří u nás doma." }] }),
  });
  assert.equal(chat.status, 403);
  assert.equal(chat.body.code, "email_not_verified");
  assert.equal(lastStubBody, null, "poskytovatel se pro neověřený účet nesmí volat");
  // Simulace ověření e-mailu odkazem (tok e-mailem testuje test-mail).
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  db.prepare("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?").run(
    "rodic@example.cz",
  );
  db.close();
});

test("souhlas + ověřený účet + /api/ai/chat přes stub Groq 200, server rediguje telefon a e-mail", async () => {

  stubMode = "ok";
  const chat = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({
      provider: "groq",
      scenarioId: "alergie", stepId: "co", optionIndex: 0,
      systemPrompt: "Jsi cvičný dispečer.",
      history: [
        { role: "user", text: "Bydlím na Slunečná 12, volej mi na 602 123 456 nebo napiš na jan@example.cz." },
      ],
    }),
  });
  assert.equal(chat.status, 200);
  assert.equal(chat.body.ok, true);
  assert.equal(chat.body.reply, "Dobře, rozumím. Děkuji, že jsi zavolal/a.");
  // Serverová redakce: telefon ani e-mail nesmí odejít ke stub poskytovateli.
  assert.ok(lastStubBody !== null);
  assert.ok(!lastStubBody.includes("602"), "stub body nesmí obsahovat telefon");
  assert.ok(!lastStubBody.includes("jan@example.cz"), "stub body nesmí obsahovat e-mail");
  const parsed = JSON.parse(lastStubBody);
  assert.equal(parsed.model, "openai/gpt-oss-20b");
  assert.equal(parsed.messages[0].role, "system");
});

test("/api/ai/chat: neplatná odpověď poskytovatele → 502 (serverová validace)", async () => {
  stubMode = "badReply";
  const chat = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "groq", scenarioId: "alergie", stepId: "co", optionIndex: 0, systemPrompt: "Jsi dispečer.", history: [{ role: "user", text: "Hoří u nás doma." }] }),
  });
  assert.equal(chat.status, 502);
  stubMode = "ok";
});

test("/api/ai/chat: 404 primárního modelu Groq → náhradní model 120b", async () => {
  stubMode = "fallback404";
  const chat = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "groq", scenarioId: "alergie", stepId: "co", optionIndex: 0, systemPrompt: "Jsi dispečer.", history: [{ role: "user", text: "Hoří u nás doma." }] }),
  });
  assert.equal(chat.status, 200);
  assert.equal(chat.body.reply, "Dobře, rozumím. Děkuji, že jsi zavolal/a.");
  const parsed = JSON.parse(lastStubBody);
  assert.equal(parsed.model, "openai/gpt-oss-120b");
  stubMode = "ok";
});

test("/api/ai/chat: chatgpt bez připojeného účtu 403", async () => {
  const chat = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "chatgpt", scenarioId: "alergie", stepId: "co", optionIndex: 0, systemPrompt: "Jsi dispečer.", history: [{ role: "user", text: "Hoří u nás doma." }] }),
  });
  assert.equal(chat.status, 403);
});

test("/api/ai/chat: neznámý poskytovatel a neplatné tělo 400", async () => {
  const badProvider = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "claude", systemPrompt: "Jsi dispečer.", history: [{ role: "user", text: "Hoří u nás doma." }] }),
  });
  assert.equal(badProvider.status, 400);
  const badHistory = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "groq", systemPrompt: "Jsi dispečer.", history: "nepole" }),
  });
  assert.equal(badHistory.status, 400);
});

test("rate limit /api/ai/chat: 21. dotaz za minutu → 429", async () => {
  // Nový uživatel, aby se nepočítaly předchozí hovory.
  const reg = await register("rychly@example.cz");
  assert.equal(reg.status, 201);
  const fastToken = reg.body.token;
  // SEC-022: serverová AI jen pro ověřený účet.
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  db.prepare("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?").run(
    "rychly@example.cz",
  );
  db.close();
  await req("/api/consent", {
    method: "POST",
    headers: { Authorization: `Bearer ${fastToken}` },
    body: JSON.stringify({ consent: true, parentGuardianDeclaration: true }),
  });
  let lastStatus = 0;
  for (let i = 0; i < 21; i += 1) {
    const r = await req("/api/ai/chat", {
      method: "POST",
      headers: { Authorization: `Bearer ${fastToken}` },
      body: JSON.stringify({ provider: "groq", scenarioId: "alergie", stepId: "co", optionIndex: 0, systemPrompt: "Jsi dispečer.", history: [{ role: "user", text: "Hoří u nás doma." }] }),
    });
    lastStatus = r.status;
  }
  assert.equal(lastStatus, 429);
});

test("OAuth ChatGPT: authorize bez přihlášení 401, neověřený 403, ověřený poctivě 503 (UCET-025)", async () => {
  const noAuth = await req("/api/oauth/chatgpt/authorize");
  assert.equal(noAuth.status, 401);
  // rodic@example.cz je od SEC-022 testu ověřený — ověření dočasně
  // zrušíme v DB (další registrace by překročila auth rate limit).
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  db.prepare("UPDATE users SET email_verified_at = NULL WHERE email = ?").run("rodic@example.cz");
  const unverified = await req("/api/oauth/chatgpt/authorize", { headers: auth() });
  assert.equal(unverified.status, 403);
  assert.equal(unverified.body.code, "email_not_verified");
  db.prepare("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?").run(
    "rodic@example.cz",
  );
  db.close();
  // UCET-025: OpenAI přístup zatím nezpřístupnilo — tok se
  // nespouští, žádná authorize URL, poctivé vysvětlení.
  const ok = await req("/api/oauth/chatgpt/authorize", { headers: auth() });
  assert.equal(ok.status, 503);
  assert.equal(ok.body.ok, false);
  assert.equal(ok.body.code, "chatgpt_not_available");
  assert.equal(ok.body.authorizeUrl, undefined);
  assert.match(ok.body.error, /12\. 12\. 2026/);
  assert.match(ok.body.error, /jiného poskytovatele/);
});

test("OAuth ChatGPT: callback s neznámým state 400, status nepřipojeno, refresh 404", async () => {
  const cb = await req("/api/oauth/chatgpt/callback?code=abc&state=neexistuje");
  assert.equal(cb.status, 400);
  const status = await req("/api/oauth/chatgpt/status", { headers: auth() });
  assert.equal(status.status, 200);
  assert.equal(status.body.connected, false);
  const refresh = await req("/api/oauth/chatgpt/refresh", { method: "POST", headers: auth(), body: "{}" });
  assert.equal(refresh.status, 404);
  const disconnect = await req("/api/oauth/chatgpt/disconnect", { method: "POST", headers: auth(), body: "{}" });
  assert.equal(disconnect.status, 200);
});

test("reset hesla: požadavek 200 (i pro neexistující e-mail), špatný token 400", async () => {
  const a = await req("/api/auth/reset-request", {
    method: "POST",
    body: JSON.stringify({ email: "rodic@example.cz" }),
  });
  assert.equal(a.status, 200);
  assert.equal(a.body.ok, true);
  const b = await req("/api/auth/reset-request", {
    method: "POST",
    body: JSON.stringify({ email: "nikdo@example.cz" }),
  });
  assert.equal(b.status, 200);
  assert.equal(b.body.ok, true);
  const bad = await req("/api/auth/reset", {
    method: "POST",
    body: JSON.stringify({ token: "neplatny", newPassword: "nove-heslo-123" }),
  });
  assert.equal(bad.status, 400);
});

test("výmaz účtu: po smazání je session neplatná (me 401)", async () => {
  const reg = await register("mazat@example.cz");
  assert.equal(reg.status, 201);
  const del = await req("/api/account/delete", {
    method: "POST",
    headers: { Authorization: `Bearer ${reg.body.token}` },
    body: JSON.stringify({ password: "tajne-heslo-123", confirmEmail: "mazat@example.cz" }),
  });
  assert.equal(del.status, 200);
  const me = await req("/api/auth/me", {
    headers: { Authorization: `Bearer ${reg.body.token}` },
  });
  assert.equal(me.status, 401);
});
