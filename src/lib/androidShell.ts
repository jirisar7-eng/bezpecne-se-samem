/**
 * Android obal (APK 1.20.7, versionCode 12011) — detekce a nativní
 * most pro věci, které WebView sám neumí: uložení exportu do
 * Stažených, tisk přes Android PrintManager, otevření odkazu
 * v prohlížeči a stažení aktualizace APK z vlastního serveru
 * s ověřením SHA-256 a instalací přes systémový instalátor.
 *
 * Detekce je záměrně dvojitá: JS bridge `BezpecneSeSamemAndroid`
 * vložený nativním obalem (jen pro stránky aplikace) A značka
 * v user-agentu obalu. Samotná značka v UA nestačí (může ji mít
 * kdokoli), samotný objekt na window taky ne. Platforma se používá
 * jen pro hlášení Controlu/licencí a pro poctivé texty v UI —
 * žádné bezpečnostní rozhodnutí na ní nestojí; přepínače
 * freeCall/safetyExit řídí dál server a kód, ne platforma.
 *
 * Hlasový vstup v APK záměrně není: obal nemá RECORD_AUDIO,
 * WebView SpeechRecognition spolehlivě neumí a nativní rozpoznávání
 * by posílalo hlas dítěte externí službě. V nastavení se to říká
 * poctivě a odpovídá se klikáním/psaním.
 *
 * Oprávnění (1.20.0, princip minimálních oprávnění): poloha jen
 * jednorázově na vyžádání rodiče/uživatele v nastavení Oprávnění
 * (výchozí vypnutá, nikdy průběžné sledování), notifikace jen
 * připomínky/aktualizace po souhlasu, úložiště aplikační +
 * MediaStore/SAF bez širokého oprávnění, mikrofon/kamera v APK
 * bez oprávnění (žádná funkce je nepoužívá). Viz lib/permissions.
 */

export interface AndroidBridge {
  getPlatform?: () => string;
  getVersionCode?: () => number;
  getVersionName?: () => string;
  saveFile?: (base64: string, filename: string, mimeType: string) => boolean;
  printPage?: () => boolean;
  openExternalUrl?: (url: string) => boolean;
  downloadAndInstallUpdate?: (
    url: string,
    sha256: string,
    versionCode: number,
    language: string,
  ) => boolean;
  cancelUpdate?: () => void;
  installPreparedUpdate?: () => boolean;
  getPermissionState?: (kind: string) => string;
  requestPermission?: (kind: string) => boolean;
  getLocationOnce?: () => boolean;
  showNotification?: (title: string, text: string) => boolean;
  exportToDocument?: (base64: string, filename: string, mimeType: string) => boolean;
}

export const ANDROID_UA_MARKER = "BezpecneSeSamemAndroid/";

interface ShellEnv {
  bridge?: AndroidBridge | null;
  userAgent?: string;
}

function defaultEnv(): ShellEnv {
  const w = globalThis as unknown as {
    window?: { BezpecneSeSamemAndroid?: AndroidBridge };
    BezpecneSeSamemAndroid?: AndroidBridge;
    navigator?: { userAgent?: string };
  };
  return {
    bridge: w.window?.BezpecneSeSamemAndroid ?? w.BezpecneSeSamemAndroid ?? null,
    userAgent: w.navigator?.userAgent ?? "",
  };
}

export function androidBridge(env: ShellEnv = defaultEnv()): AndroidBridge | null {
  return env.bridge ?? null;
}

/** true jen v APK obalu (bridge + UA značka), jinak web/PWA. */
export function isAndroidShell(env: ShellEnv = defaultEnv()): boolean {
  try {
    return (
      typeof env.bridge?.getPlatform === "function" &&
      env.bridge.getPlatform() === "android" &&
      (env.userAgent ?? "").includes(ANDROID_UA_MARKER)
    );
  } catch {
    return false;
  }
}

/** Platforma pro Control a licence: "android" v APK, jinak "web". */
export function clientPlatform(env: ShellEnv = defaultEnv()): "android" | "web" {
  return isAndroidShell(env) ? "android" : "web";
}

