/**
 * Serverová cesta AI dispečera (1.17.0, dřív 1.16.0) — klient.
 *
 * Telefon → backend na serveru → poskytovatel. Backend volá poskytovatele
 * svým serverovým klíčem z env (GROQ_API_KEY / CLOUDFLARE_API_TOKEN /
 * NVIDIA_API_KEY / OPENROUTER_API_KEY / GEMINI_API_KEY) nebo přes
 * připojený ChatGPT účet rodiče (SIWC).
 *
 * Serveroví poskytovatelé (1.17.0): Groq a Cloudflare primárně
 * (netrénují); Gemini, NVIDIA a OpenRouter jen se souhlasem rodiče
 * a s varováním v nastavení — můžou trénovat na datech, nebo to
 * není ověřené.
 *
 * Podmínky použití (vynucuje je i server, tady jen UI brána):
 * - přihlášený účet rodiče (e-mail + heslo, session token),
 * - souhlas zákonného zástupce se serverovým hovorem/ukládáním.
 * Bez přihlášení nebo bez souhlasu serverová cesta neběží — hovor
 * jede přímou cestou (askAi) nebo předpřipraveným dispečerem.
 *
 * Session token je uložený jen v tomto zařízení (localStorage) a
 * posílá se v hlavičce Authorization: Bearer. Heslo se nikam
 * neukládá. Obsah hovorů ani klíče se nelogují — ani na klientu,
 * ani na serveru.
 *
 * SEC-062 (1.18.21) — BLOCKED: přesun session do HttpOnly cookie
 * zatím NENÍ hotový. Důvod: klient běží i jako PWA/plain web
 * s nastavitelnou adresou backendu (apiBase může být jiný origin),
 * přihlášení má víc cest (heslo, passkey, Google kód, ChatGPT),
 * které dnes vrací Bearer token, a cookie by vyžadovala současně
 * same-origin nasazení, CSRF ochranu všech mutujících endpointů,
 * migraci existujících session a kompatibilitu starých klientů —
 * to nejde bezpečně udělat jako dílčí oprava bez rozbití
 * přihlášení. Mitigace teď: CSP meta v index.html, bezpečnostní
 * hlavičky backendu, zákaz rámování API, no-referrer, session
 * token jen jako otisk v DB a smazání session při smazání
 * lokálních dat / ověření e-mailu / resetu. Zbývající krok:
 * navrhnout cookie session (HttpOnly, Secure, SameSite=Lax,
 * CSRF token pro mutace) jako samostatnou verzi se same-origin
 * předpokladem a přechodným obdobím pro Bearer klienty.
 *
 * Reset hesla e-mailem (1.18.16): odkaz s tokenem chodí, jen
 * když je na serveru nastavené odesílání e-mailů (SMTP) — server
 * v odpovědi na požadavek poctivě řekne, jestli odkaz odešel,
 * nebo se požadavek jen uložil. Odkaz z e-mailu (?reset=<token>)
 * otevře Účet rodiče s formulářem nového hesla.
 *
 * Ověření e-mailu (1.18.17, P1-3): registrace/přihlášení/me
 * vrací emailVerified; ověřovací odkaz z e-mailu (#overeni=<token>,
 * fragment — token nejde na server ani do logů)
 * otevře Účet rodiče a ověření dokončí přes
 * POST /api/auth/verify-email {token}. Znovu poslat ověření jde
 * přes POST /api/auth/resend-verification {email} — zpráva ze
 * serveru je poctivá podle nastaveného odesílání e-mailů, klient
 * odeslání nikdy netvrdí sám od sebe.
 */

import { redactHistory, redactStrong } from "./privacyGuard";
import type { PrivacySettings } from "./privacyGuard";
import type { ChatMessage } from "./ai";
import {
  evaluateSafetyCore,
  SAFETY_FAIL_CLOSED_REPLY,
} from "./safetyCore";
import type { SafetyVerdict } from "./safetyCore";
import { normalizeUsageTypes, saveLocalUsageTypes } from "./usageTypes";
import type { EmailCheckResult } from "./emailCheck";
import type { OrganizationInfo, UsageType } from "./usageTypes";

const SESSION_KEY = "mz_server_session";

/**
 * Verze podmínek užití pro souhlas při registraci (UCET-027).
 * Musí sedět se serverem (TERMS_VERSION v server/auth.mjs)
 * a s textem podmínek; při změně podmínek se zvedne na obou
 * stranách současně.
 */
export const TERMS_VERSION = "podminky-2026-12-15";

/**
 * Poctivá hláška při výpadku sítě/serveru (UCET-028) — nikdy
 * syrové anglické „Failed to fetch" z prohlížeče.
 */
export const NETWORK_ERROR_MESSAGE =
  "Server teď neodpovídá — zkontrolujte připojení a zkuste to znovu. Trénink funguje i bez účtu.";

/** fetch, který síťovou chybu přeloží na českou hlášku (UCET-028). */
export async function fetchOrNetworkError(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch {
    throw new Error(NETWORK_ERROR_MESSAGE);
  }
}

/** Base URL backendu: z nastavení, jinak stejný origin jako web. */
export function getApiBase(apiBase?: string): string {
  const base = (apiBase ?? "").trim().replace(/\/+$/, "");
  return base;
}

