/**
 * Našeptávač adresy (15. 12. 2026): proxy na Geoapify s mock
 * fetch (žádné skutečné volání služby), bez klíče nedostupný,
 * souřadnice se zahazují, krátký dotaz odmítnut.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseGeoapifySuggestions,
  resetAddressSuggestQuotaForTests,
  suggestAddress,
} from "./server/addressSuggest.mjs";

test("parse: jen potřebná pole, bez souřadnic", () => {
  const out = parseGeoapifySuggestions({
    results: [{
      formatted: "Slunečná 12, 530 02 Pardubice, Česko",
      street: "Slunečná", housenumber: "12", city: "Pardubice",
      postcode: "530 02", lat: 50.03, lon: 15.77, place_id: "x",
    }],
  });
  assert.deepEqual(out, [{
    label: "Slunečná 12, 530 02 Pardubice, Česko",
    street: "Slunečná", houseNumber: "12", city: "Pardubice", postcode: "530 02",
  }]);
  assert.deepEqual(parseGeoapifySuggestions(null), []);
});

test("bez klíče nedostupný, krátký dotaz odmítnut, mock dotaz projde", async () => {
  resetAddressSuggestQuotaForTests();
  assert.equal((await suggestAddress({ text: "Slunečná", country: "cz", apiKey: "" })).ok, false);
  assert.equal((await suggestAddress({ text: "Sl", country: "cz", apiKey: "k" })).code, "address_suggest_query");
  let seenUrl = "";
  const ok = await suggestAddress({
    text: "Slunečná 12 Pardubice", country: "cz", apiKey: "test-key",
    fetchImpl: async (url) => {
      seenUrl = String(url);
      return { ok: true, json: async () => ({ results: [{ formatted: "Slunečná 12, Pardubice", street: "Slunečná", housenumber: "12", city: "Pardubice" }] }) };
    },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.suggestions[0].street, "Slunečná");
  assert.match(seenUrl, /api-eu\.geoapify\.com/);
  assert.match(seenUrl, /filter=countrycode:cz/);
  const down = await suggestAddress({
    text: "Slunečná 12", country: "sk", apiKey: "test-key",
    fetchImpl: async () => { throw new Error("offline"); },
  });
  assert.equal(down.ok, false);
});

const tmp = mkdtempSync(join(tmpdir(), "mz-addr-"));
process.env.DATA_DIR = tmp;
process.env.ADMIN_TOKEN = "test-admin-token-addr";
const { createApp } = await import("./server.mjs");

test("API: bez klíče 503, s mock klíčem návrhy", async () => {
  resetAddressSuggestQuotaForTests();
  const noKey = createApp({ geoapifyApiKey: "" }).listen(0, "127.0.0.1");
  await new Promise((r) => noKey.once("listening", r));
  const withKey = createApp({
    geoapifyApiKey: "test-key",
    addressSuggestFetch: async () => ({
      ok: true,
      json: async () => ({ results: [{ formatted: "Hlavná 1, Bratislava", street: "Hlavná", housenumber: "1", city: "Bratislava" }] }),
    }),
  }).listen(0, "127.0.0.1");
  await new Promise((r) => withKey.once("listening", r));
  try {
    const post = async (server, body) => {
      const res = await fetch(`http://127.0.0.1:${server.address().port}/api/address/suggest`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: res.status, body: await res.json() };
    };
    const a = await post(noKey, { text: "Slunečná 12", country: "cz" });
    assert.equal(a.status, 503);
    assert.deepEqual(a.body.suggestions, []);
    const b = await post(withKey, { text: "Hlavná 1", country: "sk" });
    assert.equal(b.status, 200);
    assert.equal(b.body.suggestions[0].city, "Bratislava");
  } finally {
    noKey.close();
    withKey.close();
  }
});

test.after(() => rmSync(tmp, { recursive: true, force: true }));
