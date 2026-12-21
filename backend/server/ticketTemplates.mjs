/**
 * Šablony odpovědí podpory (Jiří 16. 12. 2026, na vyžádání
 * po etapách Controlu 1–7).
 *
 * Pravidla:
 * - Šablona je jen předvyplněný text odpovědi na ticket.
 *   Odesílá se výhradně přes ticket systém dospělému
 *   odesílateli ticketu (tickets.reply), nikdy dítěti a
 *   nikdy mimo ticket. Samotná šablona nic neposílá.
 * - Vidět a použít šablonu smí jen účet s účinným
 *   oprávněním tickets.reply; zakládat, upravovat a
 *   archivovat jen vyšší role s tickets.templates.manage
 *   (výchozí jen administrátor dobrovolníků, individuálně
 *   ji ne-adminovi přidat nelze — viz volunteerAdmin.mjs)
 *   nebo systémový administrátor přes Control.
 * - V šabloně nesmí být žádné osobní údaje (validace jako
 *   interní komunikace) a placeholdery jsou jen obecné
 *   z allowlistu níže — žádné jméno, e-mail ani adresa
 *   odesílatele ani dítěte se do textu nedosazuje.
 * - Základní šablony CZ+SK se seedují idempotentně
 *   (INSERT OR IGNORE podle slug+lang); archivovaná
 *   základní šablona se restartem neobnoví, protože řádek
 *   v tabulce zůstává. Mazání neexistuje, jen archivace.
 * - Audit mutací i použití nese jen id/slug/jazyk šablony,
 *   nikdy obsah zprávy (řeší volající v server.mjs).
 */
import { detectPersonalData } from "./volunteerComms.mjs";

export const TEMPLATE_LANGS = ["cs", "sk"];
export const TEMPLATE_MAX_TITLE_CHARS = 120;
export const TEMPLATE_MAX_BODY_CHARS = 2000;

/** Jediné povolené placeholdery — obecné, bez osobních údajů. */
export const TEMPLATE_PLACEHOLDERS = ["cislo_ticketu", "nazev_aplikace"];

export const DEFAULT_TICKET_TEMPLATES = [
  {
    slug: "prijeti-podnetu", lang: "cs", title: "Přijetí podnětu",
    body: "Dobrý den,\nděkujeme za vaši zprávu (ticket č. {{cislo_ticketu}}). Podnět jsme přijali a budeme se mu věnovat. Ozveme se vám touto cestou, jakmile budeme mít další informace.\n\nS pozdravem\ntým {{nazev_aplikace}}",
  },
  {
    slug: "prijeti-podnetu", lang: "sk", title: "Prijatie podnetu",
    body: "Dobrý deň,\nďakujeme za vašu správu (ticket č. {{cislo_ticketu}}). Podnet sme prijali a budeme sa mu venovať. Ozveme sa vám touto cestou, keď budeme mať ďalšie informácie.\n\nS pozdravom\ntím {{nazev_aplikace}}",
  },
  {
    slug: "prosba-o-upresneni", lang: "cs", title: "Prosba o upřesnění",
    body: "Dobrý den,\nděkujeme za vaši zprávu (ticket č. {{cislo_ticketu}}). Abychom mohli věc správně posoudit, prosíme o upřesnění: co přesně se stalo, na jakém zařízení a v které části aplikace? Prosíme, neposílejte osobní údaje dítěte ani žádné dokumenty — stačí obecný popis situace.\n\nS pozdravem\ntým {{nazev_aplikace}}",
  },
  {
    slug: "prosba-o-upresneni", lang: "sk", title: "Prosba o upresnenie",
    body: "Dobrý deň,\nďakujeme za vašu správu (ticket č. {{cislo_ticketu}}). Aby sme mohli vec správne posúdiť, prosíme o upresnenie: čo presne sa stalo, na akom zariadení a v ktorej časti aplikácie? Prosíme, neposielajte osobné údaje dieťaťa ani žiadne dokumenty — stačí všeobecný opis situácie.\n\nS pozdravom\ntím {{nazev_aplikace}}",
  },
  {
    slug: "vyreseno", lang: "cs", title: "Vyřešeno",
    body: "Dobrý den,\nvaši zprávu (ticket č. {{cislo_ticketu}}) jsme vyřídili. Pokud by se potíž opakovala nebo jste potřebovali cokoli dalšího, napište nám prosím znovu přes podporu v aplikaci.\n\nDěkujeme za trpělivost a zpětnou vazbu.\nS pozdravem\ntým {{nazev_aplikace}}",
  },
  {
    slug: "vyreseno", lang: "sk", title: "Vyriešené",
    body: "Dobrý deň,\nvašu správu (ticket č. {{cislo_ticketu}}) sme vybavili. Ak by sa ťažkosť opakovala alebo by ste potrebovali čokoľvek ďalšie, napíšte nám prosím znova cez podporu v aplikácii.\n\nĎakujeme za trpezlivosť a spätnú väzbu.\nS pozdravom\ntím {{nazev_aplikace}}",
  },
  {
    slug: "odborna-revize-ceka", lang: "cs", title: "Odborná revize čeká",
    body: "Dobrý den,\nděkujeme za vaši zprávu (ticket č. {{cislo_ticketu}}). Váš podnět se týká obsahu, který před použitím musí posoudit odborná revize, a ta zatím neproběhla. Proto vám teď nemůžeme dát závaznou odpověď ani nic slíbit. Podnět evidujeme a ozveme se, jakmile bude revize hotová.\n\nS pozdravem\ntým {{nazev_aplikace}}",
  },
  {
    slug: "odborna-revize-ceka", lang: "sk", title: "Odborná revízia čaká",
    body: "Dobrý deň,\nďakujeme za vašu správu (ticket č. {{cislo_ticketu}}). Váš podnet sa týka obsahu, ktorý pred použitím musí posúdiť odborná revízia, a tá zatiaľ neprebehla. Preto vám teraz nemôžeme dať záväznú odpoveď ani nič sľúbiť. Podnet evidujeme a ozveme sa, keď bude revízia hotová.\n\nS pozdravom\ntím {{nazev_aplikace}}",
  },
];

