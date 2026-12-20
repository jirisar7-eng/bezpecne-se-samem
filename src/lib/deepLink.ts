/**
 * Přímé odkazy do Účtu rodiče (1.18.17, nález P1-2 auditu 1.18.16).
 *
 * - `?ucet=1` (nebo `#ucet`) z prezentačního webu,
 * - `?reset=<token>` z e-mailu na reset hesla (1.18.16),
 * - `#overeni=<token>` z e-mailu na ověření e-mailu (1.18.17) —
 *   token je ve fragmentu, ne v query, takže se neposílá na
 *   server a neskončí v logu proxy; backend tak odkaz posílá.
 *
 * Reset a ověření z tokenu běží od 1.18.21 (ROD-269/273) na úzké
 * obrazovce bez PIN brány (AccountTokenScreen) — neodemyká PIN
 * ani nastavení. ?ucet=1 bez tokenu dál jde přes PIN jako jinde.
 * Při takové návštěvě se úvodní obrazovka ani průvodce pro rodiče
 * nesmí postavit před akci z odkazu — dřív se
 * při nepotvrzeném intru ukázalo intro a průvodce a klik na krok
 * průvodce čekající účet/reset přepsal. Potlačení intra/průvodce
 * platí jen pro tuhle návštěvu: potvrzení intra se nezapisuje,
 * takže příští běžná návštěva intro ukáže jako obvykle.
 *
 * Čisté funkce bez DOM, aby šly testovat v node; App je volá
 * už v useState initializeru podle URL, takže intro ani neblikne.
 */

export interface AccountDeepLink {
  /** Token z odkazu ?reset=… (null = odkaz není reset). */
  resetToken: string | null;
  /** Token z odkazu #overeni=… (null = odkaz není ověření e-mailu). */
  verifyToken: string | null;
}

/**
 * Rozpozná přímý odkaz do Účtu rodiče z query stringu a hashe.
 * Vrací null, když adresa žádný takový odkaz nenese.
 */
export function parseAccountDeepLink(search: string, hash: string): AccountDeepLink | null {
  const params = new URLSearchParams(search);
  const resetToken = params.get("reset") || null;
  // Ověření e-mailu chodí jen fragmentem #overeni=<token> (backend
  // ho tak posílá); ?verify= se záměrně nepodporuje, aby token
  // nikdy nešel v query stringu na server / do logů.
  let verifyToken: string | null = null;
  if (hash.startsWith("#overeni=")) {
    const raw = hash.slice("#overeni=".length);
    try {
      verifyToken = decodeURIComponent(raw) || null;
    } catch {
      verifyToken = raw || null;
    }
  }
  // QA-004 (1.19.2): platný je jen ?ucet=1 (a starší #ucet).
  // ?ucet=0 / ?ucet= / ?ucet=cokoli účet neotevírá — neplatný
  // parametr se chová jako žádný odkaz a App ho z adresy uklidí.
  if (params.get("ucet") !== "1" && !resetToken && !verifyToken && hash !== "#ucet") {
    return null;
  }
  return { resetToken, verifyToken };
}

/** Akce z tokenu v odkazu: reset má přednost před ověřením. */
export function deepLinkTokenKind(
  deepLink: AccountDeepLink | null,
): "reset" | "verify" | null {
  if (!deepLink) return null;
  if (deepLink.resetToken) return "reset";
  if (deepLink.verifyToken) return "verify";
  return null;
}

/**
 * Vyžaduje přímý odkaz PIN bránu? Od 1.20.9 ne (kontrakt Účtu
 * rodiče 18. 12. 2026): přihlášení k Účtu rodiče je bez PINu,
 * ?ucet=1 otevře rovnou účet a správa účtu se zamyká až uvnitř.
 * Reset/ověření z e-mailu PIN nevyžadovaly už dřív (ROD-269/273).
 */
export function requiresPinForDeepLink(
  _deepLink: AccountDeepLink | null,
): boolean {
  return false;
}

