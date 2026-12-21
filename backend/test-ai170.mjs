/**
 * Testy serverové cesty AI 1.17.0 — node:test, bez externích závislostí.
 * Spustí server na náhodném portu s dočasnou databází a projde:
 * registrace/přihlášení → souhlas → /api/ai/chat pro Cloudflare
 * a NVIDIA (stub přes env CLOUDFLARE_API_BASE / NVIDIA_API_BASE),
 * souhlas jako brána, neznámý poskytovatel 400, chybějící serverový
 * klíč NVIDIA 502, fallback 404 → náhradní model Cloudflare.
 * Žádný skutečný klíč ani síť ven.
 */
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

// Stub: chová se jako OpenAI-kompatibilní chat completions pro
// Cloudflare i NVIDIA (rozliší se jen podle cesty — oběma stačí stejná odpověď).
let stubMode = "ok"; // "ok" | "fallback404" | "badReply"
let lastStubBody = null;
let lastStubPath = "";
const stub = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
  });
  req.on("end", () => {
    lastStubBody = raw;
    lastStubPath = req.url ?? "";
    let body = {};
    try {
      body = JSON.parse(raw);
    } catch {
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "bad json" }));
      return;
    }
    if (stubMode === "fallback404" && body.model === "@cf/openai/gpt-oss-20b") {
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

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-ai170-"));
process.env.DATA_DIR = tmp;
// Izolace od skutečného Controlu: flagy jen lokální (freeCall=false).
process.env.CONTROL_BASE_URL = "";
process.env.ADMIN_TOKEN = "test-admin-token-1234567890";
process.env.CLOUDFLARE_API_TOKEN = "test-cloudflare-token";
process.env.CLOUDFLARE_ACCOUNT_ID = "test-account-id";
process.env.CLOUDFLARE_API_BASE = `http://127.0.0.1:${stubPort}/client/v4/accounts/test-account-id/ai/v1`;
// NVIDIA_API_KEY schválně NENÍ nastavený — testuje se 502 bez klíče.
process.env.NVIDIA_API_BASE = `http://127.0.0.1:${stubPort}`;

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

let token = "";
test("registrace + přihlášení pro testy 1.17.0", async () => {
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: "rodic170@example.cz", password: "tajne-heslo-123", termsAccepted: true, termsVersion: "podminky-2026-12-15" }),
  });
  assert.equal(reg.status, 201);
  token = reg.body.token;
  assert.ok(token);
  // SEC-022 (1.18.21): serverová AI jen pro ověřený účet — fixture
  // ověří e-mail přímo v DB (tok odkazem testuje test-mail).
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  db.prepare("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?").run(
    "rodic170@example.cz",
  );
  db.close();
});

const auth = () => ({ Authorization: `Bearer ${token}` });

async function aiChat(provider) {
  return req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({
      provider,
      scenarioId: "alergie", stepId: "co", optionIndex: 0,
      systemPrompt: "Jsi cvičný dispečer.",
      history: [{ role: "user", text: "Hoří u nás doma." }],
    }),
  });
}

test("/api/ai/chat cloudflare bez souhlasu 403 (souhlas je brána i pro 1.17.0)", async () => {
  const res = await aiChat("cloudflare");
  assert.equal(res.status, 403);
});

test("souhlas + /api/ai/chat cloudflare 200, model @cf/openai/gpt-oss-20b", async () => {
  const consent = await req("/api/consent", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ consent: true, parentGuardianDeclaration: true }),
  });
  assert.equal(consent.status, 200);
  stubMode = "ok";
  const chat = await aiChat("cloudflare");
  assert.equal(chat.status, 200);
  assert.equal(chat.body.ok, true);
  assert.equal(chat.body.reply, "Dobře, rozumím. Děkuji, že jsi zavolal/a.");
  const parsed = JSON.parse(lastStubBody);
  assert.equal(parsed.model, "@cf/openai/gpt-oss-20b");
  assert.ok(lastStubPath.includes("/chat/completions"), "stub cesta je chat completions");
});

test("/api/ai/chat cloudflare: 404 primárního modelu → náhradní @cf/meta/llama-3.1-8b-instruct-fp8", async () => {
  stubMode = "fallback404";
  const chat = await aiChat("cloudflare");
  assert.equal(chat.status, 200);
  const parsed = JSON.parse(lastStubBody);
  assert.equal(parsed.model, "@cf/meta/llama-3.1-8b-instruct-fp8");
  stubMode = "ok";
});

test("/api/ai/chat cloudflare: neplatná odpověď → 502 (serverová validace)", async () => {
  stubMode = "badReply";
  const chat = await aiChat("cloudflare");
  assert.equal(chat.status, 502);
  stubMode = "ok";
});

test("/api/ai/chat nvidia bez serverového klíče 502", async () => {
  const chat = await aiChat("nvidia");
  assert.equal(chat.status, 502);
});

test("/api/ai/chat: neznámý poskytovatel 400", async () => {
  const bad = await req("/api/ai/chat", {
    method: "POST",
    headers: auth(),
    body: JSON.stringify({ provider: "zai", systemPrompt: "Jsi dispečer.", history: [] }),
  });
  // Z.ai není serverový poskytovatel — server ho odmítne (jen přímá cesta z telefonu).
  assert.equal(bad.status, 400);
});
