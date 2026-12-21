# CI — návod na ruční přidání workflow (aktualizováno 1.19.4, P1-05)

> Workflow `.github/workflows/test.yml` je připravený **jen lokálně**
> v tomto projektu. GitHub App, kterou Sofie používá k pushování,
> nemá oprávnění Workflows, takže push složky `.github/` by selhal
> (403). **CI proto teď neběží** — a nikde se netvrdí, že běží.
> Přidá ho Jiří ručně přes GitHub web, až bude chtít.

## Co workflow dělá

Na každý push a pull request do `main` pustí (Node **>=22.5 <23**,
backend používá `node:sqlite`):

1. Aplikace: `npm ci`, `node scripts/kontrola-verze.mjs`,
   `npx tsc -b`, `npm test` (testy v `tests/*.test.ts`),
   `npm run build`. Repozitář neobsahuje binární soubory
   (173 mimo repo, viz `REPRODUKOVATELNY-BUILD.md`), proto workflow
   nastavuje `MZ_CI_BEZ_BINAREK=1` — kontrola existence obrázků
   „Najdi nebezpečí" a mp3 písniček se v CI přeskočí s jasnou poznámkou v logu,
   ostatní testy běží celé.
2. Backend (`backend/`): `npm ci --prefix backend`
   a `npm --prefix backend test` (API, účty, ověření e-mailu,
   passkey, RBAC, retence, záloha).

Plain strom v repozitáři není; jeho testy běží lokálně při
každé verzi (parita s PWA stromem).

## Jak ho přidat (GitHub web, asi 3 minuty)

1. Otevři repozitář `jirisar7-eng/bezpecne-se-samem` na GitHubu.
2. Nahoře klikni na **Add file → Create new file**.
3. Do pole s názvem souboru napiš přesně:
   `.github/workflows/test.yml`
4. Do editoru vlož celý obsah souboru `.github/workflows/test.yml`
   z tohoto projektu (lokální kopie je zdrojem pravdy).
5. Dole klikni na **Commit changes** (přímo na `main`).
6. Ověření: záložka **Actions** → první běh „Testy a build" musí
   být zelený. Když je červený, otevři log — většinou jde o chybu
   v testu nebo v buildu, ne o workflow samotné.

## Ověření 13. 12. 2026 večer (P1-05)

Workflow lokálně existuje a je shodný na obou místech
(`.github/workflows/test.yml` v PWA stromu a
`ci-workflow/.github/workflows/test.yml`); YAML je platné, joby
`aplikace` a `backend`, triggery push/PR do `main`, oprávnění jen
`contents: read`, secrets žádné. Kroky odkazují na existující
skripty (`scripts/kontrola-verze.mjs`, `npm test`, backend testy
vč. nových). Simulace čistého repa bez 173 binárních souborů
s `MZ_CI_BEZ_BINAREK=1`: před opravou padalo 6 testovacích souborů
na existenci binárek, po opravě přeskočení 103/104 souborů OK;
zbývající `scenarios1824.test.ts` klikací test je flaky
(„začátek hovoru", v simulaci střídavě pass/fail i bez změn
v tom souboru) — když první CI běh spadne jen na něm, je to
známá nestabilita, ne workflow (viz `REPRODUKOVATELNY-BUILD.md`). **Nic se nepushovalo** —
workflow přidá Jiří ráno ručně přes GitHub web podle návodu výše;
do té doby CI neběží.

## Pozor

- Workflow se přidává **jen přes GitHub web** — nikdy pushem
  z tohoto prostředí (skončí 403).
- Když se workflow změní lokálně, musí se stejným způsobem
  přepsat i na GitHubu (editace souboru ve webovém editoru).
- Secrets workflow nepotřebuje žádné.
