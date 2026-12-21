/** Bezplatné licence + administrace (1.19.0). */
import test from "node:test";
import assert from "node:assert/strict";
import { createPublicKey, verify as cryptoVerify } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const tmp = mkdtempSync(join(tmpdir(), "mz-licenses-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-token-licenses";
process.env.ADMIN_EMAILS = "sef@example.cz";
delete process.env.LICENSE_PRIVATE_KEY;
const { createApp, SCHEMA_VERSION } = await import("./server.mjs");
const server = await new Promise((r) => { const s = createApp().listen(0, "127.0.0.1", () => r(s)); });
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }); });
async function req(path, options = {}) {
  const res = await fetch(`${base}${path}`, { ...options, headers: { "content-type": "application/json", ...(options.headers ?? {}) } });
  return { status: res.status, body: await res.json() };
}
const admin = { "x-admin-token": "test-token-licenses" };
const daysFromNow = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
async function issue(body) {
  return req("/api/admin/licenses", { method: "POST", headers: admin, body: JSON.stringify(body) });
}
async function verifyToken(token) {
  return req("/api/licenses/verify", { method: "POST", body: JSON.stringify({ token, version: "1.19.0" }) });
}

test("veřejný klíč je Ed25519 JWK bez privátní části", async () => {
  const r = await req("/api/licenses/public-key");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.productId, "BEZPECNE_SE_SAMEM");
  assert.equal(r.body.publicKeyJwk.kty, "OKP");
  assert.equal(r.body.publicKeyJwk.crv, "Ed25519");
  assert.equal(typeof r.body.publicKeyJwk.x, "string");
  assert.equal(r.body.publicKeyJwk.d, undefined);
  assert.equal(SCHEMA_VERSION, 17); // šablony odpovědí podpory (ticket_reply_templates)
});

test("vydání i seznam jen pro admina, běžný uživatel 403, nepřihlášený 401", async () => {
  const body = JSON.stringify({ edition: "COMMUNITY", holderName: "Rodič" });
  assert.equal((await req("/api/admin/licenses", { method: "POST", body })).status, 401);
  assert.equal((await req("/api/admin/licenses")).status, 401);
  const reg = await req("/api/auth/register", { method: "POST", body: JSON.stringify({ email: "rodic2@example.cz", password: "heslo12345", termsAccepted: true, termsVersion: "podminky-2026-12-15" }) });
  const auth = { authorization: `Bearer ${reg.body.token}` };
  assert.equal((await req("/api/admin/licenses", { method: "POST", headers: auth, body })).status, 403);
  assert.equal((await req("/api/admin/licenses", { headers: auth })).status, 403);
  assert.equal((await req("/api/admin/licenses/SYN-SAM-LICENSE-x/revoke", { method: "POST", headers: auth, body: "{}" })).status, 403);
});

test("validace vstupu vydání", async () => {
  assert.equal((await issue({ edition: "COMMERCIAL", holderName: "X" })).status, 400);
  assert.equal((await issue({ edition: "GRANTED_PARTNER", holderName: "Škola" })).status, 400);
  assert.equal((await issue({ edition: "GRANTED_PARTNER", kind: "obec", holderName: "Obec" })).status, 400);
  assert.equal((await issue({ edition: "COMMUNITY", kind: "school", holderName: "Rodič" })).status, 400);
  assert.equal((await issue({ edition: "COMMUNITY", holderName: "Rodič", expiresAt: daysFromNow(30) })).status, 400);
  assert.equal((await issue({ edition: "COMMUNITY", holderName: "  " })).status, 400);
  assert.equal((await issue({ edition: "COMMUNITY", holderName: "Rodič", holderEmail: "neni-email" })).status, 400);
  assert.equal((await issue({ edition: "GRANTED_PARTNER", kind: "school", holderName: "Škola", expiresAt: "nesmysl" })).status, 400);
});

