/**
 * Kontrola e-mailu při registraci (15. 12. 2026): překlepy domén,
 * MX stav (injektovaný resolver, žádné skutečné DNS ani e-maily),
 * DNS výpadek registraci neblokuje, doména bez MX ano, existence
 * účtu se přes email-check neprozrazuje.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkEmailDomainMx,
  clearEmailMxCacheForTests,
  suggestEmailDomain,
} from "./server/emailCheck.mjs";
import { TERMS_VERSION } from "./server/auth.mjs";

test("překlep známé domény navrhne opravu, správná doména ne", () => {
  assert.equal(suggestEmailDomain("rodic@gmial.com"), "rodic@gmail.com");
  assert.equal(suggestEmailDomain("rodic@seznm.cz"), "rodic@seznam.cz");
  assert.equal(suggestEmailDomain("rodic@azet.skk"), "rodic@azet.sk");
  assert.equal(suggestEmailDomain("rodic@gmail.com"), null);
  assert.equal(suggestEmailDomain("rodic@mojeskola.cz"), null);
  assert.equal(suggestEmailDomain("nesmysl"), null);
});

test("MX: ok / prázdné / Null MX / NXDOMAIN / výpadek=unknown", async () => {
  clearEmailMxCacheForTests();
  assert.equal(await checkEmailDomainMx("a.cz", async () => [{ exchange: "mx.a.cz", priority: 10 }]), "ok");
  clearEmailMxCacheForTests();
  assert.equal(await checkEmailDomainMx("b.cz", async () => []), "no_mx");
  clearEmailMxCacheForTests();
  assert.equal(await checkEmailDomainMx("c.cz", async () => [{ exchange: ".", priority: 0 }]), "no_mx");
  clearEmailMxCacheForTests();
  assert.equal(await checkEmailDomainMx("d.cz", async () => { throw Object.assign(new Error("nx"), { code: "ENOTFOUND" }); }), "no_mx");
  clearEmailMxCacheForTests();
  assert.equal(await checkEmailDomainMx("e.cz", async () => { throw Object.assign(new Error("sf"), { code: "ESERVFAIL" }); }), "unknown");
  clearEmailMxCacheForTests();
});

const tmp = mkdtempSync(join(tmpdir(), "mz-emailcheck-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-emailcheck";
const { createApp } = await import("./server.mjs");

async function startApp(options) {
  const server = await new Promise((resolve) => {
    const s = createApp(options).listen(0, "127.0.0.1", () => resolve(s));
  });
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}
async function post(base, path, data) {
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}
const registerBody = (email) => ({
  email, password: "heslo12345", termsAccepted: true,
  termsVersion: TERMS_VERSION, parentGuardianDeclaration: true,
  usageTypes: ["home"],
});

test("API: email-check návrh+MX, registrace bez MX 400, výpadek neblokuje", async () => {
  clearEmailMxCacheForTests();
  const resolver = async (domain) => {
    if (domain === "gmial.com") throw Object.assign(new Error("nx"), { code: "ENOTFOUND" });
    if (domain === "vypadek.cz") throw Object.assign(new Error("sf"), { code: "ESERVFAIL" });
    return [{ exchange: `mx.${domain}`, priority: 10 }];
  };
  const { server, base } = await startApp({ emailMxResolver: resolver });
  try {
    const check = await post(base, "/api/auth/email-check", { email: "rodic@gmial.com" });
    assert.equal(check.status, 200);
    assert.equal(check.body.formatValid, true);
    assert.equal(check.body.suggestion, "rodic@gmail.com");
    assert.equal(check.body.mx, "no_mx");
    assert.equal("exists" in check.body, false);

    const badFormat = await post(base, "/api/auth/email-check", { email: "neni-email" });
    assert.equal(badFormat.body.formatValid, false);

    const blocked = await post(base, "/api/auth/register", registerBody("rodic@gmial.com"));
    assert.equal(blocked.status, 400);
    assert.equal(blocked.body.code, "email_domain_no_mx");
    assert.equal(blocked.body.suggestion, "rodic@gmail.com");

    clearEmailMxCacheForTests();
    const outage = await post(base, "/api/auth/register", registerBody("rodic@vypadek.cz"));
    assert.equal(outage.status, 201);

    clearEmailMxCacheForTests();
    const ok = await post(base, "/api/auth/register", registerBody("rodic2@gmail.com"));
    assert.equal(ok.status, 201);
  } finally {
    server.close();
  }
});

test.after(() => rmSync(tmp, { recursive: true, force: true }));
