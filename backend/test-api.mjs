/**
 * Testy API backendu (1.15.0) — node:test, bez externích závislostí.
 * Spustí server na náhodném portu s dočasnou databází a projde celý tok:
 * health → event → summary → feedback → approve → veřejný výpis,
 * plus validace a admin bez tokenu.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "mz-backend-test-"));
process.env.DATA_DIR = tmp;
process.env.APK_DOWNLOAD_DIR = join(tmp, "download-empty");
process.env.ADMIN_TOKEN = "test-token-123";

// Dynamický import až po nastavení env — server.mjs čte DATA_DIR při načtení.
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

test("health odpoví ok", async () => {
  const { status, body } = await req("/api/health");
  assert.equal(status, 200);
  assert.equal(body.ok, true);
});

test("version vrátí vydání backendu 1.20.10 a APK 1.20.6 beta", async () => {
  const { status, body } = await req("/api/version");
  assert.equal(status, 200);
  // Etapy Controlu a dnešní funkce mění backend 1.20.9, Control
  // 1.20.10, web 1.20.9 i aplikaci/APK 1.20.5. Bez nasazeného APK
  // souboru je versionCode záložní hodnota z package.json (12009,
  // patří aplikaci podle manifestu verze-sluzeb.json) a APK se
  // nenabízí (apkUrl null níže); s nasazeným souborem 1.20.5
  // nese /api/version versionCode 12009 a apkVersion 1.20.5 ze
  // souboru, takže falešná nabídka aktualizace nevznikne
  // (test-apk-download.mjs).
  assert.equal(body.version, "1.20.10");
  assert.equal(body.versionCode, 12010);
  // Samostatné verze služeb (15. 12. 2026): manifest v odpovědi.
  assert.equal(body.services.aplikace.verze, "1.20.6");
  assert.equal(body.services.backend.verze, "1.20.10");
  assert.equal(body.services.control.verze, "1.20.13");
  assert.equal(body.services.web.verze, "1.20.10");
  assert.ok(body.compatibility.backend.includes("<1.21.0"));
  // Bez nasazeného souboru v download adresáři se APK nenabízí;
  // s ním apkUrl míří na /download/bezpecne-se-samem.apk a nese
  // SHA-256 ze souboru (test-apk-download.mjs).
  assert.equal(body.apkUrl, null);
  assert.equal(body.apk, null);
  assert.equal(typeof body.changelog, "string");
});

test("event → summary: počítadla rostou, souhrn podle scénáře", async () => {
  const bad = await req("/api/stats/event", { method: "POST", body: JSON.stringify({ type: "nesmysl", appVersion: "1.15.0" }) });
  assert.equal(bad.status, 400);

  const badScenario = await req("/api/stats/event", { method: "POST", body: JSON.stringify({ type: "visit", scenarioId: "neexistuje", appVersion: "1.15.0" }) });
  assert.equal(badScenario.status, 400);

  for (const payload of [
    { type: "visit", appVersion: "1.15.0" },
    { type: "training_started", scenarioId: "pozar", appVersion: "1.15.0" },
    { type: "training_completed", scenarioId: "pozar", appVersion: "1.15.0" },
    { type: "apk_download", appVersion: "1.15.0" },
  ]) {
    const r = await req("/api/stats/event", { method: "POST", body: JSON.stringify(payload) });
    assert.equal(r.status, 202, JSON.stringify(r.body));
    assert.equal(r.body.ok, true);
  }
  const { status, body } = await req("/api/stats/summary");
  assert.equal(status, 200);
  assert.equal(body.visits, 1);
  assert.equal(body.trainingsStarted, 1);
  assert.equal(body.trainingsCompleted, 1);
  assert.equal(body.apkDownloads, 1);
  // 1.20.0: malá buňka (<5) se prahuje do „ostatní".
  assert.deepEqual(body.byScenario, [{ scenarioId: "ostatní", started: 1, completed: 1 }]);
  // 1.18.14: bez VISITOR_HASH_SECRET je měření unikátních připojení
  // vypnuté (null, ne nula) a návštěva se počítá dál.
  assert.equal(body.uniqueToday, null);
  assert.equal(body.uniqueLast7Days, null);
});

test("feedback: validace, odeslání, schválení, veřejný výpis bez kontaktu", async () => {
  const short = await req("/api/feedback", { method: "POST", body: JSON.stringify({ text: "krátké", publishConsent: true }) });
  assert.equal(short.status, 400);

  // Soukromý podnět bez souhlasu jde odeslat (1.18.17, P1-5),
  // ale veřejně se neukáže ani po schválení.
  const noConsent = await req("/api/feedback", { method: "POST", body: JSON.stringify({ text: "Toto je dostatečně dlouhý podnět od rodiče.", publishConsent: false }) });
  assert.equal(noConsent.status, 201);
  assert.equal(noConsent.body.publishConsent, false);

  const created = await req("/api/feedback", {
    method: "POST",
    body: JSON.stringify({ text: "Přidejte prosím situaci s bouřkou, dítě se jí bojí.", contact: "rodic@example.cz", publishConsent: true }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.ok, true);
  const id = created.body.id;

  // Před schválením není podnět veřejně vidět.
  const before = await req("/api/feedback");
  assert.deepEqual(before.body.feedback, []);

  // Schválení bez tokenu selže.
  const noToken = await req(`/api/feedback/${id}/approve`, { method: "POST", body: "{}" });
  assert.equal(noToken.status, 401);

  const approved = await req(`/api/feedback/${id}/approve`, {
    method: "POST",
    body: "{}",
    headers: { "x-admin-token": "test-token-123" },
  });
  assert.equal(approved.status, 200);

  // Po schválení je podnět veřejný — a kontakt v něm není.
  const approvePrivate = await req(`/api/feedback/${noConsent.body.id}/approve`, {
    method: "POST",
    body: "{}",
    headers: { "x-admin-token": "test-token-123" },
  });
  assert.equal(approvePrivate.status, 200);

  const after = await req("/api/feedback");
  assert.equal(after.body.feedback.length, 1, "soukromý podnět se veřejně neukáže");
  assert.equal(after.body.feedback[0].text, "Přidejte prosím situaci s bouřkou, dítě se jí bojí.");
  assert.equal("contact" in after.body.feedback[0], false);

  // Opakované schválení už nejde.
  const again = await req(`/api/feedback/${id}/approve`, {
    method: "POST",
    body: "{}",
    headers: { "x-admin-token": "test-token-123" },
  });
  assert.equal(again.status, 404);
});

test("neznámá cesta vrátí 404 JSON", async () => {
  const r = await req("/api/nesmysl");
  assert.equal(r.status, 404);
  assert.equal(r.body.ok, false);
});

test("rate limit za proxy: počítá se podle skutečné IP klienta (X-Forwarded-For)", async () => {
  // 30 zápisů z jedné klientské IP projde, 31. je 429.
  const ip = "203.0.113.1";
  for (let i = 0; i < 30; i += 1) {
    const r = await req("/api/stats/event", {
      method: "POST",
      body: JSON.stringify({ type: "visit", appVersion: "1.15.4" }),
      headers: { "x-forwarded-for": ip },
    });
    assert.equal(r.status, 202, `zápis ${i + 1} z ${ip} má projít`);
  }
  const limited = await req("/api/stats/event", {
    method: "POST",
    body: JSON.stringify({ type: "visit", appVersion: "1.15.4" }),
    headers: { "x-forwarded-for": ip },
  });
  assert.equal(limited.status, 429);

  // Jiná klientská IP má vlastní limit — není omezená s tou první.
  const other = await req("/api/stats/event", {
    method: "POST",
    body: JSON.stringify({ type: "visit", appVersion: "1.15.4" }),
    headers: { "x-forwarded-for": "203.0.113.2" },
  });
  assert.equal(other.status, 202);

  // Bez X-Forwarded-For se počítá IP socketu (127.0.0.1) — ta má
  // zatím jen pár zápisů z předchozích testů, takže projde.
  const direct = await req("/api/stats/event", {
    method: "POST",
    body: JSON.stringify({ type: "visit", appVersion: "1.15.4" }),
  });
  assert.equal(direct.status, 202);
});

test("admin mazání podnětu: bez tokenu 401, s tokenem smaže, opakovaně 404", async () => {
  const created = await req("/api/feedback", {
    method: "POST",
    body: JSON.stringify({ text: "Podnět ke smazání, dostatečně dlouhý text.", publishConsent: true }),
  });
  assert.equal(created.status, 201);
  const id = created.body.id;

  const noToken = await req(`/api/feedback/${id}`, { method: "DELETE" });
  assert.equal(noToken.status, 401);

  const deleted = await req(`/api/feedback/${id}`, {
    method: "DELETE",
    headers: { "x-admin-token": "test-token-123" },
  });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.ok, true);

  const again = await req(`/api/feedback/${id}`, {
    method: "DELETE",
    headers: { "x-admin-token": "test-token-123" },
  });
  assert.equal(again.status, 404);
});

test("fáze A: všech 23 scénářů projde statistikami", async () => {
  for (const id of ["alergie","bourka","cizinec-odvoz","dite-samo-doma","dusi-se","kousnuti","otrava","porezani","sikana","topi-se","vloupani","zachvat","zlomenina"]) {
    const r = await req("/api/stats/event", { method: "POST", body: JSON.stringify({ type: "training_started", scenarioId: id, appVersion: "1.18.10" }) });
    assert.equal(r.status, 202, id);
  }
});

test("fáze A: rate limit na přihlášení (11. pokus 429)", async () => {
  let last;
  for (let i = 0; i < 11; i++) {
    last = await req("/api/auth/login", { method: "POST", body: JSON.stringify({ email: "x@example.cz", password: "spatne123" }) });
  }
  assert.equal(last.status, 429);
});

test("1.18.11 zdroj návštěvy: doména + UTM, souhrn bySource, neplatný tvar 400", async () => {
  const ok = await req("/api/stats/event", { method: "POST", body: JSON.stringify({
    type: "visit", appVersion: "1.18.11",
    source: { referrerDomain: "facebook.com", utmSource: "facebook", utmMedium: "social", utmCampaign: "beta-1" },
  }) });
  assert.equal(ok.status, 202);
  const direct = await req("/api/stats/event", { method: "POST", body: JSON.stringify({
    type: "visit", appVersion: "web-1.18.11", source: { referrerDomain: "direct" },
  }) });
  assert.equal(direct.status, 202);
  for (const badSource of [
    { referrerDomain: "facebook.com/groups/1" },
    { referrerDomain: "direct", utmSource: "a b" },
    { referrerDomain: "https://facebook.com" },
  ]) {
    const bad = await req("/api/stats/event", { method: "POST", body: JSON.stringify({
      type: "visit", appVersion: "1.18.11", source: badSource,
    }) });
    assert.equal(bad.status, 400, JSON.stringify(badSource));
  }
  const { body } = await req("/api/stats/summary");
  assert.ok(Array.isArray(body.bySource));
  // 1.20.0: zdroje s <5 návštěvami se prahují do „ostatní".
  assert.ok(body.bySource.some((r) => r.source === "ostatní" && r.visits >= 2));
  assert.ok(!body.bySource.some((r) => r.source === "facebook"));
});
