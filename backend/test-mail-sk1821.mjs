/**
 * Testy e-mailových šablon cs/sk (1.18.21) — reset hesla a ověření
 * e-mailu mají slovenskou variantu podle jazyka požadavku klienta;
 * čeština zůstává výchozí, admin upozornění česky.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  licenseVerifyEmailTemplate,
  normalizeMailLanguage,
  resetEmailTemplate,
  teacherInviteEmailTemplate,
  verificationEmailTemplate,
} from "./server/mail.mjs";
import { readFileSync } from "node:fs";

test("jazyk e-mailu: jen sk je slovenština, jinak čeština", () => {
  assert.equal(normalizeMailLanguage("sk"), "sk");
  assert.equal(normalizeMailLanguage("cs"), "cs");
  assert.equal(normalizeMailLanguage(undefined), "cs");
  assert.equal(normalizeMailLanguage("de"), "cs");
  assert.equal(normalizeMailLanguage("SK"), "cs");
});

test("reset hesla: šablona CZ i SK s odkazem a platností", () => {
  const link = "https://zachranar.tatovacesta.cz/app/?reset=TOKEN";
  const cs = resetEmailTemplate("cs", link);
  assert.equal(cs.subject, "Bezpečně se Samem — nastavení nového hesla");
  assert.ok(cs.text.includes(link) && cs.text.includes("Odkaz platí 1 hodinu"));
  const sk = resetEmailTemplate("sk", link);
  assert.equal(sk.subject, "Bezpečne so Samom — nastavenie nového hesla");
  assert.ok(sk.text.includes(link) && sk.text.includes("Odkaz platí 1 hodinu a dá sa použiť len raz."));
  assert.ok(sk.text.includes("Ak ste o reset hesla nežiadali"));
  assert.ok(!/Bezpečně|požádali|nastavení nového/.test(sk.subject + sk.text), "SK reset obsahuje češtinu");
  // Bez jazyka = čeština jako dosud.
  assert.equal(resetEmailTemplate(undefined, link).subject, cs.subject);
});

test("ověření e-mailu: šablona CZ i SK s odkazem a platností", () => {
  const link = "https://zachranar.tatovacesta.cz/app/#overeni=TOKEN";
  const cs = verificationEmailTemplate("cs", link);
  assert.equal(cs.subject, "Bezpečně se Samem — ověření e-mailu účtu rodiče");
  assert.ok(cs.text.includes(link) && cs.text.includes("Odkaz platí 24 hodin"));
  const sk = verificationEmailTemplate("sk", link);
  assert.equal(sk.subject, "Bezpečne so Samom — overenie e-mailu účtu rodiča");
  assert.ok(sk.text.includes(link) && sk.text.includes("Odkaz platí 24 hodín a dá sa použiť len raz."));
  assert.ok(sk.text.includes("Ak ste účet nezakladali"));
  assert.ok(!/Bezpečně|ověření|účtu rodiče/.test(sk.subject + sk.text), "SK ověření obsahuje češtinu");
  assert.equal(verificationEmailTemplate("xx", link).subject, cs.subject);
});

test("server předává jazyk požadavku do šablon, admin zůstává česky", () => {
  const server = readFileSync(new URL("./server.mjs", import.meta.url), "utf8");
  assert.ok(server.includes("requestMailLanguage(req)"));
  assert.ok(server.includes("sendResetEmail(email, token, requestMailLanguage(req))"));
  assert.ok(server.includes("queueVerificationEmail(userId, email, requestMailLanguage(req))"));
  const mail = readFileSync(new URL("./server/mail.mjs", import.meta.url), "utf8");
  assert.ok(mail.includes("[Bezpečně se Samem] Nový ticket"), "admin upozornění má zůstat česky");
});

test("P1-5: ověření licence a pozvánka učitele CZ i SK s platností odkazu", () => {
  const licLink = "https://zachranar.tatovacesta.cz/zadost-o-licenci.html#overeni=TOKEN";
  const cs = licenseVerifyEmailTemplate("cs", { link: licLink, organizationName: "ZŠ Příklad", usageType: "school" });
  assert.ok(cs.text.includes(licLink) && cs.text.includes("Odkaz platí 7 dní"));
  const sk = licenseVerifyEmailTemplate("sk", { link: licLink, organizationName: "ZŠ Príklad", usageType: "school" });
  assert.ok(sk.subject.includes("Overte e-mail"));
  assert.ok(sk.text.includes(licLink) && sk.text.includes("Odkaz platí 7 dní"));
  assert.ok(!/Bezpečně|ověřte|žádost o bezplatnou/.test(sk.subject + sk.text), "SK licence obsahuje češtinu");

  const invLink = "https://zachranar.tatovacesta.cz/app/#pozvanka-ucitele=TOKEN";
  const invCs = teacherInviteEmailTemplate("cs", { link: invLink, organizationName: "ZŠ Příklad" });
  assert.ok(invCs.text.includes(invLink) && invCs.text.includes("Odkaz platí 14 dní"));
  const invSk = teacherInviteEmailTemplate("sk", { link: invLink, organizationName: "ZŠ Príklad" });
  assert.ok(invSk.subject.includes("Pozvánka do školskej licencie"));
  assert.ok(invSk.text.includes(invLink) && invSk.text.includes("Odkaz platí 14 dní"));
  assert.ok(!/Bezpečně|správce školy|Pozvánku přijmete/.test(invSk.subject + invSk.text), "SK pozvánka obsahuje češtinu");
});
