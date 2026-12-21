import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "data", "changelog.ts")));
assert.ok(root, "kořen projektu nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

test("dokumenty a smlouvy jen na webu, v aplikaci jen odkazy (14. 12. 2026)", () => {
  const screen = read("src/components/TermsScreen.tsx");
  assert.ok(screen.split("\n").length < 200, "TermsScreen zase obsahuje plné znění");
  for (const full of ["9.8.", "8.3.", "Kontaktní formulář", "AiProviderTable"]) {
    assert.ok(!screen.includes(full), `TermsScreen: plný text ${full} patří na web`);
  }
  const docs = ["podminky.html","ochrana-osobnich-udaju.html","cookies.html","ai-informace.html",
    "bezpecnost-a-soukromi.html","provozovatel.html","dobrovolnici.html",
    "e-smlouva-dobrovolnika.html","administrace-dobrovolniku.html","podpora.html","kontakt.html"];
  for (const f of docs) {
    assert.ok(screen.includes(f), `chybí odkaz ${f}`);
    assert.ok(existsSync(join(root as string, "prezentace", f)), `web CZ: chybí ${f}`);
    assert.ok(existsSync(join(root as string, "prezentace/sk", f)), `web SK: chybí ${f}`);
  }
  assert.ok(screen.includes("openExternalHttps"), "odkazy se otevírají externě (APK)");
  assert.ok(screen.includes("podminky-2026-12-15"), "verze znění podmínek");
  const login = read("src/components/settings/account/SettingsAccountLogin.tsx");
  assert.ok(login.includes("https://zachranar.tatovacesta.cz/podminky.html"), "registrace odkazuje na webové podmínky absolutně");
});
