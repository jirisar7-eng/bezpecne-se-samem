/**
 * Centrální smazání všech lokálních dat (ROD-294/295/299/309,
 * 1.18.21) — jediná cesta pro „Smazat všechna data" v nastavení
 * i pro zapomenutý PIN. Dřív se mazaly jen nastavení, pokrok,
 * profily a odznaky a PIN, intro, cookie souhlas, statistiky
 * i session účtu zůstávaly, ačkoli text sliboval stav jako po
 * první instalaci.
 *
 * Maže v tomto zařízení:
 * - všechny klíče mz_* a mz-* v localStorage i sessionStorage
 *   (nastavení vč. AI klíčů, profily, pokrok, odznaky, vlastní
 *   situace, krizová karta, PIN vč. počítadla pokusů, intro,
 *   průvodce, volba vstupu, lokální statistiky i fronta,
 *   koncepty podnětu/kontaktu, session účtu, známý e-mail účtu,
 *   čekající reset/ověřovací tokeny, odemčení PIN relace),
 * - cookie souhlasu mz_cookie_consent (i další mz_* cookie),
 * - mezipaměť AI hlasu (IndexedDB „maly-zachranar-voice",
 *   viz lib/voice.ts) — best-effort, smazání na ní nečeká déle
 *   než 1,5 s a její chyba smazání nezastaví.
 *
 * Výjimka: záznam instalace v Synthesis Control (automatický
 * bezplatný klíč, 1.19.0) se před smazáním klíčů mz_control_*
 * zkusí smazat i na serveru (best-effort, nejvýš 3 s) — jinak by
 * po smazání všech dat zůstal na serveru osiřelý záznam, ke
 * kterému už zařízení nemá klíč. Serverový účet ani jiná data
 * na serveru tohle NEMAŽE — ty se mažou zvlášť v nastavení
 * Účet rodiče (Synthesis ID). Po smazání volající stránku
 * znovu načte, takže aplikace naběhne jako po první instalaci
 * (intro, nový PIN, přihlášení znovu).
 */

import { clearPendingResetToken, clearPendingVerifyToken } from "./serverAi";
import { deleteControlInstallation, loadControlLicenseKey } from "./control";

/** Jméno IndexedDB mezipaměti AI hlasu (musí sedět s lib/voice.ts). */
export const TTS_CACHE_DB_NAME = "maly-zachranar-voice";

function isAppKey(key: string): boolean {
  return key.startsWith("mz_") || key.startsWith("mz-");
}

function storageKeys(storage: Storage): string[] {
  const keys: string[] = [];
  try {
    if (typeof storage.length === "number" && typeof storage.key === "function") {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key) keys.push(key);
      }
      return keys;
    }
  } catch {
    /* spadneme na Object.keys níže */
  }
  try {
    return Object.keys(storage);
  } catch {
    return keys;
  }
}

function clearStorage(storage: Storage | undefined): void {
  if (!storage) return;
  for (const key of storageKeys(storage)) {
    if (!isAppKey(key)) continue;
    try {
      storage.removeItem(key);
    } catch {
      /* jednotlivý klíč nesmí zastavit smazání ostatních */
    }
  }
}

function clearConsentCookies(): void {
  try {
    if (typeof document === "undefined") return;
    const names = new Set<string>(["mz_cookie_consent"]);
    for (const part of (document.cookie ?? "").split(";")) {
      const name = part.split("=")[0]?.trim();
      if (name && isAppKey(name)) names.add(name);
    }
    const secure =
      typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
    for (const name of names) {
      // Cookie souhlasu se ukládá s Path=/ (lib/consent.ts);
      // /app/ je pojistka pro starší uložení pod cestou aplikace.
      for (const path of ["/", "/app/"]) {
        document.cookie = `${name}=; Max-Age=0; Path=${path}; SameSite=Lax${secure}`;
      }
    }
  } catch {
    /* cookie nejde smazat — záloha v localStorage už je pryč */
  }
}

function deleteTtsCache(): Promise<void> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve();
      const req = indexedDB.deleteDatabase(TTS_CACHE_DB_NAME);
      const timer = setTimeout(resolve, 1500);
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      req.onsuccess = done;
      req.onerror = done;
      // Otevřené spojení mezipaměti (lib/voice.ts) může mazání
      // blokovat — po reloadu stránky se databáze smaže; tady
      // na ni nečekáme, smazání dat tím není podmíněné.
      req.onblocked = done;
    } catch {
      resolve();
    }
  });
}

/**
 * Smaže všechna lokální data aplikace v tomto zařízení (viz výše).
 * Nikdy nehází — každá část je best-effort, aby selhání jedné
 * (např. IndexedDB) nezastavilo smazání PINu a session.
 */
export async function clearAllData(): Promise<void> {
  // Synthesis Control (1.19.0): záznam instalace zkusit smazat
  // i na serveru, dokud je klíč ještě v zařízení. Best-effort
  // s krátkým limitem — offline smazání dat nezastaví. Lokální
  // klíče mz_control_* pak smaže clearStorage níže jako ostatní
  // mz_* klíče (včetně opt-out příznaku: stav jako po instalaci).
  try {
    if (loadControlLicenseKey()) {
      await deleteControlInstallation(undefined, { timeoutMs: 3000 });
    }
  } catch {
    /* serverový výmaz je best-effort, lokální smazání běží dál */
  }
  // Čekající tokeny drží i paměť stránky (serverAi), nejen
  // sessionStorage — vyčistit obojí.
  try {
    clearPendingResetToken();
    clearPendingVerifyToken();
  } catch {
    /* paměť tokenů se po reloadu stejně ztratí */
  }
  try {
    clearStorage(globalThis.localStorage);
  } catch {
    /* úložiště nedostupné */
  }
  try {
    clearStorage(globalThis.sessionStorage);
  } catch {
    /* úložiště nedostupné */
  }
  clearConsentCookies();
  await deleteTtsCache();
}
