/**
 * PWA update manager (1.10.1, nález 10; logika vyčleněna 1.15.4;
 * kontrola version.json přidána 1.15.5) — kdy se smí ukázat výzva
 * k aktualizaci.
 *
 * Pravidla:
 * - Nová verze je k dispozici (`needRefresh` z vite-plugin-pwa,
 *   nebo novější verze v `dist/version.json`, který se generuje
 *   při buildu z package.json — viz vite plugin `version-json`
 *   ve vite.config.ts).
 * - Výzva se ukáže JEN na domovské obrazovce — nikdy během tréninku
 *   (číselník, hovor, hodnocení), nikdy na landingu ani na ostatních
 *   obrazovkách. Rozpracovaný scénář se aktualizací nesmí ukončit:
 *   když se nová verze zjistí během tréninku, výzva se jen odloží
 *   a ukáže se až po návratu na domov — stav tréninku se zachová,
 *   protože aktualizace se provede až když ji uživatel sám potvrdí,
 *   a to jen z domova.
 * - „Později" banner schová do příští návštěvy (sessionStorage).
 *
 * Čisté funkce bez DOM — jdou otestovat v Node.
 */

/** Jména obrazovek, na kterých se výzva k aktualizaci smí ukázat. */
export const UPDATE_BANNER_SCREENS = ["home"] as const;

export function shouldShowUpdateBanner(
  needRefresh: boolean,
  screenName: string,
  dismissed: boolean,
): boolean {
  if (!needRefresh) return false;
  if (dismissed) return false;
  return (UPDATE_BANNER_SCREENS as readonly string[]).includes(screenName);
}

/**
 * Nová verze je k dispozici z libovolného zdroje (1.15.5): service
 * worker (`needRefresh`) NEBO novější verze ve version.json.
 * Banner se pak řídí stejným pravidlem — jen na domově.
 */
export function resolveUpdateAvailable(
  swNeedRefresh: boolean,
  versionJsonUpdate: boolean,
): boolean {
  return swNeedRefresh || versionJsonUpdate;
}

/** Obsah dist/version.json — verze a označení buildu. */
export interface VersionInfo {
  version: string;
  build: string;
}

/**
 * Ověří tvar version.json (1.15.5). Cokoli jiného než objekt
 * se dvěma neprázdnými řetězci je neplatné — nikdy se podle toho
 * neaktualizuje.
 */
export function parseVersionJson(data: unknown): VersionInfo | null {
  if (typeof data !== "object" || data === null) return null;
  const version = (data as { version?: unknown }).version;
  const build = (data as { build?: unknown }).build;
  if (typeof version !== "string" || version.trim() === "") return null;
  if (typeof build !== "string" || build.trim() === "") return null;
  return { version: version.trim(), build: build.trim() };
}

/**
 * Porovná verze „1.15.5" / „1.15.5 beta" po číselných částech.
 * true = vzdálená verze je novější než ta běžící. Přípony jako
 * „ beta" se ignorují, kratší verze se doplní nulami.
 */
export function isNewerVersion(current: string, remote: string): boolean {
  const parts = (v: string) =>
    v
      .trim()
      .split(/[^0-9]+/)
      .filter((p) => p !== "")
      .map((p) => Number.parseInt(p, 10));
  const a = parts(current);
  const b = parts(remote);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (y > x) return true;
    if (y < x) return false;
  }
  return false;
}

/**
 * Kontrola nové verze při startu (1.15.5): stáhne /version.json
 * (vždy čerstvý, bez cache) a porovná s běžící verzí. Při jakémkoli
 * problému (síť, chybějící soubor, neplatný JSON, stejná verze)
 * vrátí false — aplikace běží dál bez výzvy, nikdy nespadne.
 * `fetchFn` je tu jako parametr, aby šla kontrola otestovat
 * bez sítě.
 */
export async function checkVersionJson(
  fetchFn: typeof fetch,
  currentVersion: string,
): Promise<boolean> {
  try {
    const res = await fetchFn("/version.json", { cache: "no-store" });
    if (!res.ok) return false;
    const info = parseVersionJson(await res.json());
    if (info === null) return false;
    return isNewerVersion(currentVersion, info.version);
  } catch {
    return false;
  }
}

/**
 * Jako checkVersionJson, ale vrací celou informaci o nové verzi
 * (QA-005) — pojistka přechodu se váže na konkrétní cílovou
 * verzi. null = žádná novější verze / chyba / neplatná odpověď;
 * běžící verze se nikdy nenahradí podle neověřené odpovědi.
 */
