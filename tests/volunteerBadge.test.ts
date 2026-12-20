/**
 * Štítek dobrovolnické role v účtu aplikace (14. 12. 2026):
 * fetchMe vrací volunteerBadge + účinná oprávnění z backendu,
 * starší backend bez polí = žádný štítek (ne chyba), UI účtu
 * štítek ukazuje a slovenština ho překládá.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fetchMe, setSessionToken } from "../src/lib/serverAi";
import { translateSk } from "../src/lib/i18n";

function installStorage() {
  const local = new Map<string, string>();
  const g = globalThis as Record<string, unknown>;
  const orig = g.localStorage;
  g.localStorage = {
    getItem: (k: string) => local.get(k) ?? null,
    setItem: (k: string, v: string) => void local.set(k, v),
    removeItem: (k: string) => void local.delete(k),
  };
  return () => void (g.localStorage = orig);
}

test("fetchMe: štítek a oprávnění dobrovolníka, starší backend bez štítku", async () => {
  const restoreStorage = installStorage();
  const original = globalThis.fetch;
  let withBadge = true;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({
        ok: true,
        email: "editor@example.cz",
        role: "user",
        emailVerified: true,
        serverConsent: false,
        chatgptConnected: false,
        ...(withBadge
          ? {
              volunteerBadge: { role: "editor", labelCs: "Editor obsahu", labelSk: "Editor obsahu" },
              volunteerPermissions: ["dashboard.read", "feedback.decide"],
            }
          : {}),
      }),
      { status: 200 },
    )) as typeof fetch;
  try {
    setSessionToken("token-test");
    const me = await fetchMe("");
    assert.equal(me?.volunteerBadge?.labelCs, "Editor obsahu");
    assert.deepEqual(me?.volunteerPermissions, ["dashboard.read", "feedback.decide"]);
    withBadge = false;
    const old = await fetchMe("");
    assert.equal(old?.volunteerBadge, null);
    assert.deepEqual(old?.volunteerPermissions, []);
  } finally {
    globalThis.fetch = original;
    restoreStorage();
  }
});

test("UI účtu štítek ukazuje, slovenština překládá", () => {
  const account = readFileSync("src/components/settings/SettingsAccount.tsx", "utf8");
  assert.ok(account.includes("volunteer-role-badge"));
  assert.ok(account.includes("Dobrovolnická práce běží v Controlu"));
  assert.equal(translateSk("Dobrovolník"), "Dobrovoľník");
  assert.equal(translateSk("Administrátor dobrovolníků"), "Administrátor dobrovoľníkov");
  assert.equal(
    translateSk("Dobrovolnická práce běží v Controlu podle vašich oprávnění."),
    "Dobrovoľnícka práca beží v Controlu podľa vašich oprávnení.",
  );
});
