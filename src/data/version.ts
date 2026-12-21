/**
 * Verze aplikace — samostatný malý modul (code-splitting).
 *
 * Dřív žila APP_VERSION v data/changelog.ts, takže import verze
 * (App, statistiky, licence, Control…) táhl do hlavního bundlu
 * celý changelog (~70 kB zdrojáku). Teď je verze tady a changelog
 * se načítá líně jen s obrazovkou Novinky. data/changelog.ts
 * konstanty dál re-exportuje pro starší importy a testy.
 * Jednotnost verze hlídá scripts/kontrola-verze.mjs.
 */
export const APP_VERSION = "1.20.10";

/** Verze, jak se ukazuje uživateli. */
export const APP_VERSION_LABEL = "1.20.10 beta";