export async function checkVersionJsonInfo(
  fetchFn: typeof fetch,
  currentVersion: string,
): Promise<VersionInfo | null> {
  try {
    const url = typeof document !== "undefined" && document.baseURI
      ? new URL("version.json", document.baseURI).toString()
      : "/version.json";
    const res = await fetchFn(url, { cache: "no-store" });
    if (!res.ok) return null;
    const info = parseVersionJson(await res.json());
    if (info === null) return null;
    return isNewerVersion(currentVersion, info.version) ? info : null;
  } catch {
    return null;
  }
}

/**
 * Automatické aktualizace (1.18.22, rozhodnutí Jiřího 13. 12. 2026):
 * nová verze se stáhne na pozadí a přechod proběhne sám, ale jen
 * na bezpečné obrazovce — nikdy uprostřed hovoru, tréninku,
 * omalovánky ani rozepsaného formuláře. Tam se aktualizace odloží
 * a provede se po návratu na bezpečnou obrazovku nebo při dalším
 * startu. Data dítěte i nastavení jsou v localStorage, reload je
 * nemaže; cache písniček mz-audio-v1 se při aktualizaci nemaže.
 */
export const UPDATE_SAFE_SCREENS = [
  "landing",
  "home",
  "train",
  "more",
  "profiles",
  "badges",
  "whichNumber",
  "linkaBezpeci",
  "parents",
  "changelog",
  "help",
  "stats",
  "terms",
  "downloadApk",
  "installPwa",
  "spotDanger",
  "decisionStories",
  "socialStories",
  "custom",
] as const;

export function isSafeScreenForUpdate(screenName: string): boolean {
  return (UPDATE_SAFE_SCREENS as readonly string[]).includes(screenName);
}

export type AutoUpdateDecision = "apply" | "banner" | "wait" | "none";

/**
 * Rozhodnutí o aktualizaci: zapnuté automatické aktualizace +
 * bezpečná obrazovka = tichý přechod; zapnuté + nebezpečná
 * obrazovka = počkat; vypnuté = banner na domově jako dřív
 * (ruční potvrzení rodiče), jinde nic.
 */
export function decideAutoUpdate(input: {
  available: boolean;
  autoEnabled: boolean;
  screenName: string;
  dismissed: boolean;
  /**
   * QA-005 (1.19.2): vrstva nad obrazovkou (PIN brána účtu,
   * intro, průvodce, reset/ověření z odkazu). Obrazovka pod ní
   * může být „bezpečná" (domov), ale přechod by vrstvu shodil —
   * třeba PIN z ?ucet=1. Blokované = počkat, nikdy apply/banner.
   */
  blocked?: boolean;
  /**
   * QA-005: nová verze je opravdu stažená a připravená
   * k aktivaci (PWA: čekající service worker s kompletním
   * precache). Samotná zpráva z version.json připravenost
   * neznamená — reload by mohl servírovat starou cache
   * a míchat verze. Nepřipravené = počkat na stažení.
   */
  readyToApply?: boolean;
}): AutoUpdateDecision {
  if (!input.available) return "none";
  if (input.blocked) return input.autoEnabled ? "wait" : "none";
  if (input.autoEnabled) {
    if (input.readyToApply === false) return "wait";
    return isSafeScreenForUpdate(input.screenName) ? "apply" : "wait";
  }
  return shouldShowUpdateBanner(true, input.screenName, input.dismissed)
    ? "banner"
    : "none";
}

/**
 * Pojistka proti smyčce a souběhu záložek (QA-005, 1.19.2):
 * automatický přechod na konkrétní cílovou verzi nejvýš jednou
 * za cooldown; záznam je sdílený (localStorage), takže druhá
 * záložka tutéž verzi znovu neaplikuje a stará záložka se
 * nepřepne uprostřed práce — přejde až po cooldownu na
 * bezpečné obrazovce, nebo ručně z banneru. Jiná (novější)
 * cílová verze pojistkou projde hned.
 */
export const UPDATE_APPLY_COOLDOWN_MS = 10 * 60 * 1000;
export const UPDATE_APPLIED_KEY = "mz-update-applied";

export function shouldApplyUpdateNow(
  last: { version: string; at: number } | null,
  targetVersion: string,
  now: number,
): boolean {
  if (!last) return true;
  if (last.version !== targetVersion) return true;
  return now - last.at >= UPDATE_APPLY_COOLDOWN_MS;
}

export function parseUpdateApplied(raw: string | null): { version: string; at: number } | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { version?: unknown; at?: unknown };
    if (typeof data.version !== "string" || typeof data.at !== "number") return null;
    return { version: data.version, at: data.at };
  } catch {
    return null;
  }
}

/** Jak často se průběžně kontroluje nová verze (15 minut). */
export const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;
