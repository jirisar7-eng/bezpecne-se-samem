/**
 * Kontrola e-mailu + našeptávač adresy (15. 12. 2026):
 * překlepy domén, formát, souhlas s našeptávačem a tichý
 * fallback bez návrhů (offline / nedostupná služba).
 */
import test from "node:test";
import assert from "node:assert/strict";
import { isValidEmailFormat, suggestEmailTypo } from "../src/lib/emailCheck";
import {
  addressSuggestConsent,
  fetchAddressSuggestions,
  setAddressSuggestConsent,
} from "../src/lib/addressSuggest";
import { translateSk } from "../src/lib/i18n";

test("překlep domény navrhne opravu, správná adresa ne", () => {
  assert.equal(suggestEmailTypo("rodic@gmial.com"), "rodic@gmail.com");
  assert.equal(suggestEmailTypo("rodic@seznm.cz"), "rodic@seznam.cz");
  assert.equal(suggestEmailTypo("rodic@zoznam.skk"), "rodic@zoznam.sk");
  assert.equal(suggestEmailTypo("rodic@gmail.com"), null);
  assert.equal(suggestEmailTypo("rodic@skola-obec.cz"), null);
});

test("formát e-mailu", () => {
  assert.equal(isValidEmailFormat("rodic@example.cz"), true);
  assert.equal(isValidEmailFormat("rodic@"), false);
  assert.equal(isValidEmailFormat("rodic example.cz"), false);
});

test("našeptávač: bez návrhů při chybě, návrhy z mock odpovědi", async () => {
  const offline = async () => { throw new Error("offline"); };
  assert.deepEqual(await fetchAddressSuggestions("Slunečná", "cz", offline as typeof fetch), []);
  assert.deepEqual(await fetchAddressSuggestions("Sl", "cz", offline as typeof fetch), []);
  const mock = async () => ({
    ok: true,
    json: async () => ({
      ok: true,
      suggestions: [{ label: "Slunečná 12, Pardubice", street: "Slunečná", houseNumber: "12", city: "Pardubice", postcode: "" }],
    }),
  });
  const list = await fetchAddressSuggestions("Slunečná 12", "cz", mock as unknown as typeof fetch);
  assert.equal(list.length, 1);
  assert.equal(list[0].street, "Slunečná");
});

test("souhlas s našeptávačem je výchozí vypnutý a jde odvolat", () => {
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
  };
  assert.equal(addressSuggestConsent(), false);
  setAddressSuggestConsent(true);
  assert.equal(addressSuggestConsent(), true);
  setAddressSuggestConsent(false);
  assert.equal(addressSuggestConsent(), false);
});

test("SK texty nových hlášek", () => {
  assert.match(translateSk("Zapnout našeptávač adresy"), /Zapnúť našepkávač/);
  assert.match(
    translateSk("Doména tohoto e-mailu nepřijímá poštu. Zkontrolujte prosím adresu, ověřovací odkaz by nedorazil."),
    /neprijíma poštu/,
  );
});
