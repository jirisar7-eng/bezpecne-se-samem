/**
 * Odesílání e-mailů přes SMTP (1.18.16) — vlastní klient jen
 * z vestavěných modulů Node (node:net + node:tls), žádná nová
 * závislost, stejně jako zbytek backendu.
 *
 * K čemu: odkaz na ověření e-mailu účtu rodiče (1.18.17), odkaz
 * na reset hesla rodiči, potvrzení online podání e-smlouvy
 * dobrovolníka a upozornění administrátorovi na nový
 * ticket / podnět. Nic jiného se e-mailem neposílá.
 *
 * Konfigurace z prostředí (.env, nikdy do Gitu):
 *   SMTP_HOST     server, např. mail.tatovacesta.cz (Mailcow)
 *   SMTP_PORT     port (výchozí 587)
 *   SMTP_SECURE   none | starttls | tls; výchozí podle portu
 *                 (465 = tls, 587 = starttls, jinak none).
 *                 "none" je jen pro lokální mock/test — heslo by
 *                 šlo po síti otevřeně, v produkci se nepoužívá.
 *   SMTP_USER     uživatel (u Mailcow celá adresa schránky)
 *   SMTP_PASS     heslo schránky — nikdy do logu ani do Gitu
 *   SMTP_FROM     odesílatel, např. sam@tatovacesta.cz nebo
 *                 "Bezpečně se Samem <sam@tatovacesta.cz>"
 *   SMTP_ADMIN_TO kam chodí upozornění (čárkou oddělené); výchozí
 *                 ADMIN_EMAILS, jinak SMTP_FROM
 *   SMTP_TLS_CA_FILE cesta k PEM souboru s CA/certifikátem
 *                 interního poštovního serveru (1.18.19) — pro
 *                 self-signed certifikát Mailcow v interní síti.
 *                 Ověřování TLS zůstává zapnuté
 *                 (rejectUnauthorized: true), jen se důvěřuje
 *                 tomuto konkrétnímu certifikátu. Bez nastavení
 *                 se ověřuje proti systémovým CA jako dosud.
 *                 Soubor patří jen na server, nikdy do Gitu.
 *   APP_BASE_URL  základ adresy aplikace pro odkaz v reset e-mailu
 *                 (výchozí https://zachranar.tatovacesta.cz/app/);
 *                 musí být absolutní https URL bez přihlašovacích
 *                 údajů, query a fragmentu — jinak se e-maily
 *                 fail-closed neodesílají (P1-5, 14. 12. 2026)
 *   PUBLIC_BASE_URL volitelný origin veřejného webu pro odkazy
 *                 mimo /app/ (ověření žádosti o licenci); absolutní
 *                 https URL bez cesty, výchozí origin z APP_BASE_URL
 *
 * Bez SMTP_HOST + SMTP_FROM je odesílání tiše vypnuté a všechny
 * funkce běží jako dosud. Částečná konfigurace (USER bez PASS,
 * neplatný port…) = taky vypnuté + varování do logu při startu,
 * vždy bez hodnot. Heslo ani obsah e-mailu (reset token) se
 * nikdy neloguje — chyby nesou jen fázi a kód odpovědi serveru.
 */
import net from "node:net";
import tls from "node:tls";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

/** Celkový limit jednoho odeslání (připojení + protokol). */
export const SMTP_TIMEOUT_MS = 10_000;

const DEFAULT_APP_BASE_URL = "https://zachranar.tatovacesta.cz/app/";
export const LICENSE_VERIFY_TOKEN_TTL_DAYS = 7;
export const TEACHER_INVITE_TOKEN_TTL_DAYS = 14;

/**
 * Validace základu adresy pro odkazy v e-mailech (P1-5): jen
 * absolutní https URL bez přihlašovacích údajů, query a
 * fragmentu. Vrací normalizovanou adresu, nebo null (fail
 * closed — relativní odkaz se nikdy neodešle).
 */
function validHttpsBase(value, { allowPath }) {
  try {
    const url = new URL(String(value ?? "").trim());
    if (url.protocol !== "https:" || !url.hostname) return null;
    if (url.username || url.password || url.search || url.hash) return null;
    if (!allowPath && url.pathname !== "/" && url.pathname !== "") return null;
    return allowPath
      ? `${url.origin}${url.pathname.replace(/\/+$/, "")}/`
      : url.origin;
  } catch {
    return null;
  }
}

/** Adresa bez zobrazovaného jména: "Jméno <a@b.cz>" → "a@b.cz". */
export function addressOf(value) {
  const text = String(value ?? "").trim();
  const match = text.match(/<([^<>]+)>/);
  return (match ? match[1] : text).trim();
}

function isPlausibleAddress(value) {
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(addressOf(value));
}

function parseAddressList(value) {
  return String(value ?? "")
    .split(/[,;]+/)
    .map((v) => v.trim())
    .filter((v) => isPlausibleAddress(v))
    .map((v) => addressOf(v));
}

/**
 * Konfigurace z env. Vrací vždy objekt; `enabled:false` znamená
 * „neposílej nic" a `warnings` jsou věty pro log při startu
 * (bez hodnot). `adminEmails` = už rozparsované ADMIN_EMAILS.
 */
