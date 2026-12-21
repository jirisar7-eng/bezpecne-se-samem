/**
 * Kontrola e-mailu při registraci (15. 12. 2026).
 *
 * Poctivá hranice: existenci schránky prokazuje až ověřovací
 * odkaz. Klient umí formát a návrh opravy překlepu známé domény
 * (stejný seznam jako backend server/emailCheck.mjs); MX stav
 * domény ověřuje backend přes POST /api/auth/email-check.
 */

export const COMMON_EMAIL_DOMAINS = [
  "gmail.com", "seznam.cz", "email.cz", "centrum.cz", "atlas.cz",
  "post.cz", "volny.cz", "tiscali.cz", "yahoo.com", "outlook.com",
  "hotmail.com", "live.com", "icloud.com", "me.com", "proton.me",
  "protonmail.com", "azet.sk", "zoznam.sk", "centrum.sk", "post.sk",
  "gmail.sk", "outlook.sk", "yahoo.sk",
];

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

function levenshtein(a: string, b: string): number {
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

/** Návrh opravy překlepu domény, nebo null (nikdy tichá změna). */
export function suggestEmailTypo(email: string): string | null {
  const trimmed = email.trim();
  const at = trimmed.toLowerCase().lastIndexOf("@");
  if (at < 1) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.toLowerCase().slice(at + 1);
  if (!domain || COMMON_EMAIL_DOMAINS.includes(domain)) return null;
  const maxDist = domain.length <= 8 ? 1 : 2;
  let best: string | null = null, bestDist = Infinity, tie = false;
  for (const cand of COMMON_EMAIL_DOMAINS) {
    const d = levenshtein(domain, cand);
    if (d < bestDist) { best = cand; bestDist = d; tie = false; }
    else if (d === bestDist) tie = true;
  }
  if (!best || tie || bestDist > maxDist) return null;
  return `${local}@${best}`;
}

export type EmailMxStatus = "ok" | "no_mx" | "unknown";

export interface EmailCheckResult {
  formatValid: boolean;
  suggestion: string | null;
  mx: EmailMxStatus;
}