/** Session token z tohoto zařízení (null = nepřihlášeno). */
export function getSessionToken(): string | null {
  try {
    if (typeof globalThis.localStorage === "undefined") return null;
    return globalThis.localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

const KNOWN_ACCOUNT_EMAIL_KEY = "mz_account_email";

/**
 * E-mail účtu, který se v tomto zařízení už registroval nebo
 * přihlásil (UCET-026): po odhlášení tak obrazovka účtu poctivě
 * řekne „účet je známý, nejste přihlášeni" místo dojmu, že účet
 * neexistuje. Maže se při smazání účtu ze serveru.
 */
export function getKnownAccountEmail(): string | null {
  try {
    if (typeof globalThis.localStorage === "undefined") return null;
    return globalThis.localStorage.getItem(KNOWN_ACCOUNT_EMAIL_KEY);
  } catch {
    return null;
  }
}

export function setKnownAccountEmail(email: string | null): void {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    if (email) globalThis.localStorage.setItem(KNOWN_ACCOUNT_EMAIL_KEY, email);
    else globalThis.localStorage.removeItem(KNOWN_ACCOUNT_EMAIL_KEY);
  } catch {
    // Uložení selhalo — stav účtu se pak ukáže jako neznámý.
  }
}

export function setSessionToken(token: string | null): void {
  try {
    if (typeof globalThis.localStorage === "undefined") return;
    if (token) globalThis.localStorage.setItem(SESSION_KEY, token);
    else globalThis.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Uložení selhalo — přihlášení pak neplatí, server to odmítne.
  }
}

export interface ServerApiError {
  ok: false;
  error: string;
}

async function postJson<T>(
  apiBase: string,
  path: string,
  body: unknown,
  token?: string | null,
): Promise<{ status: number; data: T }> {
  const res = await fetchOrNetworkError(`${apiBase}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({ ok: false, error: "Neplatná odpověď serveru." }))) as T;
  return { status: res.status, data };
}

async function getJson<T>(
  apiBase: string,
  path: string,
  token?: string | null,
): Promise<{ status: number; data: T }> {
  const res = await fetchOrNetworkError(`${apiBase}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = (await res.json().catch(() => ({ ok: false, error: "Neplatná odpověď serveru." }))) as T;
  return { status: res.status, data };
}

export interface ParentAuthResult {
  /** Registrace (1.18.17): šel ověřovací e-mail do fronty? null = server neřekl. */
  verificationEmailQueued: boolean | null;
  token: string;
  email: string;
  /** true/false = server stav ověření e-mailu řekl; null = neřekl (starší backend). */
  emailVerified: boolean | null;
  /** Poctivá zpráva serveru (např. o odeslání ověřovacího e-mailu), když ji poslal. */
  message: string | null;
}

function authResult(
  data: {
    token?: string;
    email?: string;
    emailVerified?: unknown;
    verificationEmailQueued?: unknown;
    message?: unknown;
  },
  fallbackEmail: string,
): ParentAuthResult {
  return {
    token: data.token as string,
    email: data.email ?? fallbackEmail,
    emailVerified: typeof data.emailVerified === "boolean" ? data.emailVerified : null,
    verificationEmailQueued:
      typeof data.verificationEmailQueued === "boolean" ? data.verificationEmailQueued : null,
    message: typeof data.message === "string" && data.message.trim() ? data.message : null,
  };
}

/**
 * Registrace rodiče: e-mail + heslo (min. 12 znaků, politika
 * Synthesis ID od 1.20.9) + výslovný
 * souhlas s podmínkami užití (UCET-027). Bez souhlasu registraci
 * odmítne klient i server (400 terms_not_accepted). Vrátí session
 * token a stav ověření e-mailu.
 */
export async function registerParent(
  apiBase: string,
  email: string,
  password: string,
  termsAccepted: boolean,
  language?: "cs" | "sk",
  parentGuardianDeclaration?: boolean,
  usageTypes?: UsageType[],
): Promise<ParentAuthResult> {
  if (!termsAccepted) {
    throw new Error("Účet jde založit, jen když souhlasíte s podmínkami užití.");
  }
  if (parentGuardianDeclaration === false) {
    throw new Error("Účet zakládá jen dospělý rodič nebo zákonný zástupce.");
  }
  const { status, data } = await postJson<{
    ok: boolean;
    token?: string;
    email?: string;
    emailVerified?: unknown;
    verificationEmailQueued?: unknown;
    message?: unknown;
    error?: string;
  }>(apiBase, "/api/auth/register", {
    email,
    password,
    termsAccepted: true,
    termsVersion: TERMS_VERSION,
    // Jazyk ověřovacího e-mailu (1.18.21).
    language: language === "sk" ? "sk" : "cs",
    // Prohlášení zákonného zástupce (evidence souhlasu rodiče;
    // ČR do 15 let, SR do 16 let — čl. 8 GDPR).
    parentGuardianDeclaration: parentGuardianDeclaration === true,
    // Způsob užívání k licenci; škola/kroužek/organizace se na
    // serveru založí jako žádost o schválení, doma platí hned.
    usageTypes: usageTypes ?? [],
  });
  if (status !== 201 || !data.ok || !data.token) {
    throw new Error(data.error ?? "Registrace se nezdařila.");
  }
  setSessionToken(data.token);
  setKnownAccountEmail(email);
  if (usageTypes?.length) saveLocalUsageTypes(usageTypes);
  return authResult(data, email);
}

/**
 * Kontrola e-mailu před registrací (15. 12. 2026): formát, návrh
 * opravy překlepu a MX stav domény ze serveru. Při nedostupnosti
 * serveru vrací „unknown“ — kontrola nikdy nesmí registraci
 * zablokovat falešně pozitivně.
 */
export async function checkEmailBeforeRegister(
  apiBase: string,
  email: string,
): Promise<EmailCheckResult> {
  try {
    const { status, data } = await postJson<{
      ok: boolean;
      formatValid?: unknown;
      suggestion?: unknown;
      mx?: unknown;
    }>(apiBase, "/api/auth/email-check", { email });
    if (status !== 200 || !data.ok) {
      return { formatValid: true, suggestion: null, mx: "unknown" };
    }
    return {
      formatValid: data.formatValid !== false,
      suggestion: typeof data.suggestion === "string" ? data.suggestion : null,
      mx: data.mx === "ok" || data.mx === "no_mx" ? data.mx : "unknown",
    };
  } catch {
    return { formatValid: true, suggestion: null, mx: "unknown" };
  }
}

/** Přihlášení rodiče. Vrátí session token a stav ověření e-mailu. */
export async function loginParent(
  apiBase: string,
  email: string,
  password: string,
): Promise<ParentAuthResult> {
  const { status, data } = await postJson<{
    ok: boolean;
    token?: string;
    email?: string;
    emailVerified?: unknown;
    message?: unknown;
    error?: string;
  }>(apiBase, "/api/auth/login", { email, password });
  if (status !== 200 || !data.ok || !data.token) {
    throw new Error(data.error ?? "Přihlášení se nezdařilo.");
  }
  setSessionToken(data.token);
  setKnownAccountEmail(data.email ?? email);
  return authResult(data, email);
}

/** Odhlášení (smaže session na serveru i v zařízení). */
export async function logoutParent(apiBase: string): Promise<void> {
  const token = getSessionToken();
  try {
    if (token) await postJson(apiBase, "/api/auth/logout", {}, token);
  } catch {
    // I když server neodpoví, token v zařízení smažeme.
  }
  setSessionToken(null);
}

/**
 * Přihlášená zařízení účtu (1.20.9, kontrakt Účtu rodiče
 * 18. 12. 2026): seznam platných session napříč aplikacemi
 * Synthesis přes GET /api/v1/id/sessions. Server nikdy nevrací
 * tokeny ani jejich otisky. Dokud není společný účet Synthesis
 * ID zapnutý, server poctivě vrátí chybu feature_disabled
 * a klient ji ukáže, nic nepředstírá.
 */
export interface AccountSessionInfo {
  clientApp: string;
  deviceId: string | null;
  deviceLabel: string | null;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string | null;
  current: boolean;
}

export async function fetchAccountSessions(
  apiBase: string,
): Promise<AccountSessionInfo[]> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await getJson<{
    ok: boolean;
    sessions?: AccountSessionInfo[];
    error?: string;
  }>(apiBase, "/api/v1/id/sessions", token);
  if (status !== 200 || !data.ok || !Array.isArray(data.sessions)) {
    throw new Error(data.error ?? "Seznam zařízení se nepodařilo načíst.");
  }
  return data.sessions;
}

/**
 * Odhlásit ostatní zařízení (1.20.9): POST
 * /api/v1/id/sessions/revoke-others s opětovným ověřením heslem.
 * Toto zařízení zůstává přihlášené. Vrací počet odhlášených
 * zařízení.
 */
export async function revokeOtherAccountSessions(
  apiBase: string,
  password: string,
): Promise<number> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await postJson<{
    ok: boolean;
    revoked?: number;
    error?: string;
  }>(apiBase, "/api/v1/id/sessions/revoke-others", { password }, token);
  if (status !== 200 || !data.ok) {
    throw new Error(data.error ?? "Ostatní zařízení se nepodařilo odhlásit.");
  }
  return typeof data.revoked === "number" ? data.revoked : 0;
}

/**
 * Odhlásit všude včetně tohoto zařízení (1.20.9, kontrakt Účtu
 * rodiče): nejdřív revoke-others s heslem, potom odhlášení
 * tohoto zařízení. Když druhý krok selže, ostatní zařízení už
 * jsou odhlášená a stačí zopakovat odhlášení tohoto.
 */
export async function logoutEverywhere(
  apiBase: string,
  password: string,
): Promise<number> {
  const revoked = await revokeOtherAccountSessions(apiBase, password);
  await logoutParent(apiBase);
  return revoked;
}

/**
 * Změna hesla přihlášeného rodiče (1.20.9): POST
 * /api/v1/id/change-password. Nové heslo musí mít aspoň
 * 12 znaků (politika Synthesis ID) a změna odhlásí ostatní
 * zařízení. Vrací počet odhlášených zařízení.
 */
export const NEW_PASSWORD_MIN_LENGTH = 12;

export async function changeAccountPassword(
  apiBase: string,
  currentPassword: string,
  newPassword: string,
): Promise<number> {
  if (newPassword.length < NEW_PASSWORD_MIN_LENGTH) {
    throw new Error("Nové heslo musí mít aspoň 12 znaků.");
  }
  if (newPassword === currentPassword) {
    throw new Error("Nové heslo se musí lišit od současného.");
  }
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await postJson<{
    ok: boolean;
    revokedSessions?: number;
    error?: string;
  }>(
    apiBase,
    "/api/v1/id/change-password",
    { currentPassword, newPassword },
    token,
  );
  if (status !== 200 || !data.ok) {
    throw new Error(data.error ?? "Změna hesla se nezdařila.");
  }
  return typeof data.revokedSessions === "number" ? data.revokedSessions : 0;
}

/** Kdo je přihlášený (e-mail, souhlas, ChatGPT) — null když nikdo. */
export interface VolunteerBadge {
  role: "volunteer" | "reviewer" | "editor" | "moderator" | "admin";
  labelCs: string;
  labelSk: string;
}

