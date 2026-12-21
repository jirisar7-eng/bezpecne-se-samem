/**
 * Testy passkey (WebAuthn) + přihlášení přes Google.
 * Syntetický autentikátor (EC P-256) a mock Google (token + JWKS
 * na lokálním serveru) — skutečný passkey na zařízení ani živý
 * Google účet se tu neověřují (NOT_VERIFIED, viz zpráva).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import {
  generateKeyPairSync,
  createHash,
  sign as cryptoSign,
  randomBytes,
} from "node:crypto";

// ── Mock Google ────────────────────────────────────────────────────
const googleKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const googleJwk = { ...googleKeys.publicKey.export({ format: "jwk" }), kid: "test1", alg: "RS256", use: "sig" };
let expectedNonce = "";
const mockGoogle = createServer((req, res) => {
  if (req.url === "/jwks") {
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify({ keys: [googleJwk] }));
  }
  if (req.url === "/token" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const params = new URLSearchParams(body);
      assert.equal(params.get("client_secret"), "test-secret");
      assert.ok(params.get("code_verifier"), "PKCE verifier chybí");
      const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "test1", typ: "JWT" })).toString("base64url");
      const payload = Buffer.from(
        JSON.stringify({
          iss: "https://accounts.google.com",
          aud: "test-client",
          exp: Math.floor(Date.now() / 1000) + 600,
          nonce: expectedNonce,
          sub: "google-sub-123",
          email: "rodic-google@example.cz",
          email_verified: true,
        }),
      ).toString("base64url");
      const signature = cryptoSign("sha256", Buffer.from(`${header}.${payload}`), googleKeys.privateKey).toString("base64url");
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ access_token: "x", id_token: `${header}.${payload}.${signature}`, token_type: "Bearer", expires_in: 3600 }));
    });
    return;
  }
  res.statusCode = 404;
  res.end("{}");
});
await new Promise((r) => mockGoogle.listen(0, "127.0.0.1", r));
const mockBase = `http://127.0.0.1:${mockGoogle.address().port}`;

const tmp = mkdtempSync(join(tmpdir(), "mz-passkey-test-"));
process.env.DATA_DIR = tmp;
process.env.GOOGLE_CLIENT_ID = "test-client";
process.env.GOOGLE_CLIENT_SECRET = "test-secret";
process.env.GOOGLE_TOKEN_URL = `${mockBase}/token`;
process.env.GOOGLE_JWKS_URL = `${mockBase}/jwks`;

const { createApp } = await import("./server.mjs");
const server = await new Promise((resolve) => {
  const s = createApp().listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => {
  server.close();
  mockGoogle.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, {
    redirect: "manual",
    ...options,
    headers: { "content-type": "application/json", ...(options.headers ?? {}) },
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    // redirect bez JSON těla
  }
  return { status: res.status, body, location: res.headers.get("location") };
}
const post = (path, data, token) =>
  req(path, {
    method: "POST",
    body: JSON.stringify(data),
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });

// ── Minimální CBOR enkodér pro syntetický autentikátor ─────────────
function cborHead(major, arg) {
  if (arg < 24) return Buffer.from([(major << 5) | arg]);
  if (arg < 256) return Buffer.from([(major << 5) | 24, arg]);
  const b = Buffer.alloc(3);
  b[0] = (major << 5) | 25;
  b.writeUInt16BE(arg, 1);
  return b;
}
function cbor(value) {
  if (typeof value === "number") {
    return value >= 0 ? cborHead(0, value) : cborHead(1, -1 - value);
  }
  if (Buffer.isBuffer(value)) return Buffer.concat([cborHead(2, value.length), value]);
  if (typeof value === "string") {
    const b = Buffer.from(value);
    return Buffer.concat([cborHead(3, b.length), b]);
  }
  if (Array.isArray(value)) return Buffer.concat([cborHead(4, value.length), ...value.map(cbor)]);
  if (value instanceof Map) {
    const parts = [cborHead(5, value.size)];
    for (const [k, v] of value) parts.push(cbor(k), cbor(v));
    return Buffer.concat(parts);
  }
  throw new Error("cbor: nepodporovaný typ");
}

const RP_ID = "zachranar.tatovacesta.cz";
const ORIGIN = "https://zachranar.tatovacesta.cz";
const credId = randomBytes(32);
const ecKeys = generateKeyPairSync("ec", { namedCurve: "P-256" });
const ecJwk = ecKeys.publicKey.export({ format: "jwk" });

function clientData(type, challenge) {
  return Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN, crossOrigin: false }));
}
function authData(flags, signCount, attested = false) {
  const head = Buffer.alloc(37);
  createHash("sha256").update(RP_ID).digest().copy(head, 0);
  head[32] = flags;
  head.writeUInt32BE(signCount, 33);
  if (!attested) return head;
  const cose = new Map([
    [1, 2],
    [3, -7],
    [-1, 1],
    [-2, Buffer.from(ecJwk.x, "base64url")],
    [-3, Buffer.from(ecJwk.y, "base64url")],
  ]);
  const credLen = Buffer.alloc(2);
  credLen.writeUInt16BE(credId.length);
  return Buffer.concat([head, Buffer.alloc(16), credLen, credId, cbor(cose)]);
}
function assertion(challenge, signCount) {
  const cd = clientData("webauthn.get", challenge);
  const ad = authData(0x05, signCount);
  const signed = Buffer.concat([ad, createHash("sha256").update(cd).digest()]);
  const signature = cryptoSign("sha256", signed, { key: ecKeys.privateKey, dsaEncoding: "ieee-p1363" });
  return {
    id: credId.toString("base64url"),
    type: "public-key",
    response: {
      clientDataJSON: cd.toString("base64url"),
      authenticatorData: ad.toString("base64url"),
      signature: signature.toString("base64url"),
      userHandle: Buffer.from("1").toString("base64url"),
    },
  };
}

let sessionToken;

test("passkey: registrace k účtu, přihlášení, replay a sign count", async () => {
  const reg = await post("/api/auth/register", { email: "rodic@example.cz", password: "heslo12345", termsAccepted: true, termsVersion: "podminky-2026-12-15" });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  assert.equal(reg.body.emailVerified, false);
  sessionToken = reg.body.token;

  // Neověřený účet passkey přidat nesmí (1.18.17).
  const unverifiedOpts = await post("/api/auth/passkey/register/options", {}, sessionToken);
  assert.equal(unverifiedOpts.status, 403);
  assert.equal(unverifiedOpts.body.code, "email_not_verified");

  // Simulace ověření e-mailu odkazem (tok e-mailem testuje test-mail).
  const db = new DatabaseSync(join(tmp, "maly-zachranar.db"));
  db.prepare("UPDATE users SET email_verified_at = datetime('now') WHERE email = ?").run(
    "rodic@example.cz",
  );
  db.close();

  const opts = await post("/api/auth/passkey/register/options", {}, sessionToken);
  assert.equal(opts.status, 200);
  assert.equal(opts.body.rp.id, RP_ID);
  assert.equal(opts.body.attestation, "none");

  const cd = clientData("webauthn.create", opts.body.challenge);
  const attestationObject = cbor(
    new Map([
      ["fmt", "none"],
      ["attStmt", new Map()],
      ["authData", authData(0x45, 1, true)],
    ]),
  );
  const verify = await post(
    "/api/auth/passkey/register/verify",
    {
      id: credId.toString("base64url"),
      type: "public-key",
      response: {
        clientDataJSON: cd.toString("base64url"),
        attestationObject: attestationObject.toString("base64url"),
        transports: ["internal"],
      },
    },
    sessionToken,
  );
  assert.equal(verify.status, 201, JSON.stringify(verify.body));

  const list = await req("/api/auth/passkey/list", { headers: { authorization: `Bearer ${sessionToken}` } });
  assert.equal(list.body.passkeys.length, 1);

  // Přihlášení discoverable passkey (bez e-mailu).
  const loginOpts = await post("/api/auth/passkey/login/options", {});
  assert.equal(loginOpts.status, 200);
  assert.deepEqual(loginOpts.body.allowCredentials, []);
  const payload = assertion(loginOpts.body.challenge, 2);
  const login = await post("/api/auth/passkey/login/verify", payload);
  assert.equal(login.status, 200, JSON.stringify(login.body));
  assert.equal(login.body.email, "rodic@example.cz");
  assert.equal(login.body.emailVerified, true);
  assert.ok(login.body.token);

  // Replay stejné assertion: challenge už je spotřebovaná.
  const replay = await post("/api/auth/passkey/login/verify", payload);
  assert.equal(replay.status, 400);

  // Sign count neroste (klon) → odmítnout.
  const opts2 = await post("/api/auth/passkey/login/options", {});
  const rollback = await post("/api/auth/passkey/login/verify", assertion(opts2.body.challenge, 2));
  assert.equal(rollback.status, 401);

  // Špatný podpis → odmítnout.
  const opts3 = await post("/api/auth/passkey/login/options", {});
  const bad = assertion(opts3.body.challenge, 3);
  bad.response.signature = randomBytes(64).toString("base64url");
  const badRes = await post("/api/auth/passkey/login/verify", bad);
  assert.equal(badRes.status, 400);
});

test("google: status, start, callback, výměna kódu, replay", async () => {
  // Předregistrace na Google e-mail bez ověření (audit P1-3):
  // propojení přes Google musí její heslo zneplatnit.
  const preReg = await post("/api/auth/register", {
    email: "rodic-google@example.cz",
    password: "utocnikovo-heslo-1",
    termsAccepted: true, termsVersion: "podminky-2026-12-15",
  });
  assert.equal(preReg.status, 201);
  assert.equal(preReg.body.emailVerified, false);

  const status = await req("/api/auth/google/status");
  assert.deepEqual(status.body, { ok: true, enabled: true });

  const start = await req("/api/auth/google/start");
  assert.equal(start.status, 302);
  const url = new URL(start.location);
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("client_id"), "test-client");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  expectedNonce = url.searchParams.get("nonce");
  const state = url.searchParams.get("state");
  assert.ok(state && expectedNonce);

  const callback = await req(`/api/auth/google/callback?code=auth-code&state=${encodeURIComponent(state)}`);
  assert.equal(callback.status, 302);
  const hash = new URL(callback.location, base).hash;
  const code = new URLSearchParams(hash.slice(1)).get("google_code");
  assert.ok(code, callback.location);

  const exchange = await post("/api/auth/google/exchange", { code });
  assert.equal(exchange.status, 200, JSON.stringify(exchange.body));
  assert.equal(exchange.body.email, "rodic-google@example.cz");
  assert.equal(exchange.body.emailVerified, true, "ověřený Google e-mail účet ověří");
  assert.ok(exchange.body.token);

  // Heslo z neověřené předregistrace už neplatí a její session taky ne.
  const oldPassword = await post("/api/auth/login", {
    email: "rodic-google@example.cz",
    password: "utocnikovo-heslo-1",
  });
  assert.equal(oldPassword.status, 401);
  const oldSession = await req("/api/auth/me", {
    headers: { authorization: `Bearer ${preReg.body.token}` },
  });
  assert.equal(oldSession.status, 401);

  // Jednorázovost kódu i state.
  const replayCode = await post("/api/auth/google/exchange", { code });
  assert.equal(replayCode.status, 400);
  const replayState = await req(`/api/auth/google/callback?code=auth-code&state=${encodeURIComponent(state)}`);
  assert.match(replayState.location, /google_error=/);

  const me = await req("/api/auth/me", { headers: { authorization: `Bearer ${exchange.body.token}` } });
  assert.equal(me.body.emailVerified, true);
  assert.equal(me.body.googleConnected, true);
  assert.equal(me.body.googleEnabled, true);
});
