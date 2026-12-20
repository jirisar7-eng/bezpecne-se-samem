/**
 * Dokumenty a smlouvy (rozhodnutí Jiřího 14. 12. 2026): plné znění
 * podmínek, GDPR, cookies, AI informací, dobrovolnického kodexu,
 * dohody i e-smlouvy žije jen na webu zachranar.tatovacesta.cz
 * (prezentace/*.html, CZ+SK). V aplikaci zůstává jen rozcestník
 * odkazů a krátké podstatné shrnutí, aby se texty nemusely držet
 * na dvou místech a nemohly se rozejít.
 *
 * Evidence přijetí podmínek dál odkazuje na verzi znění
 * podminky-2026-12-15 (TERMS_VERSION v lib/serverAi.ts), jejíž
 * plný text je na webu v podminky.html.
 * Právní texty čekají na odbornou revizi, nejsou schválené.
 */

import { APP_VERSION_LABEL } from "../data/version";
import { openExternalHttps } from "../lib/androidShell";

interface Props {
  onBack: () => void;
  language?: "cs" | "sk";
}

const WEB = "https://zachranar.tatovacesta.cz";

interface DocLink {
  file: string;
  cs: string;
  csSub: string;
  sk: string;
  skSub: string;
}

const DOCS: DocLink[] = [
  { file: "podminky.html", cs: "Podmínky užití", csSub: "Celé znění podmínek (podminky-2026-12-15)", sk: "Podmienky používania", skSub: "Celé znenie podmienok (podminky-2026-12-15)" },
  { file: "ochrana-osobnich-udaju.html", cs: "Ochrana osobních údajů (GDPR)", csSub: "Jaké údaje se zpracovávají a vaše práva", sk: "Ochrana osobných údajov (GDPR)", skSub: "Aké údaje sa spracúvajú a vaše práva" },
  { file: "cookies.html", cs: "Cookies", csSub: "Soubory cookie a anonymní statistiky", sk: "Cookies", skSub: "Súbory cookie a anonymné štatistiky" },
  { file: "ai-informace.html", cs: "Informace o AI", csSub: "AI dispečer, modely a co se posílá poskytovatelům", sk: "Informácie o AI", skSub: "AI dispečer, modely a čo sa posiela poskytovateľom" },
  { file: "bezpecnost-a-soukromi.html", cs: "Bezpečnost a soukromí", csSub: "Jak chráníme děti a jejich údaje", sk: "Bezpečnosť a súkromie", skSub: "Ako chránime deti a ich údaje" },
  { file: "provozovatel.html", cs: "Provozovatel", csSub: "Kdo službu poskytuje a kontaktní údaje", sk: "Prevádzkovateľ", skSub: "Kto službu poskytuje a kontaktné údaje" },
  { file: "dobrovolnici.html", cs: "Dobrovolníci", csSub: "Kodex a dohoda o dobrovolnické spolupráci", sk: "Dobrovoľníci", skSub: "Kódex a dohoda o dobrovoľníckej spolupráci" },
  { file: "e-smlouva-dobrovolnika.html", cs: "E-smlouva dobrovolníka", csSub: "Online podání a evidence souhlasu", sk: "E-zmluva dobrovoľníka", skSub: "Online podanie a evidencia súhlasu" },
  { file: "administrace-dobrovolniku.html", cs: "Administrace dobrovolníků", csSub: "Přístup podle role (RBAC)", sk: "Administrácia dobrovoľníkov", skSub: "Prístup podľa roly (RBAC)" },
  { file: "podpora.html", cs: "Podpora a dary", csSub: "Dobrovolná podpora projektu", sk: "Podpora a dary", skSub: "Dobrovoľná podpora projektu" },
  { file: "kontakt.html", cs: "Kontakt", csSub: "Jak nás zastihnout", sk: "Kontakt", skSub: "Ako nás zastihnúť" },
];

export default function TermsScreen({ onBack, language }: Props) {
  const sk = language === "sk";
  const prefix = sk ? "/sk" : "";
  return (
    <div className="card">
      <h2>{sk ? "Dokumenty a zmluvy" : "Dokumenty a smlouvy"}</h2>
      <p className="sub">
        {sk
          ? "Plné znenie dokumentov je na webe, aby existovala len jedna platná verzia. Tu sú odkazy; otvoria sa v prehliadači."
          : "Plné znění dokumentů je na webu, aby existovala jen jedna platná verze. Tady jsou odkazy; otevřou se v prohlížeči."}{" "}
        {sk ? "Verzia aplikácie" : "Verze aplikace"} verze {APP_VERSION_LABEL},
        {sk ? " znenie podmienok" : " znění podmínek"} podminky-2026-12-15.
      </p>
      <p className="hint-text">
        <strong>{sk ? "Podstatné:" : "Podstatné:"}</strong>{" "}
        {sk
          ? "aplikácia je len tréning, nikdy nevolá skutočnú pomoc — skutočná pomoc sa volá na 112. Dokumenty zatiaľ neprešli právnou revíziou a nie sú právne schválené."
          : "aplikace je jen trénink, nikdy nevolá skutečnou pomoc — skutečná pomoc se volá na 112. Dokumenty zatím neprošly právní revizí a nejsou právně schválené."}
      </p>
      {DOCS.map((doc) => (
        <a
          key={doc.file}
          className="menu-row"
          href={`${WEB}${prefix}/${doc.file}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            // V APK otevře systémový prohlížeč; href zůstává
            // viditelný a kopírovatelný (QA FAIL 9).
            if (openExternalHttps(`${WEB}${prefix}/${doc.file}`)) e.preventDefault();
          }}
        >
          <span className="menu-text">
            {sk ? doc.sk : doc.cs}
            <small className="menu-sub">{sk ? doc.skSub : doc.csSub}</small>
          </span>
          <span className="chev" aria-hidden="true">›</span>
        </a>
      ))}
      <div
        style={{
          position: "sticky",
          bottom: "calc(var(--bottom-nav-clearance, 78px) + 8px)",
          zIndex: 20,
          marginTop: 16,
          padding: "8px 0",
          background: "var(--surface)",
        }}
      >
        <button className="btn ghost" style={{ marginTop: 0 }} onClick={onBack}>
          ← {sk ? "Späť" : "Zpět"}
        </button>
      </div>
    </div>
  );
}