/**
 * Má se při načtení ukázat úvodní obrazovka? Jen když ještě není
 * potvrzená A návštěva nepřišla přes přímý odkaz do Účtu rodiče.
 * Potlačení je jen pro tuhle návštěvu — potvrzení se nezapisuje.
 */
export function shouldOpenIntroOnLoad(
  introAcknowledged: boolean,
  deepLink: AccountDeepLink | null,
): boolean {
  return !introAcknowledged && deepLink === null;
}

/**
 * Smí se průvodce pro rodiče sám nabídnout po intru? Při návštěvě
 * přes přímý odkaz ne — rodič míří do Účtu rodiče, ne do průvodce.
 */
export function shouldOfferGuideOnLoad(deepLink: AccountDeepLink | null): boolean {
  return deepLink === null;
}

/**
 * Klik na krok průvodce nesmí přepsat čekající účet/reset/ověření:
 * dokud čeká token z e-mailového odkazu, vede krok průvodce do
 * Účtu rodiče (kde se reset/ověření dokončí), ne na svůj cíl.
 * Bez čekajícího tokenu platí cíl kroku beze změny.
 */
export function resolveGuideNavigation<T>(hasPendingAccountToken: boolean, target: T, accountTarget: T): T {
  return hasPendingAccountToken ? accountTarget : target;
}

/**
 * Jazyk z adresy (QA-003, 1.19.2): slovenský web odkazuje na
 * /app/?lang=sk (účet /app/?ucet=1&lang=sk). Explicitní volba
 * z adresy má přednost před uloženým nastavením a uloží se,
 * takže slovenština drží i po obnovení a offline. Ruční změna
 * v nastavení pak platí dál — parametr se z adresy hned uklidí,
 * takže uloženou volbu znovu nepřepíše. Neplatný jazyk
 * (?lang=xx) se ignoruje a platí uložené nastavení.
 */
export type UrlLanguage = "cs" | "sk";

export function parseLanguageDeepLink(search: string): UrlLanguage | null {
  const raw = new URLSearchParams(search).get("lang");
  if (!raw) return null;
  const norm = raw.trim().toLowerCase();
  if (norm === "sk" || norm.startsWith("sk-") || norm.startsWith("sk_")) return "sk";
  if (norm === "cs" || norm.startsWith("cs-") || norm.startsWith("cs_")) return "cs";
  return null;
}

/** Explicitní jazyk z adresy > uložené nastavení > čeština. */
export function resolveInitialLanguage(
  stored: UrlLanguage | undefined,
  fromUrl: UrlLanguage | null,
): UrlLanguage {
  return fromUrl ?? stored ?? "cs";
}

/**
 * Čekající záměr ?ucet=1 (QA-004, 1.19.2): parametr se z adresy
 * uklidí hned při startu, takže obnovení stránky (refresh,
 * přechod na novou verzi PWA) by záměr ztratilo a rodič by
 * skončil doma místo na PIN bráně účtu. Záměr proto drží
 * sessionStorage — stejně jako čekající reset/ověření tokeny —
 * dokud PIN neproběhne nebo ho rodič nezruší (Zpět / systémové
 * zpět). Neodemyká PIN ani roli, jen obnoví PIN bránu.
 */
export const PENDING_ACCOUNT_KEY = "mz-pending-account-deep-link";

export function savePendingAccountDeepLink(): void {
  try { sessionStorage.setItem(PENDING_ACCOUNT_KEY, "1"); } catch { /* úložiště nedostupné */ }
}
export function peekPendingAccountDeepLink(): boolean {
  try { return sessionStorage.getItem(PENDING_ACCOUNT_KEY) === "1"; } catch { return false; }
}
export function clearPendingAccountDeepLink(): void {
  try { sessionStorage.removeItem(PENDING_ACCOUNT_KEY); } catch { /* úložiště nedostupné */ }
}
