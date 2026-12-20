import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  USAGE_TYPES,
  localProfileLimit,
  normalizeUsageTypes,
} from "../src/lib/usageTypes";

test("způsob užívání: doma hned 5, škola po schválení 30, víc voleb", () => {
  const home = USAGE_TYPES.find((t) => t.key === "home")!;
  const school = USAGE_TYPES.find((t) => t.key === "school")!;
  assert.equal(home.approvalRequired, false);
  assert.equal(home.defaultProfileLimit, 5);
  assert.equal(school.approvalRequired, true);
  assert.equal(school.defaultProfileLimit, 30);
  assert.deepEqual(normalizeUsageTypes(["school", "home"]), ["home", "school"]);
  assert.equal(normalizeUsageTypes(["vesmir"]), null);
  assert.equal(localProfileLimit([]), 5);
  assert.equal(localProfileLimit(["home", "school"]), 30);
});

test("registrace, účet a profily nesou texty licence CZ", () => {
  const picker = readFileSync("src/components/settings/account/UsageTypesPicker.tsx", "utf8");
  assert.match(picker, /Licence je zdarma pro všechny způsoby užívání/);
  assert.match(picker, /školním e-mailem na doméně školy/);
  assert.match(picker, /vlastní vnitřní pravidla pro práci s AI/);
  assert.match(picker, /podmínky poskytovatele AI/);
  const login = readFileSync("src/components/settings/account/SettingsAccountLogin.tsx", "utf8");
  assert.match(login, /UsageTypesPicker/);
  assert.match(login, /savePendingUsageTypes/);
  const usage = readFileSync("src/components/settings/account/SettingsAccountUsage.tsx", "utf8");
  assert.match(usage, /Požádat o víc profilů zdarma/);
  assert.match(usage, /Pozvat učitele/);
  assert.match(usage, /Pravidla školy pro AI/);
  const profiles = readFileSync("src/components/ProfilesScreen.tsx", "utf8");
  assert.match(profiles, /Hledat profil/);
  assert.match(profiles, /Dosáhli jste limitu/);
  assert.match(profiles, /každý profil vidí jen svůj/);
});

test("P1-3/P1-4: převod jen se souhlasem, export/výmaz texty", () => {
  const usage = readFileSync("src/components/settings/account/SettingsAccountUsage.tsx", "utf8");
  assert.match(usage, /Převod profilů dětí mezi účty je dočasně vypnutý do právní revize/);
  assert.match(usage, /Odebrat bez převodu/);
  assert.match(usage, /Odebrat a převést profily/);
  assert.match(usage, /Udělit souhlas s převodem/);
  assert.match(usage, /Právní základ vůči rodičům/);
  assert.doesNotMatch(usage, /jen se zkopírují správci/);
  // 1.20.9: export a smazání celého účtu jsou v Data účtu, ne v trezoru.
  const data = readFileSync("src/components/settings/account/SettingsAccountData.tsx", "utf8");
  assert.match(data, /tickety a podněty/);
  assert.match(data, /vázané na váš e-mail a členství/);
  assert.match(data, /organization_admin_last/);
  const vault = readFileSync("src/components/settings/account/SettingsAccountVault.tsx", "utf8");
  assert.doesNotMatch(vault, /Smazat celý účet/);
});
