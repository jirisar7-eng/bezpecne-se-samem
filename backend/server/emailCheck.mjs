/**
 * Kontrola e-mailu při registraci (15. 12. 2026, Jiří: „aby šel
 * použít pouze existující e-mail“).
 *
 * Poctivá hranice: existenci konkrétní schránky prokazuje až
 * ověřovací odkaz doručený do schránky. Před registrací umíme
 * spolehlivě zkontrolovat jen:
 *  1. formát adresy (isValidEmail v auth.mjs),
 *  2. pravděpodobný překlep známé domény (gmial.com → gmail.com)
 *     — jen návrh opravy, nikdy tichá změna ani blokace,
 *  3. MX záznamy domény — doména bez MX poštu přijímat nemůže.
 *
 * Rozhodnutí o blokaci: registrace se odmítne jen při prokazatelně
 * neexistující/nepřijímající doméně (NXDOMAIN, žádný MX, Null MX
 * podle RFC 7505). DNS výpadek, timeout nebo SERVFAIL = stav
 * „unknown“ a registraci NEblokuje — falešně pozitivní odmítnutí
 * rodiče je horší než účet, jehož ověření selže a lze ho opravit.
 * Kontrola nikdy neprozrazuje, zda účet s e-mailem existuje.
 */
import { promises as dns } from "node:dns";

/** Běžné domény CZ/SK rodičů; jen pro návrh opravy překlepu. */
export const COMMON_EMAIL_DOMAINS = [
  "gmail.com", "seznam.cz", "email.cz", "centrum.cz", "atlas.cz",
  "post.cz", "volny.cz", "tiscali.cz", "yahoo.com", "outlook.com",
  "hotmail.com", "live.com", "icloud.com", "me.com", "proton.me",
  "protonmail.com", "azet.sk", "zoznam.sk", "centrum.sk", "post.sk",
  "gmail.sk", "outlook.sk", "yahoo.sk",
];

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[n];
}

/**
 * Návrh opravy překlepu domény, nebo null. Známá doména sama
 * návrh nedostane; vzdálenost 1–2 podle délky, jednoznačně
 * nejbližší kandidát (při shodě dvou se nenavrhuje nic).
 */
export function suggestEmailDomain(email) {
  if (typeof email !== "string") return null;
  const at = email.trim().toLowerCase().lastIndexOf("@");
  if (at < 1) return null;
  const local = email.trim().slice(0, at);
  const domain = email.trim().toLowerCase().slice(at + 1);
  if (!domain || COMMON_EMAIL_DOMAINS.includes(domain)) return null;
  const maxDist = domain.length <= 8 ? 1 : 2;
  let best = null, bestDist = Infinity, tie = false;
  for (const cand of COMMON_EMAIL_DOMAINS) {
    const d = levenshtein(domain, cand);
    if (d < bestDist) { best = cand; bestDist = d; tie = false; }
    else if (d === bestDist) tie = true;
  }
  if (!best || tie || bestDist > maxDist) return null;
  return `${local}@${best}`;
}

const mxCache = new Map(); // doména -> { status, at }
const MX_CACHE_MS = 10 * 60 * 1000;

/**
 * Stav MX domény: "ok" | "no_mx" | "unknown".
 * resolveMx je injektovatelné pro testy (žádné skutečné DNS dotazy
 * v testech nejsou nutné, ale ani zakázané — e-maily se neposílají).
 */
export async function checkEmailDomainMx(domain, resolveMx = (d) => dns.resolveMx(d)) {
  const key = String(domain ?? "").trim().toLowerCase();
  if (!key || !key.includes(".")) return "no_mx";
  const cached = mxCache.get(key);
  if (cached && Date.now() - cached.at < MX_CACHE_MS) return cached.status;
  let status;
  try {
    const records = await Promise.race([
      resolveMx(key),
      new Promise((_, reject) =>
        setTimeout(() => reject(Object.assign(new Error("dns timeout"), { code: "ETIMEOUT" })), 3000)),
    ]);
    if (!Array.isArray(records) || records.length === 0) status = "no_mx";
    // Null MX (RFC 7505): jediný záznam „.“ = doména poštu nepřijímá.
    else if (records.length === 1 && (records[0].exchange === "." || records[0].exchange === "")) status = "no_mx";
    else status = "ok";
  } catch (err) {
    // NXDOMAIN / žádná data = doména prokazatelně poštu nepřijímá.
    // Vše ostatní (timeout, SERVFAIL, síť) = nevíme, neblokujeme.
    status = err?.code === "ENOTFOUND" || err?.code === "ENODATA" ? "no_mx" : "unknown";
  }
  mxCache.set(key, { status, at: Date.now() });
  return status;
}

export function clearEmailMxCacheForTests() {
  mxCache.clear();
}