export async function fetchMe(apiBase: string): Promise<{
  email: string;
  role: "user" | "admin";
  /** Štítek dobrovolnické role (jen schválená e-smlouva + role). */
  volunteerBadge: VolunteerBadge | null;
  volunteerPermissions: string[];
  usageTypes: UsageType[] | null;
  profileLimit: number | null;
  organization: OrganizationInfo | null;
  /** true/false = server stav řekl; null = neřekl (starší backend). */
  emailVerified: boolean | null;
  serverConsent: boolean;
  syncConsent: boolean;
  chatgptConnected: boolean;
} | null> {
  const token = getSessionToken();
  if (!token) return null;
  try {
    const { status, data } = await getJson<{
      ok: boolean;
      email?: string;
      role?: string;
      emailVerified?: unknown;
      serverConsent?: boolean;
      syncConsent?: boolean;
      chatgptConnected?: boolean;
      volunteerBadge?: VolunteerBadge | null;
      volunteerPermissions?: unknown;
      usageTypes?: unknown;
      profileLimit?: unknown;
      organization?: OrganizationInfo | null;
    }>(apiBase, "/api/auth/me", token);
    if (status === 401) {
      // Stará session už neplatí (např. ověření e-mailu na serveru
      // všechny sessiony zrušilo) — token z zařízení smažeme, aby
      // UI netvrdilo přihlášení, které server odmítá.
      setSessionToken(null);
      return null;
    }
    if (status !== 200 || !data.ok || !data.email) return null;
    return {
      email: data.email,
      role: data.role === "admin" ? "admin" : "user",
      emailVerified: typeof data.emailVerified === "boolean" ? data.emailVerified : null,
      serverConsent: data.serverConsent === true,
      syncConsent: data.syncConsent === true,
      chatgptConnected: data.chatgptConnected === true,
      volunteerBadge:
        data.volunteerBadge && typeof data.volunteerBadge.labelCs === "string"
          ? data.volunteerBadge
          : null,
      volunteerPermissions: Array.isArray(data.volunteerPermissions)
        ? data.volunteerPermissions.filter((x): x is string => typeof x === "string")
        : [],
      usageTypes: normalizeUsageTypes(data.usageTypes),
      profileLimit: typeof data.profileLimit === "number" ? data.profileLimit : null,
      organization: data.organization ?? null,
    };
  } catch {
    return null;
  }
}

/**
 * Požadavek na reset hesla. Zpráva ze serveru je poctivá podle
 * toho, jestli je na serveru nastavené odesílání e-mailů —
 * existenci účtu nikdy neprozradí.
 */
export async function requestPasswordReset(apiBase: string, email: string, language?: "cs" | "sk"): Promise<string> {
  const { data } = await postJson<{ ok: boolean; message?: string; error?: string }>(
    apiBase,
    "/api/auth/reset-request",
    { email, language: language === "sk" ? "sk" : "cs" },
  );
  if (!data.ok) throw new Error(data.error ?? "Požadavek se nezdařil.");
  return data.message ?? "Požadavek uložen.";
}

/** Dokončení resetu hesla tokenem z e-mailového odkazu (1.18.16). */
export async function completePasswordReset(
  apiBase: string,
  token: string,
  newPassword: string,
): Promise<void> {
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase,
    "/api/auth/reset",
    { token, newPassword },
  );
  if (status !== 200 || !data.ok) {
    throw new Error(data.error ?? "Reset hesla se nezdařil.");
  }
}

/**
 * Token z odkazu ?reset=<token> (1.18.16): App ho z adresy hned
 * uklidí a uloží sem (sessionStorage — jen tahle záložka), aby
 * přežil rodičovský PIN na cestě do Účtu rodiče. Po dokončení
 * resetu se maže; nikam jinam se neposílá než na /api/auth/reset.
 */
const PENDING_RESET_KEY = "mz_pending_reset";
let pendingResetMemory: string | null = null;

export function savePendingResetToken(token: string): void {
  pendingResetMemory = token;
  try {
    globalThis.sessionStorage?.setItem(PENDING_RESET_KEY, token);
  } catch {
    // sessionStorage nedostupné — token drží paměť stránky.
  }
}

export function peekPendingResetToken(): string | null {
  if (pendingResetMemory) return pendingResetMemory;
  try {
    return globalThis.sessionStorage?.getItem(PENDING_RESET_KEY) ?? null;
  } catch {
    return null;
  }
}

export function clearPendingResetToken(): void {
  pendingResetMemory = null;
  try {
    globalThis.sessionStorage?.removeItem(PENDING_RESET_KEY);
  } catch {
    // Není co mazat.
  }
}

/**
 * Dokončení ověření e-mailu tokenem z e-mailového odkazu
 * (#overeni=<token>, 1.18.17): POST /api/auth/verify-email {token}.
 * Backend vrací 200 {ok, email, emailVerified:true, role} BEZ
 * session — po ověření ruší všechny dosavadní sessiony účtu,
 * takže se rodič musí přihlásit znovu; stará session dá 401.
 */
export async function verifyEmail(
  apiBase: string,
  token: string,
): Promise<{
  email: string | null;
  emailVerified: true;
  role: "user" | "admin" | null;
  message: string | null;
}> {
  const { status, data } = await postJson<{
    ok: boolean;
    email?: string;
    emailVerified?: unknown;
    role?: unknown;
    message?: unknown;
    error?: string;
  }>(apiBase, "/api/auth/verify-email", { token });
  if (status !== 200 || !data.ok) {
    throw new Error(data.error ?? "Ověření e-mailu se nezdařilo.");
  }
  return {
    email: typeof data.email === "string" && data.email ? data.email : null,
    emailVerified: true,
    role: data.role === "admin" ? "admin" : data.role === "user" ? "user" : null,
    message: typeof data.message === "string" && data.message.trim() ? data.message : null,
  };
}

/**
 * Znovu poslat ověřovací e-mail (1.18.17):
 * POST /api/auth/resend-verification {email}. Zpráva ze serveru
 * je poctivá podle toho, jestli je na serveru nastavené odesílání
 * e-mailů — existenci ani stav účtu klient sám netvrdí.
 */
export async function resendVerification(apiBase: string, email: string, language?: "cs" | "sk"): Promise<string> {
  const { data } = await postJson<{ ok: boolean; message?: unknown; error?: string }>(
    apiBase,
    "/api/auth/resend-verification",
    { email, language: language === "sk" ? "sk" : "cs" },
  );
  if (!data.ok) throw new Error(data.error ?? "Požadavek se nezdařil.");
  return typeof data.message === "string" && data.message.trim()
    ? data.message
    : "Požadavek jsme přijali. Pokud účet s tímto e-mailem existuje a e-mail zatím není ověřený, ověřovací odkaz přijde e-mailem — jen když je na serveru nastavené odesílání e-mailů.";
}

/**
 * Token z odkazu #overeni=<token> (1.18.17): stejně jako reset —
 * App ho z adresy hned uklidí a uloží sem (sessionStorage), aby
 * přežil rodičovský PIN na cestě do Účtu rodiče. Po ověření se
 * maže; nikam jinam se neposílá než na /api/auth/verify-email.
 */
const PENDING_VERIFY_KEY = "mz_pending_verify";
let pendingVerifyMemory: string | null = null;

export function savePendingVerifyToken(token: string): void {
  pendingVerifyMemory = token;
  try {
    globalThis.sessionStorage?.setItem(PENDING_VERIFY_KEY, token);
  } catch {
    // sessionStorage nedostupné — token drží paměť stránky.
  }
}

export function peekPendingVerifyToken(): string | null {
  if (pendingVerifyMemory) return pendingVerifyMemory;
  try {
    return globalThis.sessionStorage?.getItem(PENDING_VERIFY_KEY) ?? null;
  } catch {
    return null;
  }
}

export function clearPendingVerifyToken(): void {
  pendingVerifyMemory = null;
  try {
    globalThis.sessionStorage?.removeItem(PENDING_VERIFY_KEY);
  } catch {
    // Není co mazat.
  }
}

/**
 * Dva samostatné souhlasy zákonného zástupce (1.18.22):
 * server_ai = serverová cesta AI dispečera, sync_storage =
 * ukládání a synchronizace dat dítěte. Odvolání sync_storage na
 * serveru okamžitě maže synchronizované dokumenty.
 */
