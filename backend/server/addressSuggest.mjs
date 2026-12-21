/**
 * Našeptávač adresy krizové karty (15. 12. 2026, Jiří).
 *
 * Služba: Geoapify Address Autocomplete, free tarif (3 000
 * kreditů/den, 5 req/s, produkční použití zdarma povoleno,
 * výsledky lze uložit, atribuce „Powered by Geoapify“ +
 * © OpenStreetMap contributors). Ověřeno z oficiálních stránek
 * 15. 12. 2026: geoapify.com/pricing, /address-autocomplete/,
 * /terms-and-conditions/, /data-processing-agreement/ (DPA,
 * EU endpoint api-eu.geoapify.com, detailní osobní údaje
 * běžně ≤ 24 h).
 *
 * Soukromí: klient volá jen backend Sama; Geoapify vidí IP
 * backendu, ne uživatele. Neposílá se jméno, ID účtu ani nic
 * jiného než rozepsaný text adresy a země. Dotaz se neloguje
 * ani neukládá. Klíč je jen v serverovém env GEOAPIFY_API_KEY,
 * nikdy v klientovi. Bez klíče je našeptávač nedostupný a
 * ruční zadání adresy funguje dál (fail-closed, žádná chyba
 * v UI). Vlastní denní strop pod free limitem chrání před
 * placením; po dosažení se vrací nedostupnost, ne faktura.
 */

export const ADDRESS_SUGGEST_DAILY_CAP = 2500;

let dayKey = "";
let dayCount = 0;

export function addressSuggestQuotaLeft(now = new Date()) {
  const key = now.toISOString().slice(0, 10);
  if (key !== dayKey) { dayKey = key; dayCount = 0; }
  return Math.max(0, ADDRESS_SUGGEST_DAILY_CAP - dayCount);
}

function consumeQuota() {
  if (addressSuggestQuotaLeft() <= 0) return false;
  dayCount += 1;
  return true;
}

export function resetAddressSuggestQuotaForTests() {
  dayKey = "";
  dayCount = 0;
}

/** Jen pole potřebná pro krizovou kartu; souřadnice se zahazují. */
export function parseGeoapifySuggestions(data) {
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.slice(0, 5).map((r) => ({
    label: typeof r?.formatted === "string" ? r.formatted : "",
    street: typeof r?.street === "string" ? r.street : "",
    houseNumber: typeof r?.housenumber === "string" ? r.housenumber : "",
    city: typeof r?.city === "string" ? r.city : "",
    postcode: typeof r?.postcode === "string" ? r.postcode : "",
  })).filter((s) => s.label || s.street || s.city);
}

/**
 * Dotaz na Geoapify. Vrací { ok:true, suggestions } nebo
 * { ok:false, code } — nikdy nevyhazuje, klient tiše přejde
 * na ruční zadání.
 */
export async function suggestAddress({ text, country, apiKey, fetchImpl = fetch }) {
  if (!apiKey) return { ok: false, code: "address_suggest_unavailable" };
  const query = typeof text === "string" ? text.trim() : "";
  if (query.length < 3 || query.length > 120) {
    return { ok: false, code: "address_suggest_query" };
  }
  const cc = country === "sk" ? "sk" : "cz";
  if (!consumeQuota()) return { ok: false, code: "address_suggest_quota" };
  const url =
    "https://api-eu.geoapify.com/v1/geocode/autocomplete" +
    `?text=${encodeURIComponent(query)}` +
    `&filter=countrycode:${cc}&lang=${cc === "sk" ? "sk" : "cs"}` +
    `&limit=5&format=json&apiKey=${encodeURIComponent(apiKey)}`;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return { ok: false, code: "address_suggest_unavailable" };
    const data = await res.json().catch(() => null);
    return { ok: true, suggestions: parseGeoapifySuggestions(data) };
  } catch {
    return { ok: false, code: "address_suggest_unavailable" };
  }
}
