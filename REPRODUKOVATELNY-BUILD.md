# Reprodukovatelný build — Bezpečně se Samem 1.19.4

Stav po auditu 1.18.20 (nálezy KOD-011, DOC-001/002/003). Tento dokument
popisuje, co jde postavit z čistého repozitáře, co v repu chybí a jak
se to získá. Nic z toho netvrdí, že CI běží — workflow v repu zatím
není (viz `CI-NAVOD.md`).

## Co je v repozitáři a co ne

Repozitář `jirisar7-eng/bezpecne-se-samem` obsahuje PWA strom (kořen),
včetně `backend/` a textové části `prezentace/`. Snapshot push přes
GitHub API neumí binární soubory, proto v repu **nejsou**:

- **173 binárních souborů** — přesný seznam je v
  `binarni-soubory-mimo-repo.txt` (30 mp3 = 15 v `public/audio`
  + 15 v `prezentace/audio`, 55 webp, 64 png včetně 39 omalovánek
  v `public/omalovanky`, 20 PDF tiskových listů = 10 CZ
  v `prezentace/tisk` + 10 SK v `prezentace/sk/tisk`, 3 jpg, 1 ico;
  prezentace 87 + public 86). Seznam je regenerovaný z disku
  13. 12. 2026; dřívější seznam uváděl 163 a chybělo v něm 10 SK PDF,
  starší přepočty (154, auditních 111) už neplatí. Kromě binárek
  v repu chybí i `.github/workflows/test.yml` (viz níže).
- plain strom (`maly-zachranar/`) a Android strom — vůbec; plain je
  paritní kopie PWA, Android je zmrazený na 1.18.7 (AND-004/005/006)
  a APK se nenabízí.
- `.github/workflows/test.yml` — GitHub App nemá oprávnění Workflows;
  přidává ho Jiří ručně přes GitHub web podle `CI-NAVOD.md`.

Důsledek: z repa samotného jde postavit funkční aplikace bez médií
(písničky, ilustrace „Najdi nebezpečí", obrázky webu a PDF budou
chybět), ne bajtově shodný produkční `dist/`. Úplný zdroj produkční
verze je nasazovací / Release balíček dané verze.

## Build z čistého repa (bez binárek)

Požadavky: Node.js **22.5+** (backend `node:sqlite`), npm.

```sh
git clone https://github.com/jirisar7-eng/bezpecne-se-samem.git
cd Mal-z-chran-
npm ci
node scripts/kontrola-verze.mjs   # verze na všech místech stejná?
npx tsc -b
MZ_CI_BEZ_BINAREK=1 npm test      # viz poznámka níže
npm run build                     # dist/ bez médií
npm ci --prefix backend
npm --prefix backend test
```

`MZ_CI_BEZ_BINAREK=1` přeskočí **jen** kontroly existence binárních
souborů: webp obrázků „Najdi nebezpečí" (`tests/spot1810.test.ts`,
`tests/p1audit189.test.ts`), mp3 písniček (`tests/songs188.test.ts`),
grafiky a Cesty pokroku (`tests/grafika1822.test.ts`,
`tests/journey1822.test.ts`), omalovánek
(`tests/omalovanky1822.test.ts`), SK PDF
(`tests/prezentaceWeb.test.ts`), PWA ikon
(`tests/pwaIdentity1822.test.ts`) a webp ilustrací scénářů/dlaždic
(`tests/version187.test.ts`; SVG ilustrace v repu jsou a kontrolují
se dál), vždy s jasnou poznámkou v logu; všechny ostatní testy běží
celé. Ověřeno simulací čistého repa bez 173 binárek 13. 12. 2026
(P1-05) — před opravou 6 testovacích souborů bez tohoto přeskočení
padalo, po opravě 103/104 OK (zbývající klikací test
`scenarios1824` je flaky i bez změn).
Test `aiProviders170` v CI čte backend z kopie `backend/` uvnitř
stromu a kontrolu interního DEPLOY dokumentu (jen lokálně, mimo
repo) přeskočí s poznámkou. Testy používající jsdom mají jsdom
v `devDependencies`, takže `npm ci` z čistého repa stačí. Lokálně s binárkami se proměnná
nenastavuje. Stejně je nastavené CI workflow.

