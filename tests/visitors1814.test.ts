/**
 * Testy 1.18.15 — unikátní připojení za den na klientu.
 * Souhrn z backendu nese uniqueToday + uniqueLast7Days (null =
 * měření na serveru vypnuté), StatsScreen je ukáže s vysvětlením
 * limitů a texty souhlasu/podmínek CZ+SK v aplikaci i na
 * prezentačním webu poctivě popisují otisk IP a jeho mazání.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fetchStatsSummary } from "../src/lib/stats";
import { APP_VERSION, APP_VERSION_LABEL, CHANGELOG } from "../src/data/changelog";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

function fetchReturning(body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
}

const baseSummary = {
  visits: 10,
  trainingsStarted: 3,
  trainingsCompleted: 2,
  apkDownloads: 1,
  byScenario: [],
  updatedAt: "2026-12-12 10:00:00",
};

test("1.18.15 souhrn s unikátními připojeními projde validací klienta", async () => {
  const summary = await fetchStatsSummary(
    fetchReturning({
      ...baseSummary,
      uniqueToday: 4,
      uniqueLast7Days: [
        { day: "2026-12-11", uniqueVisitors: 2 },
        { day: "2026-12-12", uniqueVisitors: 4 },
      ],
    }),
  );
  assert.equal(summary?.uniqueToday, 4);
  assert.equal(summary?.uniqueLast7Days?.[1].uniqueVisitors, 4);
});

test("1.18.15 vypnuté měření (null) i starý backend bez polí projdou", async () => {
  const off = await fetchStatsSummary(
    fetchReturning({ ...baseSummary, uniqueToday: null, uniqueLast7Days: null }),
  );
  assert.equal(off?.uniqueToday, null);
  const old = await fetchStatsSummary(fetchReturning(baseSummary));
  assert.equal(old?.visits, 10);
  assert.equal(old?.uniqueToday, undefined);
});

test("1.18.15 poškozená unikátní pole souhrn odmítne", async () => {
  assert.equal(
    await fetchStatsSummary(fetchReturning({ ...baseSummary, uniqueToday: "čtyři" })),
    null,
  );
  assert.equal(
    await fetchStatsSummary(
      fetchReturning({ ...baseSummary, uniqueLast7Days: [{ day: 12, uniqueVisitors: 1 }] }),
    ),
    null,
  );
});

test("1.18.15 StatsScreen ukáže dnešek, 7 dnů a limity metriky", () => {
  const screen = read("src/components/StatsScreen.tsx");
  assert.ok(screen.includes("Unikátních připojení dnes"));
  assert.ok(screen.includes("Unikátní připojení za posledních 7 dnů"));
  assert.ok(screen.includes("uniqueLast7Days"));
  assert.ok(screen.includes("není počet lidí"), "vysvětlení limitů chybí");
  assert.ok(screen.includes("dolní odhad"), "chybí poctivý dolní odhad");
  assert.ok(screen.includes("jednosměrný otisk"), "chybí popis otisku");
  assert.ok(screen.includes("IP se neukládá"));
  assert.ok(screen.includes("48 hodin"));
});

test("1.18.15 cookies souhlas CZ+SK popisuje otisk v aplikaci i na webu", () => {
  for (const rel of ["src/components/CookieBanner.tsx", "prezentace/script.js"]) {
    const text = read(rel);
    assert.ok(text.includes("jednosměrný otisk pro denní počet unikátních připojení"), rel);
    assert.ok(text.includes("IP se neukládá a otisk se do 48 hodin smaže"), rel);
    assert.ok(text.includes("jednosmerný odtlačok pre denný počet unikátnych pripojení"), rel);
    assert.ok(text.includes("IP sa neukladá a odtlačok sa do 48 hodín vymaže"), rel);
  }
});

test("1.18.15 podmínky CZ+SK popisují otisk, pseudonymitu a mazání", () => {
  const webTermsCz = read("prezentace/podminky.html");
  const webTermsSk = read("prezentace/sk/podminky.html");
  for (const text of [webTermsCz]) {
    assert.ok(text.includes("jednosměrný otisk (HMAC)"));
    assert.ok(text.includes("IP adresa se neukládá do databáze ani do"));
    assert.ok(text.includes("pseudonymní údaj"));
    assert.ok(text.includes("48 hodin"));
    assert.ok(text.includes("Stejná IP má každý den jiný"));
  }
  assert.ok(webTermsSk.includes("jednosmerný odtlačok (HMAC)"));
  assert.ok(webTermsSk.includes("IP adresa sa neukladá do databázy ani do logov"));
  assert.ok(webTermsSk.includes("pseudonymný údaj"));
  assert.ok(webTermsSk.includes("48 hodín"));
  assert.ok(webTermsSk.includes("Rovnaká IP má každý deň iný odtlačok"));
});

test("1.18.15 nastavení Soukromí a data popisuje otisk", () => {
  const privacy = read("src/components/settings/SettingsPrivacy.tsx");
  assert.ok(privacy.includes("jednosměrný otisk"));
  assert.ok(privacy.includes("IP se neukládá"));
  assert.ok(privacy.includes("48 hodin"));
});

test("1.18.15 verze a changelog", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(APP_VERSION_LABEL, "1.20.10 beta");
  assert.ok(CHANGELOG[0].version.startsWith("1.20.10"));
  assert.ok(CHANGELOG.some((e) => e.changes.join(" ").includes("unikátní připojení")));
  const pkg = JSON.parse(read("package.json")) as { version: string };
  assert.equal(pkg.version, "1.20.10");
});