export function parseMailConfig(env = process.env, adminEmails = []) {
  const get = (key) => String(env[key] ?? "").trim();
  const host = get("SMTP_HOST");
  const from = get("SMTP_FROM");
  const user = get("SMTP_USER");
  const pass = get("SMTP_PASS");
  const adminToRaw = get("SMTP_ADMIN_TO");
  const secureRaw = get("SMTP_SECURE").toLowerCase();
  const tlsCaFile = get("SMTP_TLS_CA_FILE");
  const portRaw = get("SMTP_PORT");
  const appBaseUrlRaw = get("APP_BASE_URL") || DEFAULT_APP_BASE_URL;
  const appBaseUrl = validHttpsBase(appBaseUrlRaw, { allowPath: true });
  const publicBaseUrlRaw = get("PUBLIC_BASE_URL");
  const publicBaseUrl = publicBaseUrlRaw
    ? validHttpsBase(publicBaseUrlRaw, { allowPath: false })
    : appBaseUrl
      ? new URL(appBaseUrl).origin
      : null;

  const warnings = [];
  if (!appBaseUrl) {
    warnings.push(
      "APP_BASE_URL není platná absolutní https adresa — odesílání e-mailů je vypnuté.",
    );
  }
  if (publicBaseUrlRaw && !publicBaseUrl) {
    warnings.push(
      "PUBLIC_BASE_URL není platná absolutní https adresa bez cesty — odesílání e-mailů je vypnuté.",
    );
  }
  const anySmtp =
    host || from || user || pass || adminToRaw || secureRaw || portRaw || tlsCaFile;

  let port = 587;
  if (portRaw) {
    port = Number(portRaw);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      warnings.push("SMTP_PORT není platný port — odesílání e-mailů je vypnuté.");
      port = 587;
    }
  }

  let secure = port === 465 ? "tls" : port === 587 ? "starttls" : "none";
  if (secureRaw) {
    if (["none", "starttls", "tls"].includes(secureRaw)) {
      secure = secureRaw;
    } else {
      warnings.push("SMTP_SECURE musí být none, starttls nebo tls — odesílání e-mailů je vypnuté.");
    }
  }

  if (!host || !from) {
    if (anySmtp) {
      warnings.push(
        "SMTP není nastavené celé (chybí SMTP_HOST nebo SMTP_FROM) — odesílání e-mailů je vypnuté.",
      );
    }
    return { enabled: false, warnings, appBaseUrl, publicBaseUrl };
  }
  if (!isPlausibleAddress(from)) {
    warnings.push("SMTP_FROM není platná e-mailová adresa — odesílání e-mailů je vypnuté.");
    return { enabled: false, warnings, appBaseUrl, publicBaseUrl };
  }
  if ((user && !pass) || (!user && pass)) {
    warnings.push(
      "SMTP_USER a SMTP_PASS musí být nastavené spolu — odesílání e-mailů je vypnuté.",
    );
    return { enabled: false, warnings, appBaseUrl, publicBaseUrl };
  }
  if (warnings.length > 0) {
    return { enabled: false, warnings, appBaseUrl, publicBaseUrl };
  }

  let adminTo = parseAddressList(adminToRaw);
  if (adminToRaw && adminTo.length === 0) {
    warnings.push("SMTP_ADMIN_TO neobsahuje platnou adresu — upozornění půjdou na výchozí adresu.");
  }
  if (adminTo.length === 0) {
    adminTo = (adminEmails ?? []).filter((e) => isPlausibleAddress(e));
  }
  if (adminTo.length === 0) adminTo = [addressOf(from)];

  // Interní poštovní server se self-signed certifikátem (1.18.19):
  // PEM se načte hned při startu. Když soubor chybí nebo není
  // čitelný, odesílání se vypne (fail closed) — nikdy se tiše
  // nespadne na neověřené TLS.
  let tlsCa = null;
  if (tlsCaFile) {
    try {
      tlsCa = readFileSync(tlsCaFile, "utf8");
      if (!tlsCa.includes("BEGIN CERTIFICATE")) throw new Error("není PEM");
    } catch {
      warnings.push(
        "SMTP_TLS_CA_FILE nejde přečíst nebo není PEM certifikát — odesílání e-mailů je vypnuté.",
      );
      return { enabled: false, warnings, appBaseUrl, publicBaseUrl };
    }
  }

  let ehloName = "zachranar.tatovacesta.cz";
  try {
    ehloName = new URL(appBaseUrl || DEFAULT_APP_BASE_URL).hostname || ehloName;
  } catch {
    // Neplatná APP_BASE_URL — EHLO pojede s výchozím jménem.
  }

  return {
    enabled: true,
    warnings,
    host,
    port,
    secure,
    user,
    pass,
    from,
    fromAddress: addressOf(from),
    adminTo,
    appBaseUrl,
    publicBaseUrl,
    ehloName,
    tlsCa,
  };
}

function appBase(config) {
  return validHttpsBase(config?.appBaseUrl || DEFAULT_APP_BASE_URL, { allowPath: true });
}
function publicBase(config) {
  if (config?.publicBaseUrl) {
    return validHttpsBase(config.publicBaseUrl, { allowPath: false });
  }
  const app = appBase(config);
  return app ? new URL(app).origin : null;
}

/** Odkaz na dokončení resetu hesla v aplikaci (null = neposílat). */
export function resetLink(config, token) {
  const base = appBase(config);
  return base ? `${base}?reset=${encodeURIComponent(token)}` : null;
}

/**
 * Odkaz na ověření e-mailu v aplikaci (1.18.17). Token je ve
 * fragmentu (#overeni=…), ne v query stringu — fragment se
 * neposílá na server, takže token neskončí v logu proxy ani
 * v historii požadavků; klient ho přečte, pošle POSTem na
 * /api/auth/verify-email a fragment z adresy smaže.
 */
export function verificationLink(config, token) {
  const base = appBase(config);
  return base ? `${base}#overeni=${encodeURIComponent(token)}` : null;
}

/**
 * Odkaz na ověření e-mailu žádosti o licenci (P1-5): stránka je
 * v kořenu webu (ne v /app/), token ve fragmentu jako u ověření
 * účtu — neskončí v logu proxy. SK varianta míří na /sk/.
 * Null při neplatném základu adresy = e-mail se neodešle.
 */
export function licenseVerifyLink(config, token, language) {
  const base = publicBase(config);
  if (!base) return null;
  const prefix = normalizeMailLanguage(language) === "sk" ? "/sk" : "";
  return `${base}${prefix}/zadost-o-licenci.html#overeni=${encodeURIComponent(token ?? "")}`;
}