PWA ikony (`public/icons/*.png`, 4 soubory) jdou vygenerovat lokálně:
`python3 scripts/gen-icons.py` (vyžaduje PIL).

## Doplnění binárek z Release balíčku

1. Stáhni Release / nasazovací balíček **téže verze** jako kód
   (např. `bezpecne-se-samem-1.18.20-dist.tar.gz` z GitHub Release).
2. Ověř kontrolní součet balíčku proti `SHA256SUMS` u Release
   (postup níže). Když součet nesedí, balíček nepoužívej.
3. Rozbal a zkopíruj média zpět podle mapování (cesty v balíčku jsou
   produkční `dist/`, v repu zdrojové):
   - `dist/app/audio/*.mp3` → `public/audio/` a `prezentace/audio/`
   - `dist/app/images/spot/*.webp` → `public/images/spot/`
   - `dist/app/qr-platba.png` → `public/qr-platba.png`
   - `dist/images/**` → `prezentace/images/`
   - `dist/tisk/*.pdf` → `prezentace/tisk/`
   - `dist/sk/tisk/*.pdf` → `prezentace/sk/tisk/`
   - `dist/audio/*.mp3` → `prezentace/audio/`
   - favicony/ikony/og-image z `dist/` → `prezentace/`
   - `public/icons/*.png` v balíčku jako zdroj nejsou — vygeneruj
     `scripts/gen-icons.py`, nebo vezmi z `dist/app/icons/`, pokud tam
     v dané verzi jsou.
4. Ověř úplnost proti seznamu:
   `while read -r f; do case "$f" in \#*|"") continue;; esac; [ -f "$f" ] || echo "chybí $f"; done < binarni-soubory-mimo-repo.txt`
5. Pak `npm test` (bez `MZ_CI_BEZ_BINAREK`) a `npm run build`.

Pozor: `dist/version.json` v balíčku obsahuje čas buildu, takže build
není bitově deterministický; shoda se ověřuje verzí, testy a součtem
balíčku, ne porovnáním `dist/` bajt po bajtu. Kořenový `version.json`
v repu (verze + changelog pro aktualizace) je jiný soubor než
`dist/version.json` generovaný při buildu.

## SHA256SUMS — postup pro každé vydání

U každého Release / nasazovacího balíčku se zveřejní soubor
`SHA256SUMS` se součty všech přiložených souborů:

```sh
# při balení (v adresáři s balíčky):
sha256sum bezpecne-se-samem-X.Y.Z-dist.tar.gz \
          bezpecne-se-samem-X.Y.Z-backend.tar.gz > SHA256SUMS
cat SHA256SUMS

# ověření po stažení:
sha256sum -c SHA256SUMS
```

`SHA256SUMS` se nahrává jako příloha téhož Release a součet hlavního
balíčku se navíc zapíše do poznámek k vydání a do zápisu verze
(Notion/changelog), aby šel ověřit i bez stažení. Pro verze
1.18.9–1.18.16, které nemají vlastní commity ani platné tagy
(DOC-001/002), je nasazovací balíček + jeho SHA-256 autoritou obsahu.

## Verze na všech místech

Verze musí být stejná v: `package.json`, kořenovém `version.json`,
`APP_VERSION` v `src/data/changelog.ts`, `backend/package.json`
a nadpisu `CHANGELOG.md` (a v sourozeneckých stromech plain/backend,
jsou-li vedle). Kontrola a nastavení:

```sh
node scripts/kontrola-verze.mjs              # kontrola, exit 1 při neshodě
node scripts/kontrola-verze.mjs --nastav 1.18.22
```

`--nastav` přepíše JSONy a konstanty v `changelog.ts`; záznam
v `CHANGELOG.md`, text changelogu ve `version.json`, záznam v poli
`CHANGELOG` a sourozenecké stromy se doplní ručně a pak se kontrola
pustí znovu. CI kontrolu pouští jako samostatný krok.

## Tagy

Vadné historické tagy a disciplína do budoucna jsou v `README.md`,
sekce „Historické tagy a commity (DOC-001/DOC-002)". Tagy se
nepřepisují.