/** versionCode nainstalované APK z bridge; null mimo APK. */
export function androidVersionCode(env: ShellEnv = defaultEnv()): number | null {
  if (!isAndroidShell(env)) return null;
  try {
    const code = env.bridge?.getVersionCode?.();
    return typeof code === "number" && Number.isInteger(code) && code > 0 ? code : null;
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Uložení exportu (JSON/txt/PNG). V APK přes nativní bridge do
 * Stažených (MediaStore, bez oprávnění k úložišti); blob stahování
 * ve WebView nefunguje. Na webu klasický odkaz s blob URL.
 * Vrací true, když se uložení/stahování spustilo.
 */
export async function saveBlobDownload(
  blob: Blob,
  filename: string,
  env: ShellEnv = defaultEnv(),
): Promise<boolean> {
  if (isAndroidShell(env) && typeof env.bridge?.saveFile === "function") {
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      return env.bridge.saveFile(bytesToBase64(bytes), filename, blob.type || "application/octet-stream") === true;
    } catch {
      return false;
    }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

/** Tisk aktuální stránky: v APK Android PrintManager, jinak window.print. */
export function printCurrentPage(env: ShellEnv = defaultEnv()): boolean {
  if (isAndroidShell(env) && typeof env.bridge?.printPage === "function") {
    try {
      return env.bridge.printPage() === true;
    } catch {
      return false;
    }
  }
  try {
    window.print();
    return true;
  } catch {
    return false;
  }
}

/** Otevření https odkazu mimo aplikaci (stažení nové APK). */
export function openExternalHttps(url: string, env: ShellEnv = defaultEnv()): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  if (isAndroidShell(env) && typeof env.bridge?.openExternalUrl === "function") {
    try {
      return env.bridge.openExternalUrl(parsed.toString()) === true;
    } catch {
      return false;
    }
  }
  try {
    window.open(parsed.toString(), "_blank", "noopener,noreferrer");
    return true;
  } catch {
    return false;
  }
}

export interface ApkUpdate {
  version: string;
  versionCode: number;
  apkUrl: string;
  /** SHA-256 nasazeného souboru ze serverových metadat. */
  sha256: string;
  sizeBytes: number | null;
  /** Společný kontrakt Synthesis Updateru (1.20.7): vlna a poznámky. */
  waveId: string | null;
  releaseNotes: { cs: string[]; sk: string[] };
  minSupportedVersionCode: number | null;
}

/** Legacy adresa APK na backendu (starší klienty i /api/version). */
export const APK_DOWNLOAD_URL =
  "https://zachranar.tatovacesta.cz/download/bezpecne-se-samem.apk";
/** Společný kontrakt: metadata a verzovaná APK na souborovém serveru. */
export const UPDATER_METADATA_URL =
  "https://soubory.tatovacesta.cz/bezpecne-se-samem/metadata.json";
export const UPDATER_APK_PREFIX =
  "https://soubory.tatovacesta.cz/bezpecne-se-samem/bezpecne-se-samem-";
export const WAVE_ID_RE = /^SYN-VLNA-\d{4}-\d{2}-\d{2}$/;

function releaseNoteTexts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is string => typeof x === "string" && x.trim() !== "")
    .map((x) => x.trim())
    .slice(0, 5);
}

/**
 * Ověří odpověď /api/version pro aktualizaci APK. Nabídka vznikne
 * jen když server hlásí vyšší versionCode než nainstalovaná APK,
 * přesnou https adresu stažení z vlastního serveru a SHA-256
 * nasazeného souboru (apkSha256, případně apk.sha256 z metadat).
 * Bez hashe se poctivě nic nenabízí — nativní obal stažený soubor
 * před instalací proti hashi ověří a při nesouladu instalaci
 * vůbec nespustí.
 */
