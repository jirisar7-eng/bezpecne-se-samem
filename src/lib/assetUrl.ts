/**
 * Cesty k souborům aplikace (1.18.8, nasazení pod /app/).
 *
 * Aplikace běží na zachranar.tatovacesta.cz/app/, kořen domény
 * patří prezentačnímu webu. Soubory z public/ (ilustrace, avatary,
 * písničky, ikony) proto nesmí mít absolutní cestu od kořene —
 * skládají se přes BASE_URL z Vite konfigurace (base "/app/").
 * V testech (Node, bez Vite) je BASE_URL nedefinované a použije
 * se "/", takže testy vidí stejné cesty jako dřív.
 *
 * Pozor: /api/ a APK v kořenu domény sem NEPATŘÍ — ty zůstávají
 * absolutní od kořene (backend a stažení APK se nepřesouvají).
 */
const env = (import.meta as { env?: { BASE_URL?: string } }).env;

export const BASE_URL: string = env?.BASE_URL ?? "/";

/** URL souboru z public/, např. assetUrl("images/sam-hlava.webp") → "/app/images/sam-hlava.webp". */
export function assetUrl(path: string): string {
  return BASE_URL + path.replace(/^\//, "");
}
