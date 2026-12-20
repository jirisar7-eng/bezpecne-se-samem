import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

/**
 * dist/version.json (1.15.5) — generuje se při buildu z package.json.
 * POZOR (PWA-005): kořenové version.json v repu je jiný soubor
 * (verze + changelog vydání pro aktualizace APK/webu, kontroluje
 * scripts/kontrola-verze.mjs); tenhle generovaný slouží jen
 * kontrole nové verze běžící aplikace. Sloučení by rozbilo
 * externí čtenáře kořenového souboru, proto zůstávají dva
 * a rozdíl je zdokumentovaný tady i v README.
 * (verze + čas buildu) do dist/. Není v Gitu jako zdroják (dist/
 * je ignorovaný) a service worker ho neprecachuje — aplikace ho
 * při startu čte vždy čerstvý a pozná, že je k dispozici nová
 * verze. Slouží i plain webu bez service workeru.
 * Verze se bere z npm_package_version, kterou npm nastaví při
 * `npm run build`; emitFile nepotřebuje node:fs. Lokální deklarace
 * `process` místo @types/node — config nic jiného z Node nepotřebuje.
 */
declare const process: { env: Record<string, string | undefined> };
function versionJson() {
  return {
    name: "version-json",
    generateBundle(this: { emitFile: (file: { type: "asset"; fileName: string; source: string }) => void }) {
      const version = process.env.npm_package_version ?? "0.0.0";
      this.emitFile({
        type: "asset",
        fileName: "version.json",
        source: JSON.stringify({ version, build: new Date().toISOString() }, null, 2) + "\n",
      });
    },
  };
}

export default defineConfig({
  // Nasazení 1.18.8: kořen domény patří prezentačnímu webu,
  // aplikace běží pod /app/ (manifest, SW scope i cesty souborů).
  base: "/app/",
  plugins: [
    react(),
    versionJson(),
    VitePWA({
      registerType: "prompt",
      injectRegister: "auto",
      includeAssets: ["icons/*.png"],
      manifest: {
        name: "Bezpečně se Samem (web)",
        short_name: "Se Samem Web",
        description:
          "Trénink volání tísňových linek pro děti — jen simulace, nikam se doopravdy nevolá.",
        lang: "cs",
        // IDENTITA PWA (1.18.22): id, start_url i scope jsou navždy
        // "/app/". Chrome podle id pozná tutéž aplikaci a nová verze
        // nahradí původní ikonu; změna id/scope by vytvořila další
        // ikonu na ploše. Stejnou identitu má i manifest webu
        // (prezentace/site.webmanifest), aby instalace z webu
        // nevytvářela druhou aplikaci "Se Samem".
        id: "/app/",
        categories: ["education", "kids"],
        start_url: "/app/",
        scope: "/app/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#F4F8FC",
        theme_color: "#3F454A", // tmavší šedý stavový řádek (16. 12. 2026)
        prefer_related_applications: false,
        related_applications: [
          { platform: "webapp", url: "/app/manifest.webmanifest", id: "/app/" },
        ],
        shortcuts: [
          { name: "Trénink", short_name: "Trénink", url: "/app/", icons: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Účet rodiče", short_name: "Účet rodiče", url: "/app/?ucet=1", icons: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }] },
        ],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "icons/icon-512-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Celý app shell (JS, CSS, HTML, ikony, manifest) se precachuje,
        // takže aplikace funguje offline po první návštěvě.
        // webp: ilustrace „Najdi nebezpečí" (spot) musí být offline (PWA-003).
        // mp4: loop animace loading Sama (1.20.1, celkem ~0,85 MB) offline.
        // woff2: self-hostované Nunito + Nunito Sans (~107 kB) offline.
        // png: 39 omalovánek (public/omalovanky, celkem 668 kB, 1.18.22)
        // je v precache schválně — vybarvování má fungovat i offline;
        // písničky (mp3) v precache nejsou, viz runtimeCaching níže.
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,mp4,webmanifest,woff2}"],
        cleanupOutdatedCaches: true,
        // Písničky (1.18.8) nejsou v precache instalace — ukládají se
        // runtime cache-first po prvním přehrání, nebo najednou
        // tlačítkem „Stáhnout písničky do aplikace" (stejná cache
        // mz-audio-v1, viz lib/music). RangeRequests kvůli posunu
        // v skladbě a přehrávání z cache v Chrome.
        // Písmo Nunito je self-hostované (woff2 v precache výše),
        // runtime cache Google Fonts už není potřeba.
        runtimeCaching: [
          {
            urlPattern: /\/audio\/[^/]+\.mp3$/,
            handler: "CacheFirst",
            options: {
              cacheName: "mz-audio-v1",
              expiration: { maxEntries: 16 },
              rangeRequests: true,
            },
          },
        ],
        // SPA: navigace bez sítě spadne na index.html z cache.
        navigateFallback: "/app/index.html",
      },
    }),
  ],
});
