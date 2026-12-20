/**
 * Našeptávač adresy krizové karty (15. 12. 2026).
 *
 * Zapíná se jen výslovným souhlasem rodiče v nastavení adresy;
 * teprve potom se rozepsaný text posílá přes backend Sama
 * službě Geoapify (free tarif, EU endpoint, atribuce
 * „Powered by Geoapify · © OpenStreetMap contributors“).
 * Bez souhlasu, offline nebo při nedostupnosti služby se nic
 * neposílá a adresa se píše ručně jako dosud. Adresa se nikam
 * navíc neukládá — vybraný návrh jen vyplní pole formuláře.
 */
import { apiBase } from "./stats";

export interface AddressSuggestion {
  label: string;
  street: string;
  houseNumber: string;
  city: string;
  postcode: string;
}

const CONSENT_KEY = "sam-address-suggest-consent";

export function addressSuggestConsent(): boolean {
  try {
    return localStorage.getItem(CONSENT_KEY) === "1";
  } catch {
    return false;
  }
}

export function setAddressSuggestConsent(on: boolean): void {
  try {
    if (on) localStorage.setItem(CONSENT_KEY, "1");
    else localStorage.removeItem(CONSENT_KEY);
  } catch {
    // Bez úložiště souhlas platí jen pro tuto obrazovku.
  }
}

/**
 * Návrhy adres z backendu; při jakékoli chybě prázdný seznam
 * (ruční zadání pokračuje bez chyby v UI).
 */
export async function fetchAddressSuggestions(
  text: string,
  country: "cz" | "sk",
  fetchImpl: typeof fetch = fetch,
): Promise<AddressSuggestion[]> {
  const query = text.trim();
  if (query.length < 3) return [];
  try {
    const res = await fetchImpl(`${apiBase()}/api/address/suggest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: query, country }),
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => null)) as {
      ok?: unknown;
      suggestions?: unknown;
    } | null;
    if (!data || data.ok !== true || !Array.isArray(data.suggestions)) return [];
    return data.suggestions
      .filter((s): s is AddressSuggestion =>
        typeof s === "object" && s !== null &&
        typeof (s as AddressSuggestion).label === "string")
      .slice(0, 5);
  } catch {
    return [];
  }
}