/**
 * Odkaz na přijetí pozvánky učitele (P1-5): absolutní adresa
 * aplikace, token ve fragmentu; klient ho přečte a z adresy
 * odstraní. Null při neplatném základu = e-mail se neodešle.
 */
export function teacherInviteLink(config, token) {
  const base = appBase(config);
  return base ? `${base}#pozvanka-ucitele=${encodeURIComponent(token ?? "")}` : null;
}

/**
 * Jazyk e-mailu rodiči (1.18.21): klient posílá jazyk aplikace
 * v požadavku (register / resend-verification / reset-request);
 * cokoli jiného než "sk" znamená češtinu jako dosud. Upozornění
 * administrátorovi zůstávají česky.
 */
export function normalizeMailLanguage(language) {
  return language === "sk" ? "sk" : "cs";
}

/** Šablona resetu hesla (cs/sk) — předmět a text, odkaz dodá volající. */
export function resetEmailTemplate(language, link) {
  if (normalizeMailLanguage(language) === "sk") {
    return {
      subject: "Bezpečne so Samom — nastavenie nového hesla",
      text: [
        "Dobrý deň,",
        "",
        "požiadali ste o nastavenie nového hesla k účtu rodiča",
        "v aplikácii Bezpečne so Samom. Nové heslo si nastavíte",
        "na tomto odkaze:",
        "",
        link,
        "",
        "Odkaz platí 1 hodinu a dá sa použiť len raz.",
        "Ak ste o reset hesla nežiadali, tento e-mail",
        "ignorujte — heslo sa nezmení.",
        "",
        "Bezpečne so Samom",
        "https://zachranar.tatovacesta.cz",
        "",
      ].join("\n"),
    };
  }
  return {
    subject: "Bezpečně se Samem — nastavení nového hesla",
    text: [
      "Dobrý den,",
      "",
      "požádali jste o nastavení nového hesla k účtu rodiče",
      "v aplikaci Bezpečně se Samem. Nové heslo si nastavíte",
      "na tomto odkazu:",
      "",
      link,
      "",
      "Odkaz platí 1 hodinu a jde použít jen jednou.",
      "Pokud jste o reset hesla nežádali, tento e-mail",
      "ignorujte — heslo se nezmění.",
      "",
      "Bezpečně se Samem",
      "https://zachranar.tatovacesta.cz",
      "",
    ].join("\n"),
  };
}

/**
 * Odkaz na stránku e-smlouvy dobrovolníka (stav + kopie TXT/PDF).
 * Stránka je v kořenu prezentace, aplikace v /app/ — odvozuje se
 * proto jen origin z APP_BASE_URL. Odkaz nenese žádný token ani
 * osobní údaj; stránka si stav načte až po přihlášení účtu.
 */
export function volunteerAgreementLink(config, language) {
  const origin = publicBase(config);
  if (!origin) return null;
  const prefix = normalizeMailLanguage(language) === "sk" ? "/sk" : "";
  return `${origin}${prefix}/e-smlouva-dobrovolnika.html`;
}

/**
 * Šablona potvrzení e-smlouvy dobrovolníka (cs/sk). Jen verze,
 * čas souhlasu (UTC), otisk znění a odkaz na stav/kopii — žádné
 * citlivé údaje (jméno, adresa, IP ani její otisk se neposílají).
 */
export function volunteerConfirmationEmailTemplate(language, { version, acceptedAt, documentHash, link }) {
  if (normalizeMailLanguage(language) === "sk") {
    return {
      subject: "Bezpečne so Samom — potvrdenie e-zmluvy dobrovoľníka",
      text: [
        "Dobrý deň,",
        "",
        "potvrdzujeme online podanie e-zmluvy dobrovoľníka",
        "(dobrovoľnícky kódex a dohoda o dobrovoľníckej",
        "spolupráci) v projekte Bezpečne so Samom.",
        "Nič netreba tlačiť ani posielať poštou.",
        "",
        "E-zmluva zatiaľ nie je aktívna: čaká na schválenie",
        "administrátorom dobrovoľníkov. O rozhodnutí vám",
        "pošleme ďalší e-mail. Rolu ani prístup do administrácie",
        "možno získať až po schválení.",
        "",
        `Verzia dokumentov: ${version}`,
        `Čas súhlasu (UTC): ${acceptedAt}`,
        `Odtlačok znenia (SHA-256): ${documentHash}`,
        "",
        "Stav e-zmluvy a kópiu (TXT/PDF) nájdete po prihlásení",
        "do svojho účtu tu:",
        "",
        link,
        "",
        "Súhlas môžete kedykoľvek odvolať na tej istej stránke.",
        "Ide o návrh znenia; právnu platnosť e-zmluvy musí",
        "potvrdiť advokát.",
        "",
        "Bezpečne so Samom",
        "https://zachranar.tatovacesta.cz",
        "",
      ].join("\n"),
    };
  }
  return {
    subject: "Bezpečně se Samem — potvrzení e-smlouvy dobrovolníka",
    text: [
      "Dobrý den,",
      "",
      "potvrzujeme online podání e-smlouvy dobrovolníka",
      "(dobrovolnický kodex a dohoda o dobrovolnické",
      "spolupráci) v projektu Bezpečně se Samem.",
      "Nic není potřeba tisknout ani posílat poštou.",
      "",
      "E-smlouva zatím není aktivní: čeká na schválení",
      "administrátorem dobrovolníků. O rozhodnutí vám",
      "pošleme další e-mail. Roli ani přístup do administrace",
      "lze získat až po schválení.",
      "",
      `Verze dokumentů: ${version}`,
      `Čas souhlasu (UTC): ${acceptedAt}`,
      `Otisk znění (SHA-256): ${documentHash}`,
      "",
      "Stav e-smlouvy a kopii (TXT/PDF) najdete po přihlášení",
      "do svého účtu zde:",
      "",
      link,
      "",
      "Souhlas můžete kdykoli odvolat na stejné stránce.",
      "Jde o návrh znění; právní platnost e-smlouvy musí",
      "potvrdit advokát.",
      "",
      "Bezpečně se Samem",
      "https://zachranar.tatovacesta.cz",
      "",
    ].join("\n"),
  };
}