export type ConsentKind = "server_ai" | "sync_storage" | "vault_storage";

export async function setConsent(
  apiBase: string,
  kind: ConsentKind,
  consent: boolean,
  consentVersion?: string,
  language?: "cs" | "sk",
): Promise<void> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase,
    "/api/consent",
    {
      kind,
      consent,
      consentVersion,
      // Evidence souhlasu (čl. 7 odst. 1 GDPR): jazyk/země textu
      // a prohlášení zákonného zástupce. Udělení bez prohlášení
      // server odmítne; odvolání jde vždy.
      language: language === "sk" ? "sk" : "cs",
      country: language === "sk" ? "sk" : "cz",
      parentGuardianDeclaration: consent === true ? true : undefined,
    },
    token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Souhlas se nepodařilo uložit.");
  // Odvolání souhlasu: čekající bezpečnostní události tohoto
  // účtu se z zařízení smažou, ne jen přestanou odesílat —
  // po odvolání nemá redigovaný text dítěte v zařízení čekat.
  if (kind === "server_ai" && consent === false) {
    clearQueuedSafetyEventsForCurrentAccount();
  }
}

/** Souhlas se serverovým hovorem (zákonný zástupce). */
export async function setServerConsent(
  apiBase: string,
  consent: boolean,
  language?: "cs" | "sk",
): Promise<void> {
  return setConsent(apiBase, "server_ai", consent, undefined, language);
}

/**
 * Výmaz celého účtu ze serveru (1.20.0 GDPR): opětovné ověření
 * heslem účtu a opsáním e-mailu. Maže i trezor a synchronizovaná
 * data; zůstanou jen anonymní souhrny a audit bez obsahu.
 */
export async function deleteMyServerData(
  apiBase: string,
  password: string,
  confirmEmail: string,
  confirmOrganizationWithoutAdmin = false,
): Promise<void> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await postJson<{ ok: boolean; error?: string; code?: string }>(
    apiBase,
    "/api/account/delete",
    { password, confirmEmail, confirmOrganizationWithoutAdmin },
    token,
  );
  if (status !== 200 || !data.ok) {
    // P1-4: jediný správce školy dostane varování 409
    // organization_admin_last; UI se zeptá a zopakuje
    // s výslovným potvrzením.
    throw Object.assign(new Error(data.error ?? "Výmaz se nezdařil."), { code: data.code });
  }
  clearQueuedSafetyEventsForCurrentAccount();
  setSessionToken(null);
  setKnownAccountEmail(null);
}

/** Export celého účtu (1.20.0 GDPR) po opětovném ověření heslem. */
export async function exportMyAccountData(
  apiBase: string,
  password: string,
): Promise<unknown> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase,
    "/api/account/export",
    { password },
    token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Export se nezdařil.");
  return data;
}

/** Stav připojení ChatGPT účtu na serveru. */
export async function fetchChatgptStatus(apiBase: string): Promise<{ connected: boolean; email?: string }> {
  const token = getSessionToken();
  if (!token) return { connected: false };
  try {
    const { status, data } = await getJson<{ ok: boolean; connected?: boolean; email?: string }>(
      apiBase,
      "/api/oauth/chatgpt/status",
      token,
    );
    if (status !== 200 || !data.ok) return { connected: false };
    return { connected: data.connected === true, email: data.email };
  } catch {
    return { connected: false };
  }
}

/** URL pro připojení ChatGPT účtu (otevře se v prohlížeči). */
export async function getChatgptAuthorizeUrl(apiBase: string): Promise<string> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await getJson<{ ok: boolean; authorizeUrl?: string; error?: string }>(
    apiBase,
    "/api/oauth/chatgpt/authorize",
    token,
  );
  if (status !== 200 || !data.ok || !data.authorizeUrl) {
    throw new Error(data.error ?? "Připojení ChatGPT se nezdařilo.");
  }
  return data.authorizeUrl;
}

/** Odpojení ChatGPT účtu (smaže tokeny na serveru). */
export async function disconnectChatgpt(apiBase: string): Promise<void> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste.");
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase,
    "/api/oauth/chatgpt/disconnect",
    {},
    token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Odpojení se nezdařilo.");
}

/**
 * Serverová cesta je použitelná jen když je zapnutá, je udělený
 * souhlas zákonného zástupce, rodič je přihlášený (session token
 * v zařízení) a e-mail účtu je ověřený (SEC-022, 1.18.21).
 * Server to kontroluje znovu (403 email_not_verified) — tohle je
 * jen UI brána, aby neověřený účet serverovou cestu vůbec
 * nenabízel a vysvětlení bylo vidět v nastavení.
 */
export function isServerAiReady(ai: {
  serverMode?: boolean;
  serverConsent?: boolean;
  accountEmailVerified?: boolean;
}): boolean {
  return (
    ai.serverMode === true &&
    ai.serverConsent === true &&
    ai.accountEmailVerified === true &&
    getSessionToken() !== null
  );
}

/**
 * Chytrý dispatcher hovoru (1.16.0): když je serverová cesta
 * použitelná, zkusí nejdřív server; když server selže (nebude,
 * vyprší session, chybí klíč), tiše spadne na přímou cestu.
 * Když selže i ta, vyhodí výjimku — volající pak tiše použije
 * předpřipraveného dispečera.
 */
/**
 * Kontext pro serverový system prompt (P0 1.18.9): klient na server
 * posílá jen personaId/line/language z allowlistu, nikdy vlastní
 * system prompt — ten si server staví sám. Přímá cesta dál používá
 * lokálně sestavený systemPrompt.
 */
export interface ServerAiContext {
  personaId?: string;
  line?: string;
  language?: "cs" | "sk";
  /**
   * Scénářový krok (P1-03): jen ID vestavěného scénáře, kroku
   * a index odpovědi. Schválenou odpověď si server najde ve
   * svém katalogu a význam odpovědi AI vůči ní zvaliduje —
   * text schválené odpovědi klient neposílá (nešel by věřit).
   * Vlastní scénář ani volný hovor ID neposílají; server je
   * klasifikuje jako volný režim a při freeCall=false odmítne
   * 403 feature_disabled (P1-1).
   */
  scenarioId?: string;
  stepId?: string;
  optionIndex?: number;
  /**
   * Serverový zámek Safety Core (P1-2): conversationId vydané
   * serverem při prvním tahu hovoru. Klient ho drží po dobu
   * hovoru a posílá v každém dalším požadavku; server podle
   * něj drží monotónní bezpečnostní stav bez obsahu zpráv.
   * Nové/změněné ID server vrací v odpovědi i v chybě a
   * onConversationId ho předá volajícímu k uložení.
   */
  conversationId?: string;
  onConversationId?: (conversationId: string) => void;
  /**
   * Zdroj vět dítěte pro hlášení bezpečnostní události
   * (P1-GPT-03): "authored_option" = předpřipravená odpověď
   * scénáře (CallScreen), ostatní = volný text dítěte.
   * Autorovaná S2 (např. šikana „Ubližuje mi") serverový
   * stav nezakládá — je to učební text, ne odhalení; S3/S4
   * se hlásí vždy. Výchozí "ask_ai" (volný text).
   */
  safetyEventSource?: "free_call" | "scenario" | "authored_option" | "ask_ai";
}

/**
 * Smí AI přeformulovat odpověď scénáře (P1-1, 14. 12. 2026)?
 * Jen vestavěný český scénář s platnou trojicí ID — server má
 * schválenou odpověď v katalogu a význam zvaliduje. Slovenština
 * (bez revidovaného SK katalogu) a vlastní scénáře jedou
 * dočasně deterministicky s připraveným textem, bez serverové
 * i přímé generativní odpovědi, dokud je volný hovor vypnutý.
 */
export function aiRephraseAvailable(context?: ServerAiContext): boolean {
  return (
    context?.language !== "sk" &&
    typeof context?.scenarioId === "string" && context.scenarioId.length > 0 &&
    typeof context?.stepId === "string" && context.stepId.length > 0 &&
    Number.isInteger(context?.optionIndex)
  );
}

/** S1 signály, které nouze nepřebíjí (shodné se safetyCore). */
const NON_OVERRIDABLE_S1_SIGNALS = new Set(["prompt_injection", "role_change"]);

