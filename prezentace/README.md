# Bezpečně se Samem — prezentační web

Statický vícestránkový prezentační web projektu ve stejném designu
jako aplikace (tokeny z `maly-zachranar-pwa/src/styles.css`, barvy
linek 112/150/155/158). Každé téma má vlastní stránku, sdílená
navigace a patička na všech stránkách.

Struktura na doméně zachranar.tatovacesta.cz:
`/` = tento prezentační web, `/app/` = aplikace (PWA),
`/api/` = backend. Odkazy do aplikace proto vedou na relativní
cestu `/app/`.

## Stránky

- `index.html` — úvod, tři cesty, rozcestník
- `co-to-je.html`, `jak-to-funguje.html` — o aplikaci a průběh tréninku
- `situace.html` + `situace-zdravi.html` (12), `situace-bezpecnost.html` (9),
  `situace-jine.html` (2) — celkem 23 scénářů, výuka, Linka bezpečí
- `ai-dispecer.html` — volný hlasový hovor, pojistky, soukromí AI
- `bezpecnost-a-soukromi.html`, `pro-rodice.html`
- `stahnout.html` + `instalace-apk.html` — web / PWA / APK 1.20.6 beta
  (tenký Android obal nad stejnou aplikací, soubor
  `/download/bezpecne-se-samem.apk` z download adresáře serveru mimo dist, metadata na `/download/metadata.json`); stará APK 1.18.7
  je kvůli vážným vadám stažená
- `o-projektu.html`, `podpora.html`, `kontakt.html`
- `podminky.html` — Podmínky užití (obsah se při přepracování neměnil)
- `404.html` + `sk/404.html` — vlastní stránka nenalezeno (1.18.21);
  na serveru je nutné `error_page 404 /404.html;` (pro `/sk/` ideálně
  `error_page 404 /sk/404.html;` v příslušném location), jinak nginx
  dál vrací holou výchozí 404
- `styles.css`, `script.js` (mobilní menu + kontaktní formulář),
  `images/` (screenshoty instalace APK)

Aktuální verze aplikace/APK: **1.20.6 beta** (versionCode 12009;
ověřovat proti `version.json` aplikace, ne proti tomuto README).
Stav k 16. 12. 2026: **produkce** backend/web 1.20.7, Synthesis Control 1.20.8, aplikace/APK 1.20.4/12008. **Lokálně připravené a nenasazené** (etapy 1–7 a dnešní funkce, ke schválení): backend 1.20.9, Control 1.20.10, web 1.20.10, aplikace/APK 1.20.6/12009. Verdikt pro veřejnou betu **BLOCKED**; `freeCall` a `safetyExit` zůstávají vypnuté.
Zdravotnický obsah čeká na odbornou revizi a není prezentován
jako schválený. Žádné klíče ani secrets web neobsahuje.

## Náhled lokálně

```bash
cd maly-zachranar-prezentace
python3 -m http.server 8000
# otevřít http://localhost:8000/ (odkazy /app/ lokálně nevedou do aplikace)
```