/**
 * Šablona rozhodnutí administrátora o e-smlouvě (cs/sk):
 * schváleno / zamítnuto s důvodem. Jen verze, čas rozhodnutí,
 * důvod (u zamítnutí) a odkaz na stav — žádné citlivé údaje.
 */
export function volunteerDecisionEmailTemplate(language, { status, version, decidedAt, decisionReason, link }) {
  const approved = status === "approved";
  if (normalizeMailLanguage(language) === "sk") {
    return {
      subject: approved
        ? "Bezpečne so Samom — e-zmluva dobrovoľníka schválená"
        : "Bezpečne so Samom — e-zmluva dobrovoľníka zamietnutá",
      text: [
        "Dobrý deň,",
        "",
        approved
          ? "administrátor dobrovoľníkov schválil vašu e-zmluvu dobrovoľníka (dobrovoľnícky kódex a dohoda o dobrovoľníckej spolupráci) v projekte Bezpečne so Samom. E-zmluva je teraz aktívna."
          : "administrátor dobrovoľníkov zamietol vašu e-zmluvu dobrovoľníka (dobrovoľnícky kódex a dohoda o dobrovoľníckej spolupráci) v projekte Bezpečne so Samom. E-zmluva nie je aktívna.",
        ...(approved ? [] : ["", `Dôvod zamietnutia: ${decisionReason ?? "—"}`,
          "E-zmluvu môžete po odstránení dôvodu podať znovu na tej istej stránke."]),
        "",
        `Verzia dokumentov: ${version}`,
        `Čas rozhodnutia (UTC): ${decidedAt}`,
        "",
        "Stav e-zmluvy a kópiu (TXT/PDF) nájdete po prihlásení",
        "do svojho účtu tu:",
        "",
        link,
        "",
        ...(approved
          ? ["Prípadnú dobrovoľnícku rolu vám pridelí administrátor",
             "po splnení školenia podľa roly. Súhlas môžete kedykoľvek",
             "odvolať na tej istej stránke."]
          : ["Ak s rozhodnutím nesúhlasíte, ozvite sa koordinátorovi",
             "cez kontaktnú stránku projektu."]),
        "Ide o návrh znenia; právnu platnosť e-zmluvy musí",
        "potvrdiť advokát.",
        "",
        "Bezpečne so Samom",
        "https://zachranar.tatovacesta.cz",
        "",
      ].join("\n"),
    };
  }
  return {
    subject: approved
      ? "Bezpečně se Samem — e-smlouva dobrovolníka schválena"
      : "Bezpečně se Samem — e-smlouva dobrovolníka zamítnuta",
    text: [
      "Dobrý den,",
      "",
      approved
        ? "administrátor dobrovolníků schválil vaši e-smlouvu dobrovolníka (dobrovolnický kodex a dohoda o dobrovolnické spolupráci) v projektu Bezpečně se Samem. E-smlouva je nyní aktivní."
        : "administrátor dobrovolníků zamítl vaši e-smlouvu dobrovolníka (dobrovolnický kodex a dohoda o dobrovolnické spolupráci) v projektu Bezpečně se Samem. E-smlouva není aktivní.",
      ...(approved ? [] : ["", `Důvod zamítnutí: ${decisionReason ?? "—"}`,
        "E-smlouvu můžete po odstranění důvodu podat znovu na stejné stránce."]),
      "",
      `Verze dokumentů: ${version}`,
      `Čas rozhodnutí (UTC): ${decidedAt}`,
      "",
      "Stav e-smlouvy a kopii (TXT/PDF) najdete po přihlášení",
      "do svého účtu zde:",
      "",
      link,
      "",
      ...(approved
        ? ["Případnou dobrovolnickou roli vám přidělí administrátor",
           "po splnění školení podle role. Souhlas můžete kdykoli",
           "odvolat na stejné stránce."]
        : ["Pokud s rozhodnutím nesouhlasíte, ozvěte se koordinátorovi",
           "přes kontaktní stránku projektu."]),
      "Jde o návrh znění; právní platnost e-smlouvy musí",
      "potvrdit advokát.",
      "",
      "Bezpečně se Samem",
      "https://zachranar.tatovacesta.cz",
      "",
    ].join("\n"),
  };
}

/** Šablona ověření e-mailu (cs/sk) — předmět a text, odkaz dodá volající. */
export function verificationEmailTemplate(language, link) {
  if (normalizeMailLanguage(language) === "sk") {
    return {
      subject: "Bezpečne so Samom — overenie e-mailu účtu rodiča",
      text: [
        "Dobrý deň,",
        "",
        "týmto odkazom overíte e-mailovú adresu účtu rodiča",
        "v aplikácii Bezpečne so Samom:",
        "",
        link,
        "",
        "Odkaz platí 24 hodín a dá sa použiť len raz.",
        "Overením sa účet plne aktivuje vrátane prípadných",
        "oprávnení, ktoré k nemu patria.",
        "Ak ste účet nezakladali, odkaz neotvárajte a",
        "e-mail ignorujte — bez overenia účet plne aktívny",
        "nebude.",
        "",
        "Bezpečne so Samom",
        "https://zachranar.tatovacesta.cz",
        "",
      ].join("\n"),
    };
  }
  return {
    subject: "Bezpečně se Samem — ověření e-mailu účtu rodiče",
    text: [
      "Dobrý den,",
      "",
      "tímto odkazem ověříte e-mailovou adresu účtu rodiče",
      "v aplikaci Bezpečně se Samem:",
      "",
      link,
      "",
      "Odkaz platí 24 hodin a jde použít jen jednou.",
      "Ověřením se účet plně aktivuje, včetně případných",
      "oprávnění, která k němu patří.",
      "Pokud jste účet nezakládali, odkaz neotvírejte a",
      "e-mail ignorujte — bez ověření účet plně aktivní",
      "nebude.",
      "",
      "Bezpečně se Samem",
      "https://zachranar.tatovacesta.cz",
      "",
    ].join("\n"),
  };
}