let schoolToken;
let schoolLicense;
test("vydání školní licence: token ověří valid + entitlementy školy, bez PII v odpovědi", async () => {
  const r = await issue({ edition: "GRANTED_PARTNER", kind: "school", holderName: "ZŠ Testovací", holderEmail: "skola@example.cz" });
  assert.equal(r.status, 201);
  schoolLicense = r.body.license;
  schoolToken = r.body.token;
  assert.match(schoolLicense.licenseId, /^SYN-SAM-LICENSE-[0-9a-f-]{36}$/);
  assert.equal(schoolLicense.productId, "BEZPECNE_SE_SAMEM");
  assert.deepEqual(schoolLicense.entitlements, ["sam.training.core", "sam.school.mode", "sam.print.pack", "sam.safety_exit"]);
  assert.equal(schoolLicense.revokedAt, null);
  // Výchozí expirace partnera +1 rok.
  const expiryMs = new Date(schoolLicense.expiresAt).getTime() - Date.now();
  assert.ok(expiryMs > 360 * 24 * 60 * 60 * 1000 && expiryMs < 370 * 24 * 60 * 60 * 1000);
  // Payload tokenu: minimum podle kontraktu, e-mail v něm není.
  const [payloadSegment, signatureSegment] = schoolToken.split(".");
  const payload = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8"));
  assert.equal(payload.license_id, schoolLicense.licenseId);
  assert.equal(payload.instance_id, null);
  assert.equal(payload.product_id, "BEZPECNE_SE_SAMEM");
  assert.equal(payload.holder, "ZŠ Testovací");
  assert.ok(!JSON.stringify(payload).includes("skola@example.cz"));
  // Offline ověření veřejným klíčem z endpointu.
  const pub = await req("/api/licenses/public-key");
  const publicKey = createPublicKey({ key: pub.body.publicKeyJwk, format: "jwk" });
  assert.ok(cryptoVerify(null, Buffer.from(payloadSegment, "utf8"), publicKey, Buffer.from(signatureSegment, "base64url")));
  const v = await verifyToken(schoolToken);
  assert.equal(v.status, 200);
  assert.deepEqual(v.body, {
    ok: true,
    status: "valid",
    edition: "GRANTED_PARTNER",
    entitlements: ["sam.training.core", "sam.school.mode", "sam.print.pack", "sam.safety_exit"],
    expiresAt: schoolLicense.expiresAt,
  });
});

test("komunitní licence bez expirace a sponzor jen s brandingem", async () => {
  const community = await issue({ edition: "COMMUNITY", holderName: "Rodič" });
  assert.equal(community.status, 201);
  assert.equal(community.body.license.kind, null);
  assert.equal(community.body.license.expiresAt, null);
  assert.deepEqual(community.body.license.entitlements, ["sam.training.core"]);
  const v = await verifyToken(community.body.token);
  assert.equal(v.body.status, "valid");
  assert.equal(v.body.expiresAt, null);
  const sponsor = await issue({ edition: "GRANTED_PARTNER", kind: "sponsor", holderName: "Sponzor s.r.o." });
  assert.equal(sponsor.status, 201);
  assert.deepEqual(sponsor.body.license.entitlements, ["sam.training.core", "branding.partner"]);
});

test("podvržený a nesmyslný token je invalid jen s jádrem, chybějící token 400", async () => {
  const [payloadSegment, signatureSegment] = schoolToken.split(".");
  const payload = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8"));
  payload.entitlements = [...payload.entitlements, "branding.partner"];
  const forged = `${Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")}.${signatureSegment}`;
  const v = await verifyToken(forged);
  assert.equal(v.status, 200);
  assert.deepEqual(v.body, { ok: true, status: "invalid", edition: "COMMUNITY", entitlements: ["sam.training.core"], expiresAt: null });
  assert.equal((await verifyToken("tohle-neni-token")).body.status, "invalid");
  assert.equal((await req("/api/licenses/verify", { method: "POST", body: "{}" })).status, 400);
});