export function createTicketTemplateTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ticket_reply_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL,
      lang TEXT NOT NULL CHECK (lang IN ('cs','sk')),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL DEFAULT 'seed',
      updated_by TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_templates_slug_lang
      ON ticket_reply_templates(slug, lang);
    CREATE INDEX IF NOT EXISTS idx_ticket_templates_active
      ON ticket_reply_templates(active, lang, slug);
  `);
  const seed = db.prepare(
    `INSERT OR IGNORE INTO ticket_reply_templates (slug, lang, title, body, created_by)
     VALUES (?, ?, ?, ?, 'seed')`,
  );
  for (const t of DEFAULT_TICKET_TEMPLATES) seed.run(t.slug, t.lang, t.title, t.body);
}

function templateView(r) {
  return {
    id: r.id, slug: r.slug, lang: r.lang, title: r.title, body: r.body,
    active: r.active === 1, createdAt: r.createdAt, updatedAt: r.updatedAt,
  };
}
const COLUMNS =
  "id, slug, lang, title, body, active, created_at AS createdAt, updated_at AS updatedAt";

/** Aktivní šablony pro použití; správce (manage) vidí i archivované. */
export function listTicketTemplates(db, { includeArchived = false } = {}) {
  const rows = db.prepare(
    `SELECT ${COLUMNS} FROM ticket_reply_templates
      ${includeArchived ? "" : "WHERE active = 1"}
      ORDER BY lang, slug`,
  ).all();
  return rows.map(templateView);
}

export function getTicketTemplate(db, id) {
  const row = db.prepare(
    `SELECT ${COLUMNS} FROM ticket_reply_templates WHERE id = ?`,
  ).get(id);
  return row ? templateView(row) : null;
}

/**
 * Validace šablony: jazyk, slug, délky, žádné osobní údaje,
 * placeholdery jen z allowlistu. Vrací { value } nebo { error }.
 */
export function validateTicketTemplate(input, { partial = false } = {}) {
  const fail = (code, error) => ({ error: { status: 400, code, error } });
  const value = {};
  if (!partial || input?.lang !== undefined) {
    if (!TEMPLATE_LANGS.includes(input?.lang)) {
      return fail("invalid_template_lang", "Jazyk šablony musí být cs nebo sk.");
    }
    value.lang = input.lang;
  }
  if (!partial || input?.slug !== undefined) {
    const slug = typeof input?.slug === "string" ? input.slug.trim() : "";
    if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(slug)) {
      return fail("invalid_template_slug",
        "Kód šablony smí obsahovat jen malá písmena bez diakritiky, číslice a pomlčky (2–64 znaků).");
    }
    value.slug = slug;
  }
  if (!partial || input?.title !== undefined) {
    const title = typeof input?.title === "string" ? input.title.trim() : "";
    if (title.length < 2 || title.length > TEMPLATE_MAX_TITLE_CHARS) {
      return fail("invalid_template_title",
        `Název šablony musí mít 2–${TEMPLATE_MAX_TITLE_CHARS} znaků.`);
    }
    if (detectPersonalData(title)) {
      return { error: { status: 422, code: "personal_data_detected",
        error: "Název šablony vypadá, že obsahuje osobní údaj. Šablony nesmí obsahovat osobní údaje." } };
    }
    value.title = title;
  }
  if (!partial || input?.body !== undefined) {
    const body = typeof input?.body === "string" ? input.body.trim() : "";
    if (body.length < 10 || body.length > TEMPLATE_MAX_BODY_CHARS) {
      return fail("invalid_template_body",
        `Text šablony musí mít 10–${TEMPLATE_MAX_BODY_CHARS} znaků.`);
    }
    if (detectPersonalData(body)) {
      return { error: { status: 422, code: "personal_data_detected",
        error: "Text šablony vypadá, že obsahuje osobní údaj (e-mail, telefon nebo rodné číslo). Šablony nesmí obsahovat osobní údaje — použijte jen obecné placeholdery." } };
    }
    for (const m of body.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) {
      if (!TEMPLATE_PLACEHOLDERS.includes(m[1])) {
        return fail("invalid_template_placeholder",
          `Nepovolený placeholder {{${m[1]}}}. Povolené jsou jen obecné: ${TEMPLATE_PLACEHOLDERS.map((p) => `{{${p}}}`).join(", ")}.`);
      }
    }
    value.body = body;
  }
  return { value };
}

export function createTicketTemplate(db, input, actor) {
  const { value, error } = validateTicketTemplate(input);
  if (error) return { error };
  const existing = db.prepare(
    "SELECT id FROM ticket_reply_templates WHERE slug = ? AND lang = ?",
  ).get(value.slug, value.lang);
  if (existing) {
    return { error: { status: 409, code: "template_exists",
      error: "Šablona s tímto kódem a jazykem už existuje (možná je archivovaná — obnovte ji, nebo zvolte jiný kód)." } };
  }
  const info = db.prepare(
    `INSERT INTO ticket_reply_templates (slug, lang, title, body, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(value.slug, value.lang, value.title, value.body, actor, actor);
  return { template: getTicketTemplate(db, Number(info.lastInsertRowid)) };
}