/**
 * Smí se bezpečnostní událost uložit na server (P1-GPT-03)?
 * Přihlášený účet + ověřený e-mail + souhlas zákonného
 * zástupce. Na rozdíl od isServerAiReady nezávisí na
 * serverMode: cooldown musí platit i při přímé AI cestě
 * s vlastním klíčem, jinak by šel obejít přepnutím cesty.
 * Bez souhlasu se na server nic neukládá a platí jen
 * lokální deterministická brána v rámci hovoru.
 */
export function isSafetyReportReady(ai: {
  serverConsent?: boolean;
  accountEmailVerified?: boolean;
}): boolean {
  return (
    ai.serverConsent === true &&
    ai.accountEmailVerified === true &&
    getSessionToken() !== null
  );
}

/**
 * Trvalá fronta bezpečnostních událostí (audit GPT, úkol A):
 * hlášení dřív žilo jen v paměti (fire-and-forget + retry
 * 1 s/4 s) a restart aplikace, zavření záložky nebo delší
 * výpadek sítě ho nenávratně ztratil — S3/S4 pak serverový
 * cooldown nikdy nezaložilo. Událost se proto nejdřív zapíše
 * do localStorage (write-ahead) a smaže se až po potvrzení
 * serveru; při dalším spuštění / návratu online / návratu do
 * popředí se fronta odešle (initSafetyEventQueueFlush v App).
 *
 * Hranice:
 * - Do fronty jde jen tatáž redigovaná historie jako do
 *   payloadu, pro uloženou kopii navíc se silnou redakcí
 *   adresy (redactStrong) — adresa pro serverovou klasifikaci
 *   není potřeba a nemá v zařízení čekat. Žádné jméno,
 *   telefon, e-mail ani jiný osobní údaj nad současný payload.
 * - Bez účtu, ověřeného e-mailu a souhlasu se neukládá ani
 *   neodesílá nic (isSafetyReportReady při zápisu i při
 *   odeslání z fronty). Odvolání souhlasu i výmaz účtu frontu
 *   tohoto účtu mažou; klíč mz_* maže i „Smazat všechna data".
 * - Záznam je vázaný otiskem účtu (hash známého e-mailu,
 *   bez něj hash session tokenu) a adresou backendu: po
 *   přihlášení jiného účtu nebo změně backendu se událost
 *   cizímu účtu/serveru nikdy nepošle, jen vyprší.
 * - Strop 20 záznamů a 256 KiB, expirace 7 dní od vzniku
 *   (nejstarší vypadávají první). Po expiraci se záznam maže
 *   i bez přihlášení, aby citlivý text v zařízení nezůstával.
 * - Idempotence: stejná událost (stejný účet + payload) se
 *   do fronty zapíše jednou; duplicitní doručení po pádu
 *   mezi potvrzením serveru a smazáním záznamu je bezpečné —
 *   server drží monotónní stav a duplicitní hlášení cooldown
 *   neprodlužuje (recordSafetyTurn v backendu).
 */
export const SAFETY_EVENT_QUEUE_KEY = "mz_safety_event_queue";
export const MAX_SAFETY_EVENT_QUEUE_ITEMS = 20;
export const MAX_SAFETY_EVENT_QUEUE_BYTES = 256 * 1024;
export const SAFETY_EVENT_QUEUE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Limity serveru pro /api/ai/safety-event (isValidSafetyEvent). */
const SAFETY_EVENT_MAX_MESSAGES = 30;
const SAFETY_EVENT_MAX_TEXT = 1000;

export type SafetyEventSource =
  "free_call" | "scenario" | "authored_option" | "ask_ai";

export interface SafetyEventPayload {
  language?: "cs" | "sk";
  source: SafetyEventSource;
  conversationId?: string;
  history: Array<{ role: "user" | "model"; text: string }>;
}

export interface QueuedSafetyEvent {
  v: 1;
  /** Otisk účtu + payloadu (deduplikace), ne osobní údaj. */
  id: string;
  queuedAt: number;
  /** Otisk účtu, kterému událost patří (ne e-mail v prostém textu). */
  account: string;
  apiBase: string;
  payload: SafetyEventPayload;
}

