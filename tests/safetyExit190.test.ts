import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_SAFETY_EXIT,
  SAFETY_EXIT_ACTIVE,
  SAFETY_EXIT_NUMBERS,
  normalizeSafetyExit,
  safetyExitCanCall,
  safetyExitTelHref,
} from "../src/lib/safetyExit";
import { APP_VERSION } from "../src/data/changelog";
import { translateSk } from "../src/lib/i18n";

/**
 * SAFETY_EXIT (1.19.0) — připraveno, zatím vůbec neaktivní.
 * Jiří 13. 12. 2026 19:31/19:33: volat jen s povolením rodiče
 * za PINem, výchozí vypnuté, potvrzení vždy; zatím neaktivní.
 */
const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "lib", "safetyExit.ts")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("1.19.0 SAFETY_EXIT je trvale neaktivní a nic nevytočí", () => {
  assert.equal(APP_VERSION, "1.20.10");
  assert.equal(SAFETY_EXIT_ACTIVE, false);
  assert.deepEqual(DEFAULT_SAFETY_EXIT, { parentEnabled: false, country: "cz" });
  // Ani uložené „povolení rodiče" funkci nezapne.
  assert.deepEqual(normalizeSafetyExit({ parentEnabled: true, country: "sk" }), {
    parentEnabled: false,
    country: "sk",
  });
  assert.equal(safetyExitCanCall({ parentEnabled: true, country: "cz" }), false);
  for (const country of ["cz", "sk"] as const) {
    for (const n of SAFETY_EXIT_NUMBERS[country]) {
      assert.equal(safetyExitTelHref({ parentEnabled: true, country }, n), null);
    }
  }
});

test("1.19.0 čísla CZ i SK včetně slovenských navíc", () => {
  assert.deepEqual(SAFETY_EXIT_NUMBERS.cz.map((n) => n.number), ["112", "150", "155", "158", "116111"]);
  assert.deepEqual(
    SAFETY_EXIT_NUMBERS.sk.map((n) => n.number),
    ["112", "150", "155", "158", "159", "18300", "116000", "116111"],
  );
  assert.ok(SAFETY_EXIT_NUMBERS.cz.find((n) => n.number === "116111")?.infoOnly);
  assert.ok(SAFETY_EXIT_NUMBERS.sk.find((n) => n.number === "116111")?.infoOnly);
});

test("1.19.0 dítě funkci neuvidí, rodič vidí poctivě neaktivní nastavení", () => {
  const comp = read("src/components/SafetyExit.tsx");
  assert.match(comp, /if \(!SAFETY_EXIT_ACTIVE\) return null;/);
  // Komponenta není zapojená do žádné dětské obrazovky.
  for (const f of ["src/App.tsx", "src/components/CallScreen.tsx", "src/components/FreeCallScreen.tsx", "src/components/HomeScreen.tsx"]) {
    assert.ok(!read(f).includes("SafetyExit"), `${f} nesmí SAFETY_EXIT zobrazovat`);
  }
  const privacy = read("src/components/settings/SettingsPrivacy.tsx");
  assert.match(privacy, /Volání skutečné pomoci z aplikace/);
  assert.match(privacy, /zatím neaktivní/);
  assert.match(privacy, /disabled/);
  const changelog = read("src/data/changelog.ts");
  assert.match(changelog, /1\.19\.0 beta/);
  assert.match(changelog, /zatím vůbec neaktivní/);
  // Slovenština nových textů bez českých hybridů.
  assert.equal(translateSk("Volání skutečné pomoci z aplikace"), "Volanie skutočnej pomoci z aplikácie");
  assert.equal(translateSk("Je to skutečné"), "Je to skutočné");
});