export function updateTicketTemplate(db, id, input, actor) {
  const current = getTicketTemplate(db, id);
  if (!current) {
    return { error: { status: 404, code: "template_not_found", error: "Šablona nenalezena." } };
  }
  const { value, error } = validateTicketTemplate(input, { partial: true });
  if (error) return { error };
  if (!Object.keys(value).length) {
    return { error: { status: 400, code: "nothing_to_update", error: "Není co upravit." } };
  }
  const slug = value.slug ?? current.slug;
  const lang = value.lang ?? current.lang;
  const clash = db.prepare(
    "SELECT id FROM ticket_reply_templates WHERE slug = ? AND lang = ? AND id != ?",
  ).get(slug, lang, id);
  if (clash) {
    return { error: { status: 409, code: "template_exists",
      error: "Šablona s tímto kódem a jazykem už existuje." } };
  }
  db.prepare(
    `UPDATE ticket_reply_templates
        SET slug = ?, lang = ?, title = ?, body = ?, updated_by = ?,
            updated_at = datetime('now')
      WHERE id = ?`,
  ).run(slug, lang, value.title ?? current.title, value.body ?? current.body, actor, id);
  return { template: getTicketTemplate(db, id) };
}

/** Archivace/obnovení místo mazání (auditní stopa zůstává). */
export function setTicketTemplateActive(db, id, active, actor) {
  const current = getTicketTemplate(db, id);
  if (!current) {
    return { error: { status: 404, code: "template_not_found", error: "Šablona nenalezena." } };
  }
  db.prepare(
    `UPDATE ticket_reply_templates SET active = ?, updated_by = ?,
            updated_at = datetime('now') WHERE id = ?`,
  ).run(active ? 1 : 0, actor, id);
  return { template: getTicketTemplate(db, id) };
}

/**
 * Dosazení obecných placeholderů při vložení do odpovědi.
 * Žádné osobní údaje: jen číslo ticketu a název aplikace.
 */
export function renderTicketTemplate(body, { ticketId, appName = "Bezpečně se Samem" } = {}) {
  return String(body)
    .replaceAll("{{cislo_ticketu}}", ticketId == null ? "" : String(ticketId))
    .replaceAll("{{nazev_aplikace}}", appName);
}