/** Hlavička bez CR/LF (ochrana proti injekci hlaviček). */
function cleanHeader(value) {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}

/**
 * RFC 2047 encoded-word pro ne-ASCII text (český předmět, jméno
 * odesílatele). Dělí na kusy ≤ 45 bajtů UTF-8, nikdy uprostřed
 * znaku; každý kus je vlastní =?UTF-8?B?…?= (limit 75 znaků).
 */
export function encodeHeaderText(value) {
  const text = cleanHeader(value);
  if (/^[\x20-\x7e]*$/.test(text)) return text;
  const words = [];
  let chunk = "";
  let chunkBytes = 0;
  for (const ch of text) {
    const bytes = Buffer.byteLength(ch, "utf8");
    if (chunkBytes + bytes > 45 && chunk) {
      words.push(chunk);
      chunk = "";
      chunkBytes = 0;
    }
    chunk += ch;
    chunkBytes += bytes;
  }
  if (chunk) words.push(chunk);
  return words
    .map((w) => `=?UTF-8?B?${Buffer.from(w, "utf8").toString("base64")}?=`)
    .join("\r\n ");
}

/** "Jméno <a@b.cz>" → zakódované jméno + adresa; holá adresa beze změny. */
function formatAddress(value) {
  const text = cleanHeader(value);
  const match = text.match(/^(.*?)<([^<>]+)>$/);
  if (!match) return addressOf(text);
  const name = match[1].trim().replace(/^"|"$/g, "");
  const addr = match[2].trim();
  return name ? `${encodeHeaderText(name)} <${addr}>` : addr;
}

/**
 * Celá zpráva (hlavičky + base64 tělo text/plain; charset=utf-8).
 * Exportováno pro testy — tělo se v testech dekóduje zpět.
 */