export function parseApkUpdate(data: unknown, currentVersionCode: number): ApkUpdate | null {
  if (typeof data !== "object" || data === null) return null;
  const d = data as {
    productId?: unknown;
    version?: unknown;
    versionName?: unknown;
    apkVersion?: unknown;
    versionCode?: unknown;
    apkUrl?: unknown;
    sha256?: unknown;
    apkSha256?: unknown;
    sizeBytes?: unknown;
    apkSizeBytes?: unknown;
    waveId?: unknown;
    releaseNotes?: { cs?: unknown; sk?: unknown } | null;
    minSupportedVersionCode?: unknown;
    apk?: { version?: unknown; sha256?: unknown; sizeBytes?: unknown } | null;
  };
  // Společný kontrakt nese productId; cizí produkt se nikdy nenabídne.
  if (d.productId !== undefined && d.productId !== "bezpecne-se-samem") return null;
  const version =
    typeof d.versionName === "string" && d.versionName.trim() !== ""
      ? d.versionName.trim()
      : typeof d.apkVersion === "string" && d.apkVersion.trim() !== ""
        ? d.apkVersion.trim()
        : typeof d.apk?.version === "string" && d.apk.version.trim() !== ""
          ? d.apk.version.trim()
          : typeof d.version === "string"
            ? d.version.trim()
            : "";
  if (version === "") return null;
  if (typeof d.versionCode !== "number" || !Number.isInteger(d.versionCode)) return null;
  if (d.versionCode <= currentVersionCode) return null;
  if (typeof d.apkUrl !== "string" || d.apkUrl.trim() === "") return null;
  let url: URL;
  try {
    url = new URL(d.apkUrl.trim());
  } catch {
    return null;
  }
  const urlText = url.toString();
  const allowedUrl =
    urlText === APK_DOWNLOAD_URL ||
    (urlText.startsWith(UPDATER_APK_PREFIX) &&
      urlText === `${UPDATER_APK_PREFIX}${version}.apk`);
  if (url.protocol !== "https:" || !allowedUrl) return null;
  const sha256 =
    typeof d.sha256 === "string"
      ? d.sha256.trim().toLowerCase()
      : typeof d.apkSha256 === "string"
        ? d.apkSha256.trim().toLowerCase()
        : typeof d.apk?.sha256 === "string"
          ? d.apk.sha256.trim().toLowerCase()
          : "";
  if (!/^[0-9a-f]{64}$/.test(sha256)) return null;
  const sizeRaw =
    typeof d.sizeBytes === "number"
      ? d.sizeBytes
      : typeof d.apkSizeBytes === "number"
        ? d.apkSizeBytes
        : d.apk?.sizeBytes;
  const sizeBytes =
    typeof sizeRaw === "number" && Number.isInteger(sizeRaw) && sizeRaw > 0 ? sizeRaw : null;
  const cs = releaseNoteTexts(d.releaseNotes?.cs);
  const sk = releaseNoteTexts(d.releaseNotes?.sk);
  return {
    version,
    versionCode: d.versionCode,
    apkUrl: urlText,
    sha256,
    sizeBytes,
    waveId:
      typeof d.waveId === "string" && WAVE_ID_RE.test(d.waveId.trim())
        ? d.waveId.trim()
        : null,
    releaseNotes: { cs: cs.length ? cs : sk, sk: sk.length ? sk : cs },
    minSupportedVersionCode:
      typeof d.minSupportedVersionCode === "number" &&
      Number.isInteger(d.minSupportedVersionCode) &&
      d.minSupportedVersionCode > 0
        ? d.minSupportedVersionCode
        : null,
  };
}

/**
 * Spustí stažení a instalaci aktualizace v Android obalu: nativní
 * kód stáhne APK z vlastního serveru, ověří SHA-256 proti
 * metadatům a teprve pak otevře systémový instalátor, kde
 * instalaci potvrzuje uživatel. Mimo APK (web/PWA) vrací false
 * a volající nabídne obyčejné stažení souboru.
 */
export function downloadAndInstallApkUpdate(
  update: ApkUpdate,
  language: string,
  env: ShellEnv = defaultEnv(),
): boolean {
  if (!isAndroidShell(env) || typeof env.bridge?.downloadAndInstallUpdate !== "function") {
    return false;
  }
  try {
    return (
      env.bridge.downloadAndInstallUpdate(
        update.apkUrl,
        update.sha256,
        update.versionCode,
        language === "sk" ? "sk" : "cs",
      ) === true
    );
  } catch {
    return false;
  }
}

/**
 * Kontrola nové APK proti serveru (/api/version — v obalu jde
 * požadavek na skutečný backend, lokální version.json z APK se
 * pro aktualizace nepoužívá). Chyba sítě = žádná nabídka.
 */
export async function checkApkUpdate(
  fetchFn: typeof fetch,
  apiBase: string,
  currentVersionCode: number,
): Promise<ApkUpdate | null> {
  // Společný kontrakt Synthesis Updateru má přednost; když metadata
  // na souborovém serveru ještě nejsou (404/offline), zkusí se legacy
  // /api/version backendu. Žádné údaje o dítěti v dotazu nejsou.
  try {
    const res = await fetchFn(UPDATER_METADATA_URL, { cache: "no-store" });
    if (res.ok) {
      const update = parseApkUpdate(await res.json(), currentVersionCode);
      if (update) return update;
    }
  } catch {
    /* fallback níže */
  }
  try {
    const res = await fetchFn(`${apiBase}/api/version`, { cache: "no-store" });
    if (!res.ok) return null;
    return parseApkUpdate(await res.json(), currentVersionCode);
  } catch {
    return null;
  }
}

/** Zruší probíhající stahování aktualizace v Android obalu. */
export function cancelApkUpdate(env: ShellEnv = defaultEnv()): void {
  try {
    env.bridge?.cancelUpdate?.();
  } catch {
    /* už doběhlo */
  }
}

/**
 * Otevře systémový instalátor nad staženou a SHA ověřenou APK.
 * Volá se jen z tlačítka rodiče ve stavu „připraveno" — stažení
 * samo instalaci nespouští.
 */
export function installPreparedApkUpdate(env: ShellEnv = defaultEnv()): boolean {
  if (!isAndroidShell(env) || typeof env.bridge?.installPreparedUpdate !== "function") {
    return false;
  }
  try {
    return env.bridge.installPreparedUpdate() === true;
  } catch {
    return false;
  }
}