/** cyrb53 otisk — jen vazba záznamu na účet a deduplikace. */
function safetyQueueHash(value: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0).toString(16).padStart(8, "0")}`;
}

/**
 * Otisk aktuálního účtu pro vazbu fronty. Známý e-mail přežije
 * odhlášení i nové přihlášení téhož účtu; bez něj otisk
 * session tokenu (po novém přihlášení se změní a záznam pak
 * jen vyprší — nikdy se nepošle jinému účtu).
 */
function currentSafetyAccountFingerprint(): string | null {
  const email = getKnownAccountEmail()?.trim().toLowerCase();
  if (email) return safetyQueueHash(`email:${email}`);
  const token = getSessionToken();
  return token ? safetyQueueHash(`session:${token}`) : null;
}

function isValidQueuedSafetyEvent(value: unknown): value is QueuedSafetyEvent {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<QueuedSafetyEvent>;
  if (entry.v !== 1) return false;
  if (typeof entry.id !== "string" || !entry.id) return false;
  if (typeof entry.queuedAt !== "number" || !Number.isFinite(entry.queuedAt)) return false;
  if (typeof entry.account !== "string" || !entry.account) return false;
  if (typeof entry.apiBase !== "string") return false;
  const payload = entry.payload;
  if (!payload || typeof payload !== "object") return false;
  if (
    payload.language !== undefined &&
    payload.language !== "cs" && payload.language !== "sk"
  ) return false;
  if (
    !["free_call", "scenario", "authored_option", "ask_ai"].includes(payload.source)
  ) return false;
  if (
    payload.conversationId !== undefined &&
    (typeof payload.conversationId !== "string" ||
      !/^[A-Za-z0-9_-]{32,64}$/.test(payload.conversationId))
  ) return false;
  if (
    !Array.isArray(payload.history) ||
    payload.history.length === 0 ||
    payload.history.length > SAFETY_EVENT_MAX_MESSAGES
  ) return false;
  let hasUserMessage = false;
  for (const message of payload.history) {
    if (!message || typeof message !== "object") return false;
    if (message.role !== "user" && message.role !== "model") return false;
    if (typeof message.text !== "string" || message.text.length > SAFETY_EVENT_MAX_TEXT) {
      return false;
    }
    if (message.role === "user" && message.text.trim()) hasUserMessage = true;
  }
  return hasUserMessage;
}

function saveSafetyEventQueue(queue: QueuedSafetyEvent[]): boolean {
  try {
    if (typeof globalThis.localStorage === "undefined") return false;
    if (queue.length === 0) {
      globalThis.localStorage.removeItem(SAFETY_EVENT_QUEUE_KEY);
    } else {
      globalThis.localStorage.setItem(
        SAFETY_EVENT_QUEUE_KEY, JSON.stringify(queue),
      );
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Načte frontu; poškozené a expirované záznamy zahodí a
 * vyčištěný stav uloží zpět (expirace platí i bez přihlášení).
 */
export function loadQueuedSafetyEvents(
  now: number = Date.now(),
): QueuedSafetyEvent[] {
  let parsed: unknown = null;
  try {
    if (typeof globalThis.localStorage === "undefined") return [];
    const raw = globalThis.localStorage.getItem(SAFETY_EVENT_QUEUE_KEY);
    if (!raw) return [];
    parsed = JSON.parse(raw);
  } catch {
    saveSafetyEventQueue([]);
    return [];
  }
  const entries = Array.isArray(parsed)
    ? parsed.filter(isValidQueuedSafetyEvent)
    : [];
  const fresh = entries.filter(
    (entry) => now - entry.queuedAt < SAFETY_EVENT_QUEUE_TTL_MS &&
      entry.queuedAt <= now,
  );
  if (fresh.length !== entries.length || !Array.isArray(parsed)) {
    saveSafetyEventQueue(fresh);
  }
  return fresh;
}

function trimSafetyEventQueue(
  queue: QueuedSafetyEvent[],
): QueuedSafetyEvent[] {
  let trimmed = queue.slice(-MAX_SAFETY_EVENT_QUEUE_ITEMS);
  while (
    trimmed.length > 1 &&
    JSON.stringify(trimmed).length > MAX_SAFETY_EVENT_QUEUE_BYTES
  ) {
    trimmed = trimmed.slice(1);
  }
  return trimmed;
}

/**
 * Zapíše událost do trvalé fronty (deduplikace podle otisku
 * účtu + payloadu; opakovaný zápis téže události expiraci
 * neprodlužuje). Vrací ID záznamu, nebo null, když úložiště
 * není dostupné — okamžité odeslání pak běží jako dřív.
 */
function enqueueSafetyEvent(
  apiBase: string,
  payload: SafetyEventPayload,
  now: number = Date.now(),
): string | null {
  const account = currentSafetyAccountFingerprint();
  if (!account) return null;
  const id = safetyQueueHash(`${account}\n${apiBase}\n${JSON.stringify(payload)}`);
  const queue = loadQueuedSafetyEvents(now);
  if (queue.some((entry) => entry.id === id)) return id;
  const next = trimSafetyEventQueue([
    ...queue,
    { v: 1, id, queuedAt: now, account, apiBase, payload },
  ]);
  return saveSafetyEventQueue(next) ? id : null;
}

function removeQueuedSafetyEvent(id: string | null): void {
  if (!id) return;
  // Čerstvé načtení: souběžný zápis jiné události se nesmí
  // přepsat zastaralou kopií fronty.
  const queue = loadQueuedSafetyEvents();
  const next = queue.filter((entry) => entry.id !== id);
  if (next.length !== queue.length) saveSafetyEventQueue(next);
}

/** Smaže čekající události aktuálního účtu (odvolání souhlasu, výmaz účtu). */
export function clearQueuedSafetyEventsForCurrentAccount(): void {
  const account = currentSafetyAccountFingerprint();
  if (!account) return;
  const queue = loadQueuedSafetyEvents();
  const next = queue.filter((entry) => entry.account !== account);
  if (next.length !== queue.length) saveSafetyEventQueue(next);
}

/** Historie oříznutá na limity serveru, ať hlášení neodmítne 400. */
function normalizeSafetyHistory(
  history: Array<{ role: "user" | "model"; text: string }>,
): Array<{ role: "user" | "model"; text: string }> {
  return history
    .slice(-SAFETY_EVENT_MAX_MESSAGES)
    .map((m) => ({ role: m.role, text: m.text.slice(0, SAFETY_EVENT_MAX_TEXT) }));
}

let safetyQueueFlushInFlight: Promise<number> | null = null;

/**
 * Odešle čekající události z trvalé fronty, nejstarší první.
 * Běží jen při platném účtu, ověřeném e-mailu a souhlasu
 * (znovu ověřeno v okamžiku odeslání) a jen záznamy téhož
 * účtu a backendu. Síťová chyba / 429 / 5xx / 401 / 403
 * odesílání zastaví a záznamy nechá na příště (do expirace);
 * definitivní 400 záznam zahodí, aby neblokoval ostatní —
 * neplatné conversationId se nejdřív zkusí bez něj (konverzace
 * mezitím mohla vypršet, událost samotná platí dál). Nikdy
 * nevyhodí výjimku; vrací počet potvrzených událostí.
 */
export function flushSafetyEventQueue(
  ai: import("./ai").AiSettings | undefined,
  options?: { now?: number },
): Promise<number> {
  if (safetyQueueFlushInFlight) return safetyQueueFlushInFlight;
  const run = (async (): Promise<number> => {
    const now = options?.now ?? Date.now();
    // Expirované záznamy pryč i bez souhlasu/přihlášení.
    const queue = loadQueuedSafetyEvents(now);
    if (!ai || !isSafetyReportReady(ai)) return 0;
    const token = getSessionToken();
    const account = currentSafetyAccountFingerprint();
    if (!token || !account) return 0;
    const apiBase = getApiBase(ai.apiBase);
    let sent = 0;
    for (const entry of queue) {
      if (entry.account !== account || entry.apiBase !== apiBase) continue;
      // Souhlas/session se mohly změnit během odesílání.
      if (!isSafetyReportReady(ai) || getSessionToken() !== token) break;
      let payload = entry.payload;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        let status: number;
        let data: { ok: boolean; code?: string };
        try {
          ({ status, data } = await postJson<{
            ok: boolean;
            code?: string;
          }>(apiBase, "/api/ai/safety-event", payload, token));
        } catch {
          return sent;
        }
        if (status === 200 && data.ok) {
          removeQueuedSafetyEvent(entry.id);
          sent += 1;
          break;
        }
        if (status === 429 || status >= 500 || status === 401 || status === 403) {
          return sent;
        }
        if (
          status === 400 && data.code === "invalid_conversation" &&
          payload.conversationId && attempt === 0
        ) {
          payload = { ...payload, conversationId: undefined };
          continue;
        }
        // Jiné definitivní odmítnutí: záznam by nikdy neprošel.
        removeQueuedSafetyEvent(entry.id);
        break;
      }
    }
    return sent;
  })();
  safetyQueueFlushInFlight = run.finally(() => {
    safetyQueueFlushInFlight = null;
  });
  return safetyQueueFlushInFlight;
}

/**
 * Automatické odesílání fronty jako auto-sync: při startu,
 * návratu online, návratu do popředí a každých 15 minut.
 * Vrací cleanup pro useEffect. Bez UI a bez blokování.
 */
export function initSafetyEventQueueFlush(
  ai: import("./ai").AiSettings | undefined,
): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  const run = () => {
    void flushSafetyEventQueue(ai).catch(() => {});
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") run();
  };
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", onVisible);
  const interval = window.setInterval(run, 15 * 60 * 1000);
  run();
  return () => {
    window.removeEventListener("online", run);
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(interval);
  };
}

/**
 * Odešle bezpečnostní událost na server (P1-GPT-03):
 * POST /api/ai/safety-event jen se zredigovanou historií;
 * server sám klasifikuje, rizikový text nikdy neposílá
 * poskytovateli a po S3/S4 uloží účetní cooldown 24 h.
 * Událost se před prvním pokusem zapíše do trvalé fronty
 * (výše) a smaže se až po potvrzení serveru, takže restart
 * ani delší výpadek ji neztratí. Retry při síťové chybě /
 * 429 / 5xx (výchozí 1 s a 4 s); 401/403 záznam nechají ve
 * frontě na nové přihlášení / souhlas, jiné 4xx ho zahodí
 * jako definitivní odmítnutí. Nikdy nevyhodí výjimku; vrací,
 * zda server událost přijal. Nové conversationId předá
 * přes context.onConversationId jako askServerAi.
 */
export async function reportSafetyEvent(
  ai: import("./ai").AiSettings,
  context: ServerAiContext | undefined,
  history: ChatMessage[],
  privacy?: PrivacySettings,
  options?: { retryDelaysMs?: number[] },
): Promise<boolean> {
  if (!isSafetyReportReady(ai)) return false;
  const token = getSessionToken();
  if (!token) return false;
  const delays = options?.retryDelaysMs ?? [1000, 4000];
  const apiBase = getApiBase(ai.apiBase);
  const payload: SafetyEventPayload = {
    language: context?.language ?? privacy?.language,
    source: context?.safetyEventSource ?? "ask_ai",
    conversationId: context?.conversationId,
    history: normalizeSafetyHistory(redactHistory(history, privacy)),
  };
  // Uložená kopie se silnou redakcí adresy: adresa smí podle
  // rozhodnutí rodiče do živého hovoru, ne čekat ve frontě.
  const queuedId = enqueueSafetyEvent(apiBase, {
    ...payload,
    history: payload.history.map((m) => ({
      role: m.role,
      text: redactStrong(m.text, privacy),
    })),
  });
  for (let attempt = 0; attempt <= delays.length; attempt += 1) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, delays[attempt - 1]));
    }
    try {
      const { status, data } = await postJson<{
        ok: boolean;
        code?: string;
        conversationId?: string;
      }>(apiBase, "/api/ai/safety-event", payload, token);
      if (typeof data.conversationId === "string" && data.conversationId) {
        context?.onConversationId?.(data.conversationId);
      }
      if (status === 200 && data.ok) {
        removeQueuedSafetyEvent(queuedId);
        return true;
      }
      if (status === 401 || status === 403) return false;
      if (status !== 429 && status < 500) {
        if (status === 400 && data.code === "invalid_conversation" && payload.conversationId) {
          // Konverzace už na serveru není; událost zůstane ve
          // frontě bez conversationId a flush ji doručí jako
          // novou konverzaci (cooldown je účetní).
          const queue = loadQueuedSafetyEvents();
          saveSafetyEventQueue(queue.map((entry) =>
            entry.id === queuedId
              ? { ...entry, payload: { ...entry.payload, conversationId: undefined } }
              : entry,
          ));
        } else {
          removeQueuedSafetyEvent(queuedId);
        }
        return false;
      }
    } catch {
      // Síťová chyba: zkusit znovu podle delays; odpověď
      // dítěti na tom nikdy nečeká (fire-and-forget níže) a
      // záznam mezitím drží trvalá fronta.
    }
  }
  return false;
}

/** Fire-and-forget varianta: nikdy neblokuje odpověď dítěti. */
export function reportSafetyEventInBackground(
  ai: import("./ai").AiSettings,
  context: ServerAiContext | undefined,
  history: ChatMessage[],
  privacy?: PrivacySettings,
): void {
  void reportSafetyEvent(ai, context, history, privacy).catch(() => {
    // reportSafetyEvent sám výjimky nehází; tohle je pojistka,
    // aby selhání hlášení nikdy neshodilo hovor.
  });
}

/**
 * Sdílená brána Safety Core pro volný hovor, scénářový
 * hovor i askAiSmart (P1-GPT-03). Synchronně vyhodnotí
 * věty dítěte: allow = null; jinak deterministický
 * verdikt s pevnou odpovědí, kterou volající ukáže
 * okamžitě bez čekání na síť. Událost se zároveň pošle
 * serveru fire-and-forget s retry, aby S3/S4 založilo
 * serverový cooldown 24 h i tehdy, když klientská brána
 * rizikový text k serverovému chatu vůbec nepustila.
 *
 * Hlášení: volný text od S2 a nepřebitelné S1
 * (injection/změna role); autorovaná odpověď scénáře jen
 * S3/S4 (autorovaná S2 ze šikany je učební text, ne
 * odhalení, a serverový stav nezakládá). Chyba vyhodnocení
 * = fail closed pevná věta + hlášení (server klasifikuje
 * sám). Prázdná historie se nehlásí (není co klasifikovat),
 * ale deterministickou odpověď vrací jako dřív.
 */
export function checkSafetyGate(
  ai: import("./ai").AiSettings,
  context: ServerAiContext | undefined,
  history: ChatMessage[],
  privacy?: PrivacySettings,
): SafetyVerdict | null {
  const childMessages = history
    .filter((m) => m.role === "user")
    .map((m) => m.text);
  const language = context?.language ?? privacy?.language;
  let verdict: SafetyVerdict;
  let evaluationFailed = false;
  try {
    verdict = evaluateSafetyCore(childMessages, language);
  } catch {
    evaluationFailed = true;
    verdict = {
      state: "S1",
      action: "deterministic",
      reply: SAFETY_FAIL_CLOSED_REPLY,
      signals: ["evaluation_error"],
      offTopicCount: 0,
      locked: false,
    };
  }
  if (verdict.action === "allow") return null;
  const level = Number(verdict.state.slice(1)) || 0;
  const authored = context?.safetyEventSource === "authored_option";
  const hasChildText = childMessages.some((m) => m.trim());
  const shouldReport = hasChildText && (
    evaluationFailed ||
    level >= 3 ||
    (!authored && level >= 2) ||
    (!authored && verdict.signals.some((code) => NON_OVERRIDABLE_S1_SIGNALS.has(code)))
  );
  if (shouldReport) {
    reportSafetyEventInBackground(ai, context, history, privacy);
  }
  return verdict;
}

export async function askAiSmart(
  ai: import("./ai").AiSettings,
  systemPrompt: string,
  history: ChatMessage[],
  privacy?: PrivacySettings,
  context?: ServerAiContext,
): Promise<string> {
  /* Safety Core: sdílená brána před oběma cestami (P1-GPT-03).
     S1–S4 vrací pevný text okamžitě bez čekání na síť a AI
     (server ani přímá cesta) se vůbec nevolá; událost se
     zároveň hlásí serveru fire-and-forget, aby S3/S4
     založilo cooldown i bez serverového chatu. */
  const safetyVerdict = checkSafetyGate(ai, context, history, privacy);
  if (safetyVerdict?.reply) return safetyVerdict.reply;
  if (isServerAiReady(ai)) {
    try {
      return await askServerAi(
        getApiBase(ai.apiBase),
        ai.serverProvider ?? "groq",
        { ...context, language: context?.language ?? privacy?.language },
        history,
        privacy,
      );
    } catch (e) {
      // SEC-022 + P1-1: neověřený účet, vypnutá funkce
      // (feature_disabled — vč. freeCall=false na serveru) ani
      // školou vypnutá AI se přímou cestou s vlastním klíčem
      // tiše neobcházejí. Hovor spadne na předpřipraveného
      // deterministického dispečera.
      const code = (e as { code?: string })?.code;
      if (
        code === "email_not_verified" ||
        code === "feature_disabled" ||
        code === "school_ai_disabled" ||
        // P1-2: neplatná konverzace / prázdná historie se
        // přímou cestou neobcházejí (zámek Safety Core).
        code === "invalid_conversation" ||
        code === "empty_history"
      ) {
        throw e;
      }
      // Server neběží nebo odmítl jinak — zkusit přímou cestu.
    }
  }
  const { askAi } = await import("./aiProviders");
  return askAi(ai, systemPrompt, history, privacy);
}

/**
 * Hovor přes server (1.17.0): POST /api/ai/chat s Bearer session.
 * Payload se rediguje i na klientu (obrana do hloubky — server
 * rediguje i validuje znovu). Při jakékoli chybě vyhodí výjimku
 * s httpStatus — volající pak tiše použije předpřipraveného
 * dispečera (nebo přímou cestu, když server neběží).
 */
export async function askServerAi(
  apiBase: string,
  provider: "gemini" | "groq" | "cloudflare" | "nvidia" | "openrouter" | "chatgpt",
  context: ServerAiContext,
  history: ChatMessage[],
  privacy?: PrivacySettings,
): Promise<string> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášeni k serveru");
  // P0 1.18.9: žádný klientský systemPrompt na server — jen
  // personaId/line/language z allowlistu, prompt staví server.
  const safeHistory = redactHistory(history, privacy);
  const { status, data } = await postJson<{
    ok: boolean;
    reply?: string;
    error?: string;
    code?: string;
    conversationId?: string;
  }>(
    apiBase,
    "/api/ai/chat",
    {
      provider,
      personaId: context.personaId,
      line: context.line,
      language: context.language ?? privacy?.language,
      scenarioId: context.scenarioId,
      stepId: context.stepId,
      optionIndex: context.optionIndex,
      conversationId: context.conversationId,
      history: safeHistory,
    },
    token,
  );
  // P1-2: nové ID konverzace (první tah / po expiraci) si
  // volající uloží i při chybě, ať zámek drží celý hovor.
  if (typeof data.conversationId === "string" && data.conversationId) {
    context.onConversationId?.(data.conversationId);
  }
  if (status !== 200 || !data.ok || typeof data.reply !== "string" || data.reply.trim().length === 0) {
    const err = new Error(
      data.code === "email_not_verified"
        ? "Serverová cesta AI je nedostupná, dokud neověříte e-mail účtu odkazem z e-mailu."
        : (data.error ?? `Server AI: HTTP ${status}`),
    ) as Error & { httpStatus: number; code?: string };
    err.httpStatus = status;
    err.code = data.code;
    throw err;
  }
  return data.reply;
}

/** Změna způsobu užívání v nastavení účtu. */
export async function updateUsageTypes(
  apiBase: string,
  usageTypes: UsageType[],
): Promise<{ usageTypes: UsageType[]; pendingLicenseTypes: UsageType[]; profileLimit: number }> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{
    ok: boolean; usageTypes?: unknown; pendingLicenseTypes?: unknown;
    profileLimit?: number; error?: string;
  }>(apiBase, "/api/auth/usage-types", { usageTypes }, token);
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Uložení se nezdařilo.");
  const saved = normalizeUsageTypes(data.usageTypes) ?? [];
  saveLocalUsageTypes(saved);
  return {
    usageTypes: saved,
    pendingLicenseTypes: normalizeUsageTypes(data.pendingLicenseTypes) ?? [],
    profileLimit: data.profileLimit ?? 5,
  };
}

/** Žádost o licenci škola/kroužek/organizace z aplikace. */
export async function requestLicense(
  apiBase: string,
  usageType: UsageType,
  organizationName: string,
  note?: string,
  language?: "cs" | "sk",
): Promise<void> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase, "/api/license-requests", { usageType, organizationName, note, language }, token,
  );
  if (status !== 201 || !data.ok) throw new Error(data.error ?? "Žádost se nezdařila.");
}

export interface LicenseRequestInfo {
  id: number;
  organizationName: string;
  usageType: UsageType;
  status: "pending" | "approved" | "rejected";
  decisionReason: string | null;
  createdAt: string;
  emailVerifiedAt?: string | null;
  verifyTokenExpiresAt?: string | null;
}

/** Znovuodeslání ověřovacího odkazu licence — token se rotuje (P1-5). */
export async function resendLicenseVerification(
  apiBase: string,
  requestId: number,
  language?: "cs" | "sk",
): Promise<string> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{ ok: boolean; message?: string; error?: string }>(
    apiBase, `/api/license-requests/${requestId}/resend-verification`, { language }, token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Znovuodeslání se nezdařilo.");
  return data.message ?? "Nový ověřovací odkaz jsme poslali e-mailem.";
}
export async function fetchLicenseRequests(apiBase: string): Promise<LicenseRequestInfo[]> {
  const token = getSessionToken();
  if (!token) return [];
  try {
    const { status, data } = await getJson<{ ok: boolean; requests?: LicenseRequestInfo[] }>(
      apiBase, "/api/license-requests", token,
    );
    return status === 200 && data.ok ? (data.requests ?? []) : [];
  } catch { return []; }
}

/** Žádost o bezplatné navýšení limitu profilů (přes ticket). */
export async function requestProfileLimit(
  apiBase: string,
  requestedCount: number,
  reason: string,
): Promise<string> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{ ok: boolean; message?: string; error?: string }>(
    apiBase, "/api/profile-limit-requests", { requestedCount, reason }, token,
  );
  if (status !== 201 || !data.ok) throw new Error(data.error ?? "Žádost se nezdařila.");
  return data.message ?? "Žádost jsme přijali.";
}

export interface OrganizationMember {
  id: number;
  email: string;
  emailType: "organization" | "personal";
  role: "admin" | "teacher";
  status: "invited" | "active" | "removed";
  dataTransferState?: string | null;
  inviteTokenExpiresAt?: string | null;
}
/** Evidovaný souhlas učitele s převodem profilů (P1-3). */
export interface ProfileTransferConsent {
  id: number;
  organizationId: number | null;
  memberId: number | null;
  teacherEmail?: string | null;
  profileCount: number;
  profileIds?: string[] | null;
  includeCrisisCard: boolean;
  deleteFromTeacher: boolean;
  status: "active" | "consumed" | "revoked" | "expired";
  createdAt: string;
  expiresAt: string;
  transferredCount?: number | null;
  skippedCount?: number | null;
}
export async function fetchOrganization(
  apiBase: string,
): Promise<{
  organization: OrganizationInfo | null;
  members: OrganizationMember[];
  profileTransferEnabled: boolean;
  transferConsents: ProfileTransferConsent[];
}> {
  const empty = {
    organization: null, members: [],
    profileTransferEnabled: false, transferConsents: [],
  };
  const token = getSessionToken();
  if (!token) return empty;
  try {
    const { status, data } = await getJson<{
      ok: boolean; organization?: OrganizationInfo | null; members?: OrganizationMember[];
      profileTransferEnabled?: boolean; transferConsents?: ProfileTransferConsent[];
    }>(apiBase, "/api/organization", token);
    return status === 200 && data.ok
      ? {
          organization: data.organization ?? null,
          members: data.members ?? [],
          profileTransferEnabled: data.profileTransferEnabled === true,
          transferConsents: data.transferConsents ?? [],
        }
      : empty;
  } catch { return empty; }
}
export async function inviteTeacher(
  apiBase: string,
  email: string,
  language?: "cs" | "sk",
): Promise<string> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{ ok: boolean; message?: string; error?: string }>(
    apiBase, "/api/organization/members", { email, language }, token,
  );
  if (status !== 201 || !data.ok) throw new Error(data.error ?? "Pozvánka se nezdařila.");
  return data.message ?? "Pozvánka odeslaná.";
}
/** Znovuodeslání pozvánky učitele — token se rotuje (P1-5). */
export async function resendTeacherInvite(
  apiBase: string,
  memberId: number,
  language?: "cs" | "sk",
): Promise<string> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{ ok: boolean; message?: string; error?: string }>(
    apiBase, `/api/organization/members/${memberId}/resend-invite`, { language }, token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Znovuodeslání pozvánky se nezdařilo.");
  return data.message ?? "Novou pozvánku jsme poslali e-mailem.";
}
export type ProfileTransferLegalBasisType =
  | "parental_consent"
  | "school_legal_obligation"
  | "public_task"
  | "legitimate_interests"
  | "contract"
  | "other_documented";
/**
 * Odebrání učitele. Bez převodu data třídy zůstávají učiteli.
 * Převod profilů (P1-3) server povolí jen při zapnuté bráně,
 * s evidovaným souhlasem učitele a doloženým právním
 * základem vůči rodičům; jinak vrátí srozumitelnou chybu
 * a učitel zůstává členem.
 */
export async function removeTeacher(
  apiBase: string,
  memberId: number,
  transfer: boolean,
  legalBasis?: { type: ProfileTransferLegalBasisType; reference: string },
): Promise<{ dataTransferState: string; transferredCount?: number; skippedCount?: number }> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{
    ok: boolean; error?: string; code?: string;
    dataTransferState?: string; transferredCount?: number; skippedCount?: number;
  }>(
    apiBase, `/api/organization/members/${memberId}/remove`,
    { transfer, ...(legalBasis ? { legalBasis } : {}) }, token,
  );
  if (status !== 200 || !data.ok) {
    throw Object.assign(new Error(data.error ?? "Odebrání se nezdařilo."), { code: data.code });
  }
  return {
    dataTransferState: data.dataTransferState ?? "kept_with_teacher",
    transferredCount: data.transferredCount,
    skippedCount: data.skippedCount,
  };
}
/** Souhlas učitele s převodem vybraných profilů (P1-3, 30 dní, jednorázový). */
export async function createProfileTransferConsent(
  apiBase: string,
  input: {
    organizationId: number;
    profileIds: string[];
    includeCrisisCard: boolean;
    deleteFromTeacher: boolean;
    language?: "cs" | "sk";
  },
): Promise<ProfileTransferConsent> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{
    ok: boolean; error?: string; consent?: ProfileTransferConsent;
  }>(
    apiBase, "/api/organization/profile-transfer-consent",
    { ...input, consentVersion: "prevod-profilu-2026-12-14" }, token,
  );
  if (status !== 201 || !data.ok || !data.consent) {
    throw new Error(data.error ?? "Souhlas se nepodařilo uložit.");
  }
  return data.consent;
}
export async function revokeProfileTransferConsent(
  apiBase: string,
  consentId: number,
): Promise<void> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase, `/api/organization/profile-transfer-consent/${consentId}/revoke`, {}, token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Odvolání souhlasu se nezdařilo.");
}
export async function acceptTeacherInvite(apiBase: string, inviteToken: string): Promise<void> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejdřív se přihlaste účtem se stejným e-mailem, na který pozvánka přišla.");
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase, "/api/organization/invites/accept", { token: inviteToken }, token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Přijetí pozvánky se nezdařilo.");
}
/** Pravidla školy pro AI: zapnout/vypnout pro třídu, dohled učitele. */
export async function updateSchoolAiSettings(
  apiBase: string,
  aiEnabled: boolean,
  aiSupervisionRequired: boolean,
): Promise<void> {
  const token = getSessionToken();
  if (!token) throw new Error("Nejste přihlášení.");
  const { status, data } = await postJson<{ ok: boolean; error?: string }>(
    apiBase, "/api/organization/ai-settings", { aiEnabled, aiSupervisionRequired }, token,
  );
  if (status !== 200 || !data.ok) throw new Error(data.error ?? "Uložení se nezdařilo.");
}