export function buildMessage(config, { to, subject, text, replyTo, date = new Date() }) {
  const recipients = (Array.isArray(to) ? to : [to]).map((v) => addressOf(v));
  for (const addr of recipients) {
    if (!isPlausibleAddress(addr)) throw new Error("Neplatná adresa příjemce e-mailu.");
  }
  if (replyTo && !isPlausibleAddress(replyTo)) {
    throw new Error("Neplatná adresa Reply-To.");
  }
  const domain = addressOf(config.from).split("@")[1] || "localhost";
  const messageId = `<${randomBytes(16).toString("hex")}@${domain}>`;
  const headers = [
    `From: ${formatAddress(config.from)}`,
    `To: ${recipients.join(", ")}`,
    ...(replyTo ? [`Reply-To: ${addressOf(replyTo)}`] : []),
    `Subject: ${encodeHeaderText(subject)}`,
    `Date: ${date.toUTCString().replace(/GMT$/, "+0000")}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
  ];
  const body = Buffer.from(String(text ?? ""), "utf8")
    .toString("base64")
    .replace(/.{1,76}/g, "$&\r\n")
    .trimEnd();
  return `${headers.join("\r\n")}\r\n\r\n${body}\r\n`;
}

/**
 * Chyba SMTP bez citlivých dat: jen fáze a kód (odpověď serveru
 * nebo kód chyby spojení/TLS, např. DEPTH_ZERO_SELF_SIGNED_CERT).
 * Nikdy heslo, adresy ani obsah zprávy.
 */
function smtpError(stage, code) {
  const suffix = code ? ` (kód ${code})` : "";
  const err = new Error(`Odeslání e-mailu selhalo ve fázi ${stage}${suffix}.`);
  err.stage = stage;
  if (code) err.code = String(code);
  return err;
}

/**
 * Volby pro tls.connect (1.18.19). Ověřování certifikátu je vždy
 * zapnuté. S připnutou CA (SMTP_TLS_CA_FILE) se navíc přijme
 * starý certifikát jen s CN bez SAN, pokud CN přesně odpovídá
 * SMTP_HOST — řetěz je ukotvený v připnutém certifikátu, takže
 * to není oslabení: jiný certifikát neprojde.
 */
function tlsOptions(config) {
  const options = { servername: config.host, rejectUnauthorized: true };
  if (config.tlsCa) {
    options.ca = config.tlsCa;
    options.checkServerIdentity = (hostname, cert) => {
      const standard = tls.checkServerIdentity(hostname, cert);
      if (!standard) return undefined;
      if (cert?.subject?.CN === hostname) return undefined;
      return standard;
    };
  }
  return options;
}

/**
 * Jedno odeslání přes SMTP. Vrací Promise; při chybě vyhodí
 * smtpError (nikdy neobsahuje heslo ani obsah zprávy).
 * `timeoutMs` je jen pro testy, produkce jede na SMTP_TIMEOUT_MS.
 */
export function sendMail(config, message, { timeoutMs = SMTP_TIMEOUT_MS } = {}) {
  const recipients = (Array.isArray(message.to) ? message.to : [message.to]).map((v) =>
    addressOf(v),
  );
  const raw = buildMessage(config, { ...message, to: recipients });

  return new Promise((resolve, reject) => {
    let socket = null;
    let buffer = "";
    let settled = false;
    let waiter = null; // { resolve, reject } čekající na odpověď
    let stage = "připojení"; // pro log chyby (fáze + kód, bez tajemství)

    const timer = setTimeout(() => {
      fail(smtpError(stage, "ETIMEDOUT"));
    }, timeoutMs);

    function cleanup() {
      clearTimeout(timer);
      if (socket) {
        socket.removeAllListeners("data");
        socket.destroy();
      }
    }
    function fail(err) {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    }
    function done() {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        socket.write("QUIT\r\n");
      } catch {
        // Spojení už je pryč — zpráva byla přijatá, to stačí.
      }
      socket.end();
      resolve({ ok: true });
    }

    /** Jedna kompletní odpověď z bufferu, nebo null (čeká se dál). */
    function tryParseReply() {
      // Odpověď končí řádkem "NNN " (mezera), pokračuje "NNN-".
      const lines = buffer.split("\r\n");
      let consumed = 0;
      let finalLine = -1;
      for (let i = 0; i < lines.length - 1; i += 1) {
        consumed += lines[i].length + 2;
        if (/^\d{3} /.test(lines[i]) || /^\d{3}$/.test(lines[i])) {
          finalLine = i;
          break;
        }
        if (!/^\d{3}-/.test(lines[i])) {
          // Neočekávaný řádek — ber ho jako konec odpovědi.
          finalLine = i;
          break;
        }
      }
      if (finalLine === -1) return null;
      const replyLines = lines.slice(0, finalLine + 1);
      buffer = buffer.slice(consumed);
      return { code: Number(replyLines[finalLine].slice(0, 3)) || 0, lines: replyLines };
    }

    function onData(chunk) {
      buffer += chunk.toString("utf8");
      while (waiter) {
        const reply = tryParseReply();
        if (!reply) return;
        const w = waiter;
        waiter = null;
        w.resolve(reply);
      }
    }

    function attach(sock) {
      socket = sock;
      socket.on("data", onData);
      socket.on("error", (err) => fail(smtpError(stage, err?.code)));
      socket.on("close", () => {
        if (!settled) fail(smtpError(stage, "ECONNRESET"));
      });
    }

    function readReply() {
      const buffered = tryParseReply();
      if (buffered) return Promise.resolve(buffered);
      return new Promise((res, rej) => {
        waiter = { resolve: res, reject: rej };
      });
    }

    async function command(line, commandStage, expected) {
      stage = commandStage;
      const replyPromise = readReply();
      socket.write(`${line}\r\n`);
      const reply = await replyPromise;
      if (!expected.includes(reply.code)) throw smtpError(commandStage, reply.code);
      return reply;
    }

    function extensions(reply) {
      const found = new Map();
      for (const line of reply.lines) {
        const text = line.slice(4).trim().toUpperCase();
        const [name, ...rest] = text.split(/[\s=]+/);
        if (name) found.set(name, rest.join(" "));
      }
      return found;
    }

    async function ehlo() {
      const reply = await command(`EHLO ${config.ehloName}`, "EHLO odmítnuto", [250]);
      return extensions(reply);
    }

    async function authenticate(ext) {
      if (!config.user) return;
      const mechanisms = (ext.get("AUTH") ?? "").split(/\s+/).filter(Boolean);
      const b64 = (s) => Buffer.from(s, "utf8").toString("base64");
      if (mechanisms.includes("PLAIN")) {
        const replyPromise = readReply();
        socket.write(`AUTH PLAIN ${b64(`\0${config.user}\0${config.pass}`)}\r\n`);
        let reply = await replyPromise;
        if (reply.code === 334) {
          reply = await command(b64(`\0${config.user}\0${config.pass}`), "přihlášení odmítnuto", [235]);
        } else if (reply.code !== 235) {
          throw smtpError("přihlášení odmítnuto", reply.code);
        }
        return;
      }
      if (mechanisms.includes("LOGIN") || mechanisms.length === 0) {
        // LOGIN i jako záloha, když server AUTH neinzeruje —
        // přihlašovací údaje jdou jen na nastavený server a
        // při starttls/tls už v šifrovaném spojení.
        await command("AUTH LOGIN", "přihlášení odmítnuto", [334]);
        await command(b64(config.user), "přihlášení odmítnuto", [334]);
        await command(b64(config.pass), "přihlášení odmítnuto", [235]);
        return;
      }
      throw smtpError("server nenabízí podporované přihlášení (PLAIN/LOGIN)");
    }

    (async () => {
      try {
        if (config.secure === "tls") {
          attach(
            tls.connect({
              host: config.host,
              port: config.port,
              ...tlsOptions(config),
            }),
          );
        } else {
          attach(net.connect({ host: config.host, port: config.port }));
        }
        stage = "uvítání serveru";
        const greeting = await readReply();
        if (greeting.code !== 220) throw smtpError("server nepřijal spojení", greeting.code);

        let ext = await ehlo();

        if (config.secure === "starttls") {
          if (!ext.has("STARTTLS")) {
            // Nikdy nespadnout zpět na nešifrované spojení.
            throw smtpError("server nenabízí STARTTLS");
          }
          await command("STARTTLS", "STARTTLS odmítnuto", [220]);
          const plainSocket = socket;
          plainSocket.removeAllListeners("data");
          buffer = "";
          stage = "STARTTLS handshake";
          const secureSocket = tls.connect({ socket: plainSocket, ...tlsOptions(config) });
          attach(secureSocket);
          await new Promise((res, rej) => {
            secureSocket.once("secureConnect", res);
            secureSocket.once("error", (err) => rej(smtpError("STARTTLS handshake", err?.code)));
          });
          ext = await ehlo();
        }

        await authenticate(ext);
        await command(`MAIL FROM:<${config.fromAddress}>`, "odesílatel odmítnut", [250]);
        for (const addr of recipients) {
          await command(`RCPT TO:<${addr}>`, "příjemce odmítnut", [250, 251]);
        }
        await command("DATA", "server nepřijal data zprávy", [354]);
        // Dot-stuffing pro jistotu (tělo je base64, hlavičky čisté).
        const stuffed = raw.replace(/\r\n\./g, "\r\n..");
        await command(`${stuffed}.`, "zpráva odmítnuta", [250]);
        done();
      } catch (err) {
        fail(err instanceof Error ? err : smtpError("neznámá chyba"));
      }
    })();
  });
}


/** Šablona ověření e-mailu žádosti o licenci (cs/sk, platnost 7 dní). */
export function licenseVerifyEmailTemplate(language, { link, organizationName, usageType }) {
  const sk = normalizeMailLanguage(language) === "sk";
  return {
    subject: sk
      ? "[Bezpečne so Samom] Overte e-mail žiadosti o licenciu"
      : "[Bezpečně se Samem] Ověřte e-mail žádosti o licenci",
    text: sk
      ? [
          "Dobrý deň,", "",
          `pre žiadosť o bezplatnú licenciu (${usageType}) pre ${organizationName} prosím overte tento e-mail:`,
          link, "",
          `Odkaz platí ${LICENSE_VERIFY_TOKEN_TTL_DAYS} dní a dá sa použiť len raz. Po vypršaní si na stránke žiadosti môžete poslať nový odkaz; starý tým prestane platiť.`,
          "Bez overenia e-mailu licenciu schváliť nejde. Škola sa registruje školským e-mailom na doméne školy.",
          "", "Bezpečne so Samom",
        ].join("\n")
      : [
          "Dobrý den,", "",
          `pro žádost o bezplatnou licenci (${usageType}) pro ${organizationName} prosím ověřte tento e-mail:`,
          link, "",
          `Odkaz platí ${LICENSE_VERIFY_TOKEN_TTL_DAYS} dní a jde použít jen jednou. Po vypršení si na stránce žádosti můžete poslat nový odkaz; starý tím přestane platit.`,
          "Bez ověření e-mailu licenci schválit nejde. Škola se registruje školním e-mailem na doméně školy.",
          "", "Bezpečně se Samem",
        ].join("\n"),
  };
}

/** Šablona pozvánky učitele (cs/sk, platnost 14 dní). */
export function teacherInviteEmailTemplate(language, { link, organizationName }) {
  const sk = normalizeMailLanguage(language) === "sk";
  return {
    subject: sk
      ? "[Bezpečne so Samom] Pozvánka do školskej licencie"
      : "[Bezpečně se Samem] Pozvánka do školní licence",
    text: sk
      ? [
          "Dobrý deň,", "",
          `správca školy ${organizationName} vás pozýva ako učiteľa do Bezpečne so Samom.`,
          "Pozvánku prijmete po prihlásení overeným účtom s rovnakým e-mailom:",
          link, "",
          `Odkaz platí ${TEACHER_INVITE_TOKEN_TTL_DAYS} dní. Po vypršaní požiadajte správcu školy o nové pozvanie; starý odkaz tým prestane platiť.`,
          "Účet zostáva spojený so školskou licenciou a podlieha pravidlám školy pre prácu s AI.",
          "", "Bezpečne so Samom",
        ].join("\n")
      : [
          "Dobrý den,", "",
          `správce školy ${organizationName} vás zve jako učitele do Bezpečně se Samem.`,
          "Pozvánku přijmete po přihlášení ověřeným účtem se stejným e-mailem:",
          link, "",
          `Odkaz platí ${TEACHER_INVITE_TOKEN_TTL_DAYS} dní. Po vypršení požádejte správce školy o nové pozvání; starý odkaz tím přestane platit.`,
          "Účet zůstává spojený se školní licencí a podléhá pravidlům školy pro práci s AI.",
          "", "Bezpečně se Samem",
        ].join("\n"),
  };
}

/**
 * Mailer pro server.mjs: když je odesílání vypnuté, všechny metody
 * tiše vrátí false. Chyby odeslání se logují bez obsahu zprávy
 * a nikdy nepropadnou do API odpovědi (volá se fire-and-forget).
 */
export function createMailer(config, logger = console) {
  const enabled = config.enabled === true;

  async function safeSend(kind, message) {
    if (!enabled) return false;
    try {
      await sendMail(config, message);
      return true;
    } catch (err) {
      logger.error(`E-mail (${kind}) se nepodařilo odeslat: ${err.message}`);
      return false;
    }
  }

  return {
    enabled,
    config,

    /** Odkaz na reset hesla rodiči (platnost tokenu 1 hodina, jazyk cs/sk). */
    sendResetEmail(email, token, language) {
      const link = resetLink(config, token);
      if (!link) return Promise.resolve(false);
      const tpl = resetEmailTemplate(language, link);
      return safeSend("reset hesla", { to: email, subject: tpl.subject, text: tpl.text });
    },

    /** Odkaz na ověření e-mailu účtu rodiče (platnost 24 hodin, jazyk cs/sk). */
    sendVerificationEmail(email, token, language) {
      const link = verificationLink(config, token);
      if (!link) return Promise.resolve(false);
      const tpl = verificationEmailTemplate(language, link);
      return safeSend("ověření e-mailu", { to: email, subject: tpl.subject, text: tpl.text });
    },

    /**
     * Potvrzení online podání e-smlouvy dobrovolníka na e-mail
     * účtu (cs/sk podle jazyka souhlasu). Vrací true/false —
     * bez SMTP i při chybě odeslání false, podání tím nepadá.
     */
    sendVolunteerConfirmationEmail(email, agreement) {
      const language = agreement?.language;
      const tpl = volunteerConfirmationEmailTemplate(language, {
        version: agreement?.version ?? "",
        acceptedAt: agreement?.acceptedAt ?? "",
        documentHash: agreement?.documentHash ?? "",
        link: volunteerAgreementLink(config, language),
      });
      return safeSend("potvrzení e-smlouvy", {
        to: email,
        subject: tpl.subject,
        text: tpl.text,
      });
    },

    /**
     * Rozhodnutí administrátora o e-smlouvě na e-mail účtu
     * (cs/sk podle jazyka souhlasu). Bez SMTP i při chybě
     * false — rozhodnutí tím nepadá, stav je na stránce.
     */
    /** Výsledek žádosti o navýšení limitu profilů (zdarma). */
    sendProfileLimitDecisionEmail(email, { status, requestedCount, decisionReason } = {}) {
      const approved = status === "approved";
      return safeSend("rozhodnutí o limitu profilů", {
        to: email,
        subject: approved
          ? "[Bezpečně se Samem] Limit profilů jsme navýšili"
          : "[Bezpečně se Samem] Žádost o navýšení limitu profilů",
        text: [
          "Dobrý den,",
          "",
          approved
            ? `limit dětských profilů na vašem účtu jsme zdarma navýšili na ${requestedCount}.`
            : `žádost o navýšení limitu dětských profilů na ${requestedCount} jsme bohužel neschválili.`,
          decisionReason ? `Důvod: ${decisionReason}` : "",
          "",
          "Komunikace s uživateli běží přes ticket systém v aplikaci.",
          "",
          "Bezpečně se Samem",
        ].filter(Boolean).join("\n"),
      });
    },

    /** Ověření e-mailu žádosti o licenci (platnost odkazu 7 dní, cs/sk). */
    sendLicenseVerifyEmail(email, { token, organizationName, usageType, language } = {}) {
      const link = licenseVerifyLink(config, token, language);
      if (!link) return Promise.resolve(false);
      const tpl = licenseVerifyEmailTemplate(language, { link, organizationName, usageType });
      return safeSend("ověření žádosti o licenci", { to: email, subject: tpl.subject, text: tpl.text });
    },

    /** Pozvánka učitele do školní licence (platnost 14 dní, cs/sk). */
    sendTeacherInviteEmail(email, { token, organizationName, language } = {}) {
      const link = teacherInviteLink(config, token);
      if (!link) return Promise.resolve(false);
      const tpl = teacherInviteEmailTemplate(language, { link, organizationName });
      return safeSend("pozvánka učitele", { to: email, subject: tpl.subject, text: tpl.text });
    },

    /** Výsledek žádosti o licenci škola/kroužek/organizace. */
    sendLicenseDecisionEmail(email, { status, usageType, organizationName, decisionReason } = {}) {
      const approved = status === "approved";
      const label = { school: "škola / školka", club: "kroužek", organization: "organizace" }[usageType] ?? usageType;
      return safeSend("rozhodnutí o licenci", {
        to: email,
        subject: approved
          ? "[Bezpečně se Samem] Licenci jsme schválili"
          : "[Bezpečně se Samem] Žádost o licenci",
        text: [
          "Dobrý den,",
          "",
          approved
            ? `bezplatnou licenci pro užívání (${label}) pro ${organizationName} jsme schválili. Po přihlášení účtem s tímto e-mailem platí zvýšený limit profilů.`
            : `žádost o bezplatnou licenci pro užívání (${label}) pro ${organizationName} jsme bohužel neschválili. Domácí licence s limitem 5 profilů zůstává dostupná okamžitě.`,
          decisionReason ? `Důvod: ${decisionReason}` : "",
          "",
          "Licence je zdarma, žádný poplatek se neplatí.",
          "",
          "Bezpečně se Samem",
        ].filter(Boolean).join("\n"),
      });
    },

    sendVolunteerDecisionEmail(email, agreement) {
      const language = agreement?.language;
      const tpl = volunteerDecisionEmailTemplate(language, {
        status: agreement?.status ?? "",
        version: agreement?.version ?? "",
        decidedAt: agreement?.decidedAt ?? "",
        decisionReason: agreement?.decisionReason ?? null,
        link: volunteerAgreementLink(config, language),
      });
      return safeSend("rozhodnutí o e-smlouvě", {
        to: email,
        subject: tpl.subject,
        text: tpl.text,
      });
    },

    /**
     * Odpověď na ticket dospělému odesílateli (moderator+ přes
     * ticket systém; nikdy dítěti, žádný soukromý kontakt mimo
     * systém). Podpis role, ne osobní e-mail dobrovolníka.
     */
    sendTicketReplyEmail(email, { ticketId, body, roleLabel } = {}) {
      return safeSend("odpověď na ticket", {
        to: email,
        subject: "[Bezpečně se Samem] Odpověď na váš dotaz",
        text: [
          "Dobrý den,",
          "",
          String(body ?? "").trim(),
          "",
          `Ticket #${ticketId} · odpověděl dobrovolník (${roleLabel || "podpora"}) přes ticket systém Bezpečně se Samem.`,
          "Na tento e-mail prosím neodpovídejte soukromě; další dotaz pošlete přes kontaktní formulář v aplikaci.",
          "",
          "Bezpečně se Samem",
        ].join("\n"),
      });
    },

    /** Upozornění administrátorovi na nový kontaktní ticket. */
    notifyTicket({ id, name, email, category, message }) {
      return safeSend("upozornění na ticket", {
        to: config.adminTo,
        replyTo: email,
        subject: `[Bezpečně se Samem] Nový ticket (${category})`,
        text: [
          `Nový kontaktní ticket #${id} v Bezpečně se Samem.`,
          "",
          `Kategorie: ${category}`,
          `Jméno: ${name || "(neuvedeno)"}`,
          `E-mail: ${email}`,
          "",
          "Zpráva:",
          String(message ?? ""),
          "",
          "Odpovědět jde přímo na tento e-mail (Reply-To je",
          "nastavené na adresu odesílatele ticketu). Ticket je",
          "uložený i v administraci aplikace.",
          "",
        ].join("\n"),
      });
    },

    /**
     * Upozornění administrátorovi na nový podnět. Kontakt se do
     * e-mailu nekopíruje — je u podnětu v administraci a po
     * vyřízení se z databáze maže.
     */
    notifyFeedback({ id, text, hasContact, publishConsent }) {
      return safeSend("upozornění na podnět", {
        to: config.adminTo,
        subject: "[Bezpečně se Samem] Nový podnět rodiče",
        text: [
          `Nový podnět #${id} v Bezpečně se Samem (čeká na schválení).`,
          "",
          "Text podnětu:",
          String(text ?? ""),
          "",
          hasContact
            ? "Podnět má uvedený kontakt — je u něj v administraci aplikace."
            : "Podnět je bez kontaktu.",
          publishConsent
            ? "Autor souhlasí se zveřejněním po schválení."
            : "Autor nesouhlasí se zveřejněním — podnět je soukromý a veřejně se nikdy neukáže.",
          "",
        ].join("\n"),
      });
    },
  };
}
