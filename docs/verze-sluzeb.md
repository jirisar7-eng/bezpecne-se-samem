# Samostatné verze služeb — Bezpečně se Samem

Schváleno Jiřím 15. 12. 2026 („Zavést samostatné verze služeb“).
Do té doby měla celá platforma jedno číslo verze a test hlídal, že je
všude stejné. Od 15. 12. 2026 má **každá služba vlastní verzi** a
společný manifest říká, která kombinace spolu běží.

## Služby a aktuální verze (15. 12. 2026 večer)

Stav k 16. 12. 2026 večer: **produkce** backend/web 1.20.7, Synthesis Control 1.20.8, aplikace/APK 1.20.4/12008. **Lokálně připravené a nenasazené** (přebalená verze ke schválení, balíčky v nasazeni-1.20.10): aplikace/APK 1.20.5/12009, backend 1.20.9, Control 1.20.10, web 1.20.9. Verdikt pro veřejnou betu **BLOCKED**; `freeCall` a `safetyExit` zůstávají vypnuté.

| Služba | Produkce | Lokálně připravené (nenasazené) | Co to je | Kde verze žije |
|---|---|---|---|---|
| aplikace | 1.20.4 (versionCode 12008) | 1.20.5 (versionCode 12009) | PWA + plain web aplikace + Android APK (tenký obal nad stejnou aplikací) | `src/data/version.ts` (APP_VERSION), `package.json`, `version.json`, Android `versionName`/`versionCode` |
| backend | 1.20.7 | 1.20.9 | API server, `/api/*` | `backend/package.json` / samostatný backend `package.json` |
| control | 1.20.8 | 1.20.10 | Synthesis Control administrace | `synthesis-control/package.json` + `VERSION` v `src/server.mjs` |
| web | 1.20.7 | 1.20.9 | Prezentační web CZ+SK (statické stránky) | štítek „web X.Y.Z beta“ v hlavičce stránek prezentace |

Manifest `verze-sluzeb.json` v lokálním stromu nese lokálně připravené verze; produkční kombinaci potvrzuje až ověření po nasazení.

Aplikace, PWA a APK dál platí jako jedna platforma: stejný obsah a
chování, proto mají společnou verzi „aplikace“. Web (prezentace) je
samostatná služba — jeho verze se může lišit od aplikace, ale texty
webu musí poctivě uvádět verzi aplikace/APK, o které mluví.

## Manifest kompatibility

`verze-sluzeb.json` je v každém stromu služby (PWA, plain, backend
zrcadlo, samostatný backend, Control, prezentace i její kopie).
Všechny kopie musí být bajtově stejné; hlídá to
`scripts/kontrola-verze.mjs` a test `tests/structure160.test.ts`.

Manifest obsahuje:

- `sluzby` — aktuální verze každé služby (u aplikace i versionCode),
- `kompatibilita` — rozsah verzí (např. `>=1.20.0 <1.21.0`), ve
  kterém smí služba běžet s ostatními. Kombinace je kompatibilní,
  když verze každé služby leží v rozsahu ostatních.

Aktuální rozsahy: všechny služby řady 1.20.x navzájem
(`>=1.20.0 <1.21.0`). Rozšíření nebo zúžení rozsahu je vědomé
rozhodnutí při vydání a zapisuje se do manifestu i sem.

## Pravidla

1. Změna jen jedné služby zvedá jen její verzi. Příklad: 1.20.5
   změnila jen backend a Control, aplikace/web/APK zůstaly 1.20.4.
2. `/api/version` vrací `version` = verze backendu, `apkVersion` a
   `versionCode` = nasazená APK, nově i `services` (verze všech
   služeb z manifestu) a `compatibility` (rozsahy). Klient dál
   porovnává `versionCode` APK.
3. `versionCode` v backend `package.json` je záložní hodnota pro
   případ bez nasazeného APK souboru; patří aplikaci, ne backendu,
   a musí sedět s manifestem.
4. Při vydání: zvednout verzi měněné služby všude, kde žije,
   aktualizovat manifest ve všech stromech, spustit
   `node scripts/kontrola-verze.mjs` a celé testovací sady.
   Skript umí `--nastav <sluzba> X.Y.Z` pro aplikaci a backend.
5. Texty CZ+SK uvádějí verzi té služby, o které mluví (web uvádí
   vlastní verzi v hlavičce a verzi aplikace/APK v obsahu).
   Zastaralé tvrzení je chyba vydání.
6. Testy nesmí vyžadovat shodu čísel napříč službami; hlídají
   kompatibilitu podle manifestu a shodu uvnitř jedné služby.