test("platforma licence: android/web se potvrdí, neplatná 400, chybějící projde (1.20.0)", async () => {
  const community = await issue({ edition: "COMMUNITY", holderName: "Platforma" });
  for (const platform of ["android", "web"]) {
    const v = await req("/api/licenses/verify", {
      method: "POST",
      body: JSON.stringify({ token: community.body.token, version: "1.20.0", platform }),
    });
    assert.equal(v.status, 200);
    assert.equal(v.body.status, "valid");
    assert.equal(v.body.platform, platform);
  }
  const bad = await req("/api/licenses/verify", {
    method: "POST",
    body: JSON.stringify({ token: community.body.token, platform: "amiga" }),
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error, "invalid_platform");
  const none = await verifyToken(community.body.token);
  assert.equal(none.status, 200);
  assert.equal(none.body.platform, undefined);
});

test("expirovaná licence v grace drží entitlementy, po grace jen jádro", async () => {
  const grace = await issue({ edition: "GRANTED_PARTNER", kind: "school", holderName: "ZŠ Grace", expiresAt: daysFromNow(-10) });
  const gv = await verifyToken(grace.body.token);
  assert.equal(gv.body.status, "grace");
  assert.equal(gv.body.edition, "GRANTED_PARTNER");
  assert.ok(gv.body.entitlements.includes("sam.school.mode"));
  const expired = await issue({ edition: "GRANTED_PARTNER", kind: "school", holderName: "ZŠ Stará", expiresAt: daysFromNow(-40) });
  const ev = await verifyToken(expired.body.token);
  assert.equal(ev.body.status, "expired");
  assert.equal(ev.body.edition, "COMMUNITY");
  assert.deepEqual(ev.body.entitlements, ["sam.training.core"]);
});

test("revoke zneplatní licenci, opakovaný revoke je idempotentní, neznámá 404", async () => {
  const issued = await issue({ edition: "GRANTED_PARTNER", kind: "sponsor", holderName: "Sponzor na zrušení" });
  const id = issued.body.license.licenseId;
  const revoked = await req(`/api/admin/licenses/${id}/revoke`, { method: "POST", headers: admin, body: "{}" });
  assert.equal(revoked.status, 200);
  assert.ok(revoked.body.license.revokedAt);
  const v = await verifyToken(issued.body.token);
  assert.equal(v.body.status, "revoked");
  assert.deepEqual(v.body.entitlements, ["sam.training.core"]);
  const again = await req(`/api/admin/licenses/${id}/revoke`, { method: "POST", headers: admin, body: "{}" });
  assert.equal(again.status, 200);
  assert.equal(again.body.license.revokedAt, revoked.body.license.revokedAt);
  assert.equal((await req("/api/admin/licenses/SYN-SAM-LICENSE-neexistuje/revoke", { method: "POST", headers: admin, body: "{}" })).status, 404);
});

test("admin seznam obsahuje licence a audit vydání i zneplatnění bez PII", async () => {
  const r = await req("/api/admin/licenses", { headers: admin });
  assert.equal(r.status, 200);
  assert.ok(r.body.licenses.some((l) => l.licenseId === schoolLicense.licenseId && l.holderName === "ZŠ Testovací"));
  assert.ok(r.body.licenses.every((l) => !("token" in l)));
  const issueAudits = r.body.audit.filter((a) => a.action === "license.issue");
  const revokeAudits = r.body.audit.filter((a) => a.action === "license.revoke");
  assert.ok(issueAudits.some((a) => a.target === `license:${schoolLicense.licenseId}` && a.detail === "GRANTED_PARTNER/school"));
  assert.equal(revokeAudits.length, 1);
  assert.ok(!JSON.stringify(r.body.audit).includes("skola@example.cz"));
  assert.ok(!JSON.stringify(r.body.audit).includes("ZŠ Testovací"));
});
