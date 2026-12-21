/**
 * Editovatelnost statického webu z administrace (15. 12. 2026).
 *
 * Každý prvek statických stránek prezentace (CZ+SK vč. tisk/)
 * je blok v tabulce web_blocks: registr generuje
 * scripts/generate-web-blocks.mjs ze statického HTML do
 * server/webBlocksRegistry.mjs a seed při startu je idempotentní
 * (INSERT OR IGNORE podle stabilního klíče
 * page:lang:selector:occurrence). Publikovaná hodnota se na
 * statické stránce aplikuje v prohlížeči podle selektoru;
 * veřejný endpoint vrací jen hodnoty lišící se od výchozího
 * statického textu, takže bez úprav web běží beze změny.
 *
 * Oprávnění (sjednocená administrace, web/app zvlášť):
 * - čtení v administraci: content.read + (web.content.write
 *   nebo web.content.publish),
 * - koncept (draft): web.content.write,
 * - publikace/zamítnutí/archivace/vrácení revize:
 *   web.content.publish, autor konceptu si vlastní nepublikuje,
 * - app.* oprávnění sem nepatří a nic tu neotevírají.
 *
 * Právní stránky (podminky, ochrana-osobnich-udaju, cookies,
 * provozovatel, e-smlouva-dobrovolnika) mají legal=1: editace
 * i publikace jen role admin, povinné potvrzení varování
 * legalAck=true a aktuální termsVersion (TERMS_VERSION);
 * verze se ukládá k bloku i do revize. Adresa provozovatele
 * chráněná před boty (data-a) v registru ani v DB není.
 *
 * Hodnoty: textové bloky prostý text (bez HTML), odkazy/tlačítka
 * JSON {text, href?}, obrázky JSON {src, alt}, atributové bloky
 * JSON {attr, value} (placeholder, aria-label, title, meta
 * content, href ikony/manifestu/canonical/alternate a odkazu jen
 * s obrázkem, src audia/videa, poster) a vlastní text kontejneru
 * JSON {text, scope:"own"}. Tvar (shape: text|link|image|attr|
 * ownText) se odvozuje z výchozí hodnoty a je autoritativní —
 * kind (nav/footer/legal…) je jen kontext pro filtrování, nikdy
 * neurčuje, jak se hodnota aplikuje. Stránka se normalizuje
 * (index.html, /index, sk/index při lang=sk → index; occurrence
 * v registru je 1-based). Audit (logAdminAction v server.mjs)
 * nikdy neobsahuje hodnoty bloků, jen klíč/druh/stav.
 *
 * Layout stránky (vlastní Puck-style editor, schéma 15):
 * dokument {version:1, items:[...]} v web_page_layouts
 * (koncept + publikovaná verze) a web_page_layout_revisions.
 * Item je buď {type:"block", key} — existující blok téže
 * lang/page, bez duplicit —, nebo {type:"custom", id:"c-…",
 * component, props} s komponentami heading/text/button/
 * image/card/divider/spacer. Props jsou prostý text bez
 * HTML, URL jen https/relativní (button navíc mailto/tel).
 * Oprávnění a právní brána jako u bloků: čtení content.read
 * + web.content.write/publish, koncept web.content.write,
 * publikace/vrácení revize web.content.publish a nikdy autor
 * konceptu/revize; právní stránka (stránka s legal bloky)
 * jen admin + legalAck + aktuální termsVersion. Veřejně se
 * vrací jen publikovaný dokument, jinak null.
 */
import { TERMS_VERSION } from "./auth.mjs";
import { WEB_BLOCK_REGISTRY } from "./webBlocksRegistry.mjs";

export const WEB_BLOCK_KINDS = ["text", "link", "image", "nav", "footer", "legal"];
export const WEB_BLOCK_STATUSES = ["default", "draft", "published", "archived"];
export const WEB_BLOCK_LANGS = ["cs", "sk"];
export const WEB_BLOCK_SHAPES = ["text", "link", "image", "attr", "ownText"];
/** Atributy editovatelné přes tvar attr (whitelist, nic jiného). */
export const WEB_BLOCK_ATTRS = [
  "placeholder", "aria-label", "title", "content", "href", "src",
  "poster", "alt", "value",
];
export { TERMS_VERSION };

/**
 * Normalizace stránky na tvar registru (bez přípony):
 * "index.html", "/index", "./kontakt.htm", "tisk/sam-x.html" a
 * při lang=sk i "sk/index.html" → "index" / "kontakt" /
 * "tisk/sam-x". Prázdná cesta je domovská stránka "index".
 * Neplatný vstup vrací null.
 */
export function normalizeWebBlockPage(page, lang = null) {
  if (typeof page !== "string") return null;
  let p = page.trim().split(/[?#]/)[0];
  try { p = decodeURIComponent(p); } catch { /* nech původní */ }
  p = p.replace(/^\/+/, "").replace(/^\.\//, "").replace(/\/+$/, "");
  if (lang === "sk" && (p === "sk" || p.startsWith("sk/"))) {
    p = p.slice(2).replace(/^\/+/, "");
  }
  p = p.replace(/\.html?$/i, "");
  if (p === "") return "index";
  if (p.includes("..") || p.includes("\\") || /\s/.test(p)) return null;
  return p;
}

export function createWebBlockTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS web_blocks (
      key TEXT PRIMARY KEY,
      lang TEXT NOT NULL CHECK (lang IN ('cs','sk')),
      page TEXT NOT NULL,
      section TEXT NOT NULL DEFAULT 'obsah',
      kind TEXT NOT NULL
        CHECK (kind IN ('text','link','image','nav','footer','legal')),
      label TEXT NOT NULL DEFAULT '',
      selector TEXT NOT NULL,
      occurrence INTEGER NOT NULL DEFAULT 1,
      default_value TEXT NOT NULL,
      draft_value TEXT,
      published_value TEXT,
      status TEXT NOT NULL DEFAULT 'default'
        CHECK (status IN ('default','draft','published','archived')),
      legal INTEGER NOT NULL DEFAULT 0,
      terms_version TEXT,
      draft_by TEXT,
      draft_author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      published_by TEXT,
      published_at TEXT,
      decision_reason TEXT,
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_web_blocks_page
      ON web_blocks(lang, page, status);
    CREATE INDEX IF NOT EXISTS idx_web_blocks_kind
      ON web_blocks(kind, status);
    CREATE TABLE IF NOT EXISTS web_block_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      block_key TEXT NOT NULL REFERENCES web_blocks(key) ON DELETE CASCADE,
      action TEXT NOT NULL
        CHECK (action IN ('draft','publish','reject','archive','revert')),
      value TEXT,
      draft_value TEXT,
      published_value TEXT,
      status TEXT NOT NULL,
      actor TEXT NOT NULL,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL,
      reason TEXT,
      legal_ack INTEGER NOT NULL DEFAULT 0,
      terms_version TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_web_block_revisions_block
      ON web_block_revisions(block_key, id);
    CREATE TABLE IF NOT EXISTS web_page_layouts (
      lang TEXT NOT NULL CHECK (lang IN ('cs','sk')),
      page TEXT NOT NULL,
      draft_layout TEXT,
      published_layout TEXT,
      status TEXT NOT NULL DEFAULT 'default'
        CHECK (status IN ('default','draft','published')),
      legal INTEGER NOT NULL DEFAULT 0,
      terms_version TEXT,
      draft_by TEXT,
      draft_author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      published_by TEXT,
      published_at TEXT,
      updated_by TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (lang, page)
    );
    CREATE TABLE IF NOT EXISTS web_page_layout_revisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lang TEXT NOT NULL CHECK (lang IN ('cs','sk')),
      page TEXT NOT NULL,
      action TEXT NOT NULL
        CHECK (action IN ('draft','publish','revert')),
      layout TEXT,
      draft_layout TEXT,
      published_layout TEXT,
      status TEXT NOT NULL,
      actor TEXT NOT NULL,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT NOT NULL,
      reason TEXT,
      legal_ack INTEGER NOT NULL DEFAULT 0,
      terms_version TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_web_page_layout_revisions_page
      ON web_page_layout_revisions(lang, page, id);
  `);
}

function storedValue(value) {
  return typeof value === "string" ? value : JSON.stringify(value);
}

/**
 * Idempotentní seed registru (INSERT OR IGNORE): nové bloky
 * přibudou, existující (vč. konceptů a publikovaných hodnot)
 * se nepřepíšou. Změna výchozího textu v HTML pod stejným
 * klíčem se proto sama nepromítne — vědomá volba, ať seed
 * nikdy nepřepíše práci editorů; nový text se nasadí jako
 * nový statický web a případný rozdíl řeší publikovaná hodnota.
 */
export function seedWebBlocks(db, registry = WEB_BLOCK_REGISTRY) {
  const insert = db.prepare(
    `INSERT OR IGNORE INTO web_blocks
       (key, lang, page, section, kind, label, selector, occurrence,
        default_value, status, legal)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'default', ?)`,
  );
  let inserted = 0;
  db.exec("BEGIN");
  try {
    for (const b of registry) {
      inserted += Number(insert.run(
        b.key, b.lang, b.page, b.section, b.kind, b.label, b.selector,
        b.occurrence, storedValue(b.defaultValue), b.legal ? 1 : 0,
      ).changes);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return { inserted, total: registry.length };
}

/**
 * Tvar hodnoty bloku podle výchozí hodnoty:
 * text | link | image | attr | ownText. Autoritativní pro
 * editaci i aplikaci; kind (nav/footer/legal) tvar neurčuje.
 */
export function webBlockShape(defaultStored) {
  try {
    const parsed = JSON.parse(defaultStored);
    if (parsed && typeof parsed === "object") {
      if (typeof parsed.attr === "string" && typeof parsed.value === "string") {
        return "attr";
      }
      if (parsed.scope === "own" && typeof parsed.text === "string") {
        return "ownText";
      }
      if (typeof parsed.src === "string") return "image";
      if (typeof parsed.text === "string") return "link";
    }
  } catch { /* prostý text */ }
  return "text";
}

function parseStored(stored) {
  if (stored === null || stored === undefined) return null;
  try {
    const parsed = JSON.parse(stored);
    return parsed && typeof parsed === "object" ? parsed : stored;
  } catch {
    return stored;
  }
}

const BLOCK_SELECT = `SELECT key, lang, page, section, kind, label, selector,
  occurrence, default_value AS defaultValue, draft_value AS draftValue,
  published_value AS publishedValue, status, legal,
  terms_version AS termsVersion, draft_by AS draftBy,
  draft_author_id AS draftAuthorId, published_by AS publishedBy,
  published_at AS publishedAt, decision_reason AS decisionReason,
  updated_by AS updatedBy, updated_at AS updatedAt, created_at AS createdAt
  FROM web_blocks`;

function blockView(row) {
  if (!row) return null;
  return {
    id: row.key,
    key: row.key,
    lang: row.lang,
    page: row.page,
    section: row.section,
    kind: row.kind,
    shape: webBlockShape(row.defaultValue),
    label: row.label,
    selector: row.selector,
    occurrence: row.occurrence,
    defaultValue: parseStored(row.defaultValue),
    draftValue: parseStored(row.draftValue),
    publishedValue: parseStored(row.publishedValue),
    status: row.status,
    legal: row.legal === 1,
    termsVersion: row.termsVersion ?? null,
    draftBy: row.draftBy ?? null,
    draftAuthorId: row.draftAuthorId ?? null,
    publishedBy: row.publishedBy ?? null,
    publishedAt: row.publishedAt ?? null,
    decisionReason: row.decisionReason ?? null,
    updatedBy: row.updatedBy ?? null,
    updatedAt: row.updatedAt,
    createdAt: row.createdAt,
  };
}

export function getWebBlock(db, key) {
  if (typeof key !== "string" || !key) return null;
  return blockView(db.prepare(`${BLOCK_SELECT} WHERE key = ?`).get(key) ?? null);
}

function rawBlock(db, key) {
  if (typeof key !== "string" || !key) return null;
  return db.prepare(`${BLOCK_SELECT} WHERE key = ?`).get(key) ?? null;
}

/**
 * Veřejné publikované hodnoty lišící se od výchozího statického
 * textu. Koncepty, zamítnuté ani archivované se ven nedostanou.
 */
export function listPublicWebBlocks(db, { lang = null, page = null } = {}) {
  const where = ["published_value IS NOT NULL", "published_value <> default_value",
    "status <> 'archived'"];
  const params = [];
  if (lang) { where.push("lang = ?"); params.push(lang); }
  if (page !== null && page !== undefined && page !== "") {
    const normalized = normalizeWebBlockPage(page, lang);
    if (normalized === null) return [];
    where.push("page = ?");
    params.push(normalized);
  }
  const rows = db.prepare(
    `${BLOCK_SELECT} WHERE ${where.join(" AND ")} ORDER BY page, lang, rowid`,
  ).all(...params);
  return rows.map((row) => {
    const shape = webBlockShape(row.defaultValue);
    return {
      key: row.key,
      lang: row.lang,
      page: row.page,
      section: row.section,
      kind: row.kind,
      // shape je autoritativní; type je jeho alias pro starší klienty.
      shape,
      type: shape,
      selector: row.selector,
      // 1-based: první shoda selektoru má occurrence 1.
      occurrence: row.occurrence,
      value: parseStored(row.publishedValue),
    };
  });
}

/** Seznam pro administraci s filtry a stránkováním + fasety. */
export function listAdminWebBlocks(db, filters = {}) {
  const where = [];
  const params = [];
  if (WEB_BLOCK_LANGS.includes(filters.lang)) { where.push("lang = ?"); params.push(filters.lang); }
  if (typeof filters.page === "string" && filters.page) {
    const normalized = normalizeWebBlockPage(filters.page, filters.lang);
    where.push("page = ?");
    params.push(normalized ?? "\0invalid-page");
  }
  if (typeof filters.section === "string" && filters.section) { where.push("section = ?"); params.push(filters.section); }
  if (WEB_BLOCK_KINDS.includes(filters.kind)) { where.push("kind = ?"); params.push(filters.kind); }
  if (WEB_BLOCK_STATUSES.includes(filters.status)) { where.push("status = ?"); params.push(filters.status); }
  if (filters.legal === true || filters.legal === "1" || filters.legal === "true") {
    where.push("legal = 1");
  }
  if (typeof filters.q === "string" && filters.q.trim()) {
    where.push("(label LIKE ? OR key LIKE ? OR default_value LIKE ? OR draft_value LIKE ?)");
    const like = `%${filters.q.trim().slice(0, 120)}%`;
    params.push(like, like, like, like);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = Number(
    db.prepare(`SELECT COUNT(*) AS n FROM web_blocks ${whereSql}`).get(...params).n,
  );
  const limit = Math.min(1000, Math.max(1, Number(filters.limit) || 200));
  const offset = Math.max(0, Number(filters.offset) || 0);
  const rows = db.prepare(
    `${BLOCK_SELECT} ${whereSql} ORDER BY page, lang, rowid LIMIT ? OFFSET ?`,
  ).all(...params, limit, offset);
  const pages = db.prepare(
    `SELECT lang, page, COUNT(*) AS blocks,
            SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS drafts,
            SUM(legal) AS legalBlocks
       FROM web_blocks GROUP BY lang, page ORDER BY page, lang`,
  ).all();
  const sections = db.prepare(
    "SELECT DISTINCT section FROM web_blocks ORDER BY section",
  ).all().map((r) => r.section);
  return { blocks: rows.map(blockView), total, limit, offset, pages, sections };
}

// ── Validace hodnot ──────────────────────────────────────────

const err = (status, code, error) => ({ error: { status, code, error } });

function cleanText(value, max) {
  if (typeof value !== "string") return null;
  const text = value.replace(/\0/g, "").trim();
  if (!text || text.length > max) return null;
  // Prostý text, nikdy HTML (frontend nastavuje textContent,
  // ale hodnota nesmí nést značky ani skripty).
  if (/<\s*\/?\s*[a-z!]/i.test(text)) return null;
  return text;
}

function cleanUrl(value, { schemes }) {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url || url.length > 2000 || /[\s<>"'`\0]/.test(url)) return null;
  if (url.startsWith("//")) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase();
  if (scheme) return schemes.includes(scheme) ? url : null;
  // Relativní cesta / fragment / absolutní cesta na stejném webu.
  return url;
}

/**
 * Ověří a normalizuje hodnotu podle tvaru bloku.
 * Vrací { stored } (řetězec do DB) nebo { error }.
 * defaultStored/selector (nepovinné) vážou attr blok na jeho
 * výchozí atribut a prvek: editor nemůže změnit, který atribut
 * se edituje, ani použít mailto:/tel: mimo odkaz <a>.
 */
export function validateWebBlockValue(shape, value, defaultStored = null, selector = "") {
  if (shape === "text" || shape === "ownText") {
    const raw = typeof value === "string" ? value : value?.text;
    const text = cleanText(raw, 20000);
    if (text === null) {
      return err(400, "invalid_web_block_value",
        "Text bloku musí být prostý text bez HTML, 1–20000 znaků.");
    }
    return shape === "ownText"
      ? { stored: JSON.stringify({ text, scope: "own" }) }
      : { stored: text };
  }
  let obj = value;
  if (typeof value === "string") {
    try { obj = JSON.parse(value); } catch { obj = null; }
  }
  if (!obj || typeof obj !== "object") {
    return err(400, "invalid_web_block_value",
      shape === "image"
        ? "Obrázek musí být objekt {src, alt}."
        : shape === "attr"
          ? "Atribut musí být objekt {attr, value}."
          : "Odkaz musí být objekt {text, href}.");
  }
  if (shape === "attr") {
    const attr = typeof obj.attr === "string" ? obj.attr.trim().toLowerCase() : "";
    if (!WEB_BLOCK_ATTRS.includes(attr)) {
      return err(400, "invalid_web_block_value",
        `Atribut musí být jeden z: ${WEB_BLOCK_ATTRS.join(", ")}.`);
    }
    const fallback = parseStored(defaultStored);
    if (fallback && typeof fallback === "object" &&
        typeof fallback.attr === "string" && fallback.attr !== attr) {
      return err(400, "invalid_web_block_value",
        `Tento blok edituje atribut ${fallback.attr}, ne ${attr}.`);
    }
    const rawValue = typeof obj.value === "string" ? obj.value : obj.text;
    // Poslední segment selektoru určuje prvek (a/link/meta/…).
    const lastSegment = String(selector).split(">").pop()?.trim() ?? "";
    const tag = /^([a-z][a-z0-9]*)/i.exec(lastSegment)?.[1]?.toLowerCase() ?? "";
    if (attr === "href" || attr === "src" || attr === "poster") {
      const schemes = attr === "href" && tag === "a"
        ? ["https", "http", "mailto", "tel"]
        : ["https", "http"];
      const url = cleanUrl(rawValue, { schemes });
      if (url === null) {
        return err(400, "invalid_web_block_value",
          `Atribut ${attr} musí být relativní cesta nebo ${schemes.join("/")} URL.`);
      }
      return { stored: JSON.stringify({ attr, value: url }) };
    }
    if (attr === "value" && tag !== "input") {
      return err(400, "invalid_web_block_value",
        "Atribut value lze editovat jen u tlačítkového inputu.");
    }
    const max = attr === "content" ? 2000 : attr === "alt" ? 500 : 300;
    if (attr === "alt" && rawValue === "") {
      return { stored: JSON.stringify({ attr, value: "" }) };
    }
    const text = cleanText(rawValue, max);
    if (text === null) {
      return err(400, "invalid_web_block_value",
        `Atribut ${attr} musí být prostý text bez HTML, 1–${max} znaků.`);
    }
    // Meta content s URL (og:image, og:url, twitter:image) nesmí
    // nést javascript:/data: apod.; běžný text content projde.
    if (attr === "content" && /(?:og:image|og:url|twitter:image)/.test(String(selector))) {
      const url = cleanUrl(text, { schemes: ["https", "http"] });
      if (url === null) {
        return err(400, "invalid_web_block_value",
          "Meta content s URL musí být relativní cesta nebo https/http URL.");
      }
      return { stored: JSON.stringify({ attr, value: url }) };
    }
    if (attr === "content" && /^[a-z][a-z0-9+.-]*:/i.test(text) &&
        !/^https?:/i.test(text)) {
      return err(400, "invalid_web_block_value",
        "Meta content nesmí začínat jiným schématem než http/https.");
    }
    return { stored: JSON.stringify({ attr, value: text }) };
  }
  if (shape === "image") {
    const src = cleanUrl(obj.src, { schemes: ["https"] });
    const alt = typeof obj.alt === "string" ? obj.alt.replace(/\0/g, "").trim() : "";
    if (src === null || alt.length > 500 || /<\s*\/?\s*[a-z!]/i.test(alt)) {
      return err(400, "invalid_web_block_value",
        "Obrázek: src musí být relativní cesta nebo https URL, alt nejvýš 500 znaků bez HTML.");
    }
    return { stored: JSON.stringify({ src, alt }) };
  }
  // link (odkaz i tlačítko; tlačítko href nemá)
  const text = cleanText(obj.text, 1000);
  if (text === null) {
    return err(400, "invalid_web_block_value",
      "Text odkazu musí být prostý text bez HTML, 1–1000 znaků.");
  }
  if (obj.href === undefined || obj.href === null || obj.href === "") {
    return { stored: JSON.stringify({ text }) };
  }
  const href = cleanUrl(obj.href, { schemes: ["https", "http", "mailto", "tel"] });
  if (href === null) {
    return err(400, "invalid_web_block_value",
      "Href musí být relativní cesta, fragment, https/http, mailto: nebo tel: URL.");
  }
  return { stored: JSON.stringify({ text, href }) };
}

// ── Oprávnění a právní brána ─────────────────────────────────

function canWrite(viewer) {
  return viewer?.permissions?.includes("web.content.write") === true;
}
function canPublish(viewer) {
  return viewer?.permissions?.includes("web.content.publish") === true;
}

/**
 * Právní blok: jen role admin; u editace/publikace/archivace/
 * vrácení povinné legalAck=true a aktuální termsVersion.
 */
function legalGuard(block, viewer, { legalAck, termsVersion } = {}, needAck = true) {
  if (!block.legal) return null;
  if (viewer?.role !== "admin") {
    return err(403, "legal_admin_only",
      "Právní texty smí upravovat a publikovat jen administrátor.");
  }
  if (needAck && legalAck !== true) {
    return err(400, "legal_ack_required",
      "Právní text: potvrďte varování (legalAck=true), že změna může mít právní důsledky a vyžaduje odbornou revizi.");
  }
  if (needAck && termsVersion !== TERMS_VERSION) {
    return err(400, "legal_terms_version_required",
      `Právní text: pošlete aktuální termsVersion (${TERMS_VERSION}).`);
  }
  return null;
}

function snapshotRevision(db, block, action, viewer, { value, reason = null, legalAck = false, termsVersion = null }) {
  const row = rawBlock(db, block.key);
  db.prepare(
    `INSERT INTO web_block_revisions
       (block_key, action, value, draft_value, published_value, status,
        actor, actor_id, actor_role, reason, legal_ack, terms_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    block.key, action, value ?? null, row.draftValue, row.publishedValue,
    row.status, viewer.actor, viewer.userId ?? null, viewer.role,
    reason, legalAck ? 1 : 0, termsVersion,
  );
}

function loadBlock(db, key) {
  const row = rawBlock(db, key);
  if (!row) return { error: err(404, "web_block_not_found", "Blok webu nenalezen.").error };
  return { row, block: blockView(row) };
}

/** Uloží koncept bloku (web.content.write; právní jen admin). */
export function saveWebBlockDraft(db, key, value, viewer, opts = {}) {
  if (!canWrite(viewer)) {
    return err(403, "permission_denied", "Na psaní obsahu webu nemáte oprávnění (web.content.write).");
  }
  const { row, block, error } = loadBlock(db, key);
  if (error) return { error };
  const legalError = legalGuard(block, viewer, opts);
  if (legalError) return legalError;
  const checked = validateWebBlockValue(
    webBlockShape(row.defaultValue), value, row.defaultValue, row.selector);
  if (checked.error) return checked;
  db.prepare(
    `UPDATE web_blocks
        SET draft_value = ?, status = 'draft', draft_by = ?,
            draft_author_id = ?, decision_reason = NULL,
            terms_version = CASE WHEN legal = 1 THEN ? ELSE terms_version END,
            updated_by = ?, updated_at = datetime('now')
      WHERE key = ?`,
  ).run(checked.stored, viewer.actor, viewer.userId ?? null,
    opts.termsVersion ?? null, viewer.actor, key);
  snapshotRevision(db, block, "draft", viewer, {
    value: checked.stored,
    legalAck: opts.legalAck === true,
    termsVersion: block.legal ? opts.termsVersion : null,
  });
  return { block: getWebBlock(db, key) };
}

function isSelfAction(viewer, actor, actorId) {
  if (actor && viewer.actor && actor === viewer.actor) return true;
  return actorId !== null && actorId !== undefined &&
    viewer.userId !== null && viewer.userId !== undefined &&
    Number(actorId) === Number(viewer.userId);
}

/** Publikuje koncept (web.content.publish; nikdy autor konceptu). */
export function publishWebBlock(db, key, viewer, opts = {}) {
  if (!canPublish(viewer)) {
    return err(403, "permission_denied", "Na publikaci obsahu webu nemáte oprávnění (web.content.publish).");
  }
  const { row, block, error } = loadBlock(db, key);
  if (error) return { error };
  const legalError = legalGuard(block, viewer, opts);
  if (legalError) return legalError;
  if (row.draftValue === null) {
    return err(409, "web_block_no_draft", "Blok nemá koncept k publikaci.");
  }
  if (isSelfAction(viewer, row.draftBy, row.draftAuthorId)) {
    return err(403, "self_web_block_publish",
      "Vlastní koncept si publikovat nemůžete; publikuje jiný editor/admin.");
  }
  const value = row.draftValue;
  db.prepare(
    `UPDATE web_blocks
        SET published_value = ?, draft_value = NULL, status = 'published',
            draft_by = NULL, draft_author_id = NULL, decision_reason = NULL,
            published_by = ?, published_at = datetime('now'),
            terms_version = CASE WHEN legal = 1 THEN ? ELSE terms_version END,
            updated_by = ?, updated_at = datetime('now')
      WHERE key = ?`,
  ).run(value, viewer.actor, opts.termsVersion ?? null, viewer.actor, key);
  snapshotRevision(db, block, "publish", viewer, {
    value, legalAck: opts.legalAck === true,
    termsVersion: block.legal ? opts.termsVersion : null,
  });
  return { block: getWebBlock(db, key) };
}

/** Zamítne koncept (publikovaná hodnota zůstává). */
export function rejectWebBlock(db, key, viewer, opts = {}) {
  if (!canPublish(viewer)) {
    return err(403, "permission_denied", "Na zamítnutí konceptu webu nemáte oprávnění (web.content.publish).");
  }
  const { row, block, error } = loadBlock(db, key);
  if (error) return { error };
  // Zamítnutí právního konceptu: jen admin, potvrzení netřeba
  // (bezpečný směr — text se na web nedostane).
  const legalError = legalGuard(block, viewer, opts, false);
  if (legalError) return legalError;
  if (row.draftValue === null) {
    return err(409, "web_block_no_draft", "Blok nemá koncept k zamítnutí.");
  }
  const reason = typeof opts.reason === "string"
    ? opts.reason.trim().slice(0, 500) || null : null;
  db.prepare(
    `UPDATE web_blocks
        SET draft_value = NULL, draft_by = NULL, draft_author_id = NULL,
            status = CASE WHEN published_value IS NOT NULL THEN 'published' ELSE 'default' END,
            decision_reason = ?, updated_by = ?, updated_at = datetime('now')
      WHERE key = ?`,
  ).run(reason, viewer.actor, key);
  snapshotRevision(db, block, "reject", viewer, { value: null, reason });
  return { block: getWebBlock(db, key) };
}

/**
 * Archivace = stažení publikované hodnoty (veřejně platí zase
 * statický výchozí text) a zahození konceptu.
 */
export function archiveWebBlock(db, key, viewer, opts = {}) {
  if (!canPublish(viewer)) {
    return err(403, "permission_denied", "Na archivaci bloku webu nemáte oprávnění (web.content.publish).");
  }
  const { row, block, error } = loadBlock(db, key);
  if (error) return { error };
  const legalError = legalGuard(block, viewer, opts);
  if (legalError) return legalError;
  if (row.draftValue === null && row.publishedValue === null) {
    return err(409, "web_block_nothing_to_archive",
      "Blok nemá koncept ani publikovanou hodnotu k archivaci.");
  }
  const reason = typeof opts.reason === "string"
    ? opts.reason.trim().slice(0, 500) || null : null;
  db.prepare(
    `UPDATE web_blocks
        SET draft_value = NULL, published_value = NULL, status = 'archived',
            draft_by = NULL, draft_author_id = NULL, decision_reason = ?,
            updated_by = ?, updated_at = datetime('now')
      WHERE key = ?`,
  ).run(reason, viewer.actor, key);
  snapshotRevision(db, block, "archive", viewer, {
    value: null, reason, legalAck: opts.legalAck === true,
    termsVersion: block.legal ? opts.termsVersion : null,
  });
  return { block: getWebBlock(db, key) };
}

/**
 * Vrátí hodnotu z revize jako publikovanou (web.content.publish;
 * autor revize si vlastní hodnotu nevrátí — čtyřoči jako u
 * publikace). Revize reject/archive vrací výchozí statický text.
 * Případný čekající koncept se zahodí.
 */
export function revertWebBlock(db, key, revisionId, viewer, opts = {}) {
  if (!canPublish(viewer)) {
    return err(403, "permission_denied", "Na vrácení revize webu nemáte oprávnění (web.content.publish).");
  }
  const { block, error } = loadBlock(db, key);
  if (error) return { error };
  const legalError = legalGuard(block, viewer, opts);
  if (legalError) return legalError;
  const revision = db.prepare(
    `SELECT id, action, value, actor, actor_id AS actorId
       FROM web_block_revisions WHERE id = ? AND block_key = ?`,
  ).get(Number(revisionId), key);
  if (!revision) {
    return err(404, "web_block_revision_not_found", "Revize bloku nenalezena.");
  }
  if (isSelfAction(viewer, revision.actor, revision.actorId)) {
    return err(403, "self_web_block_publish",
      "Vlastní revizi si vrátit nemůžete; vrací jiný editor/admin.");
  }
  const value = revision.value;
  db.prepare(
    `UPDATE web_blocks
        SET published_value = ?, draft_value = NULL,
            status = CASE WHEN ? IS NOT NULL THEN 'published' ELSE 'default' END,
            draft_by = NULL, draft_author_id = NULL, decision_reason = NULL,
            published_by = ?, published_at = datetime('now'),
            terms_version = CASE WHEN legal = 1 THEN ? ELSE terms_version END,
            updated_by = ?, updated_at = datetime('now')
      WHERE key = ?`,
  ).run(value, value, viewer.actor, opts.termsVersion ?? null, viewer.actor, key);
  snapshotRevision(db, block, "revert", viewer, {
    value, reason: `revision:${revision.id}`,
    legalAck: opts.legalAck === true,
    termsVersion: block.legal ? opts.termsVersion : null,
  });
  return { block: getWebBlock(db, key), revisionId: revision.id };
}

export function listWebBlockRevisions(db, key) {
  if (!rawBlock(db, key)) return null;
  return db.prepare(
    `SELECT id, block_key AS blockKey, action, value,
            draft_value AS draftValue, published_value AS publishedValue,
            status, actor, actor_id AS actorId, actor_role AS actorRole,
            reason, legal_ack AS legalAck, terms_version AS termsVersion,
            created_at AS createdAt
       FROM web_block_revisions WHERE block_key = ?
      ORDER BY id DESC LIMIT 100`,
  ).all(key).map((r) => ({
    ...r,
    value: parseStored(r.value),
    draftValue: parseStored(r.draftValue),
    publishedValue: parseStored(r.publishedValue),
    legalAck: r.legalAck === 1,
  }));
}

/** Náhled bloku: účinná hodnota = koncept ?? publikovaná ?? výchozí. */
export function previewWebBlock(db, key) {
  const block = getWebBlock(db, key);
  if (!block) return null;
  const source = block.draftValue !== null ? "draft"
    : block.publishedValue !== null ? "published" : "default";
  return {
    ...block,
    effectiveValue: block.draftValue ?? block.publishedValue ?? block.defaultValue,
    effectiveSource: source,
  };
}

/** Náhled celé stránky s koncepty (pro overlay editor). */
export function previewWebPage(db, { lang, page }) {
  const normalized = normalizeWebBlockPage(page, lang);
  if (normalized === null) return [];
  const rows = db.prepare(
    `${BLOCK_SELECT} WHERE lang = ? AND page = ? ORDER BY rowid`,
  ).all(lang, normalized);
  return rows.map((row) => {
    const block = blockView(row);
    const source = block.draftValue !== null ? "draft"
      : block.publishedValue !== null ? "published" : "default";
    return {
      ...block,
      effectiveValue: block.draftValue ?? block.publishedValue ?? block.defaultValue,
      effectiveSource: source,
    };
  });
}

// ── Layout stránky (Puck-style editor, schéma 15) ─────────────

export const WEB_LAYOUT_COMPONENTS = [
  "heading", "text", "button", "image", "card", "divider", "spacer",
];
export const WEB_LAYOUT_MAX_ITEMS = 600;
/** Strop serializovaného dokumentu (parser endpointu má 1 MB). */
export const WEB_LAYOUT_MAX_BYTES = 512 * 1024;
const WEB_LAYOUT_CUSTOM_ID = /^c-[a-z0-9-]{4,60}$/;

/**
 * Stránka layoutu: existuje, jen když pro danou lang/page
 * existují bloky v registru. Právní stránka = stránka, která
 * má aspoň jeden legal blok. Vrací { info } nebo { error }.
 */
function resolveWebLayoutPage(db, lang, page) {
  if (!WEB_BLOCK_LANGS.includes(lang) ||
      typeof page !== "string" || !page.trim()) {
    return err(400, "invalid_web_layout_params",
      "Layout vyžaduje lang (cs/sk) a page.");
  }
  const normalized = normalizeWebBlockPage(page.slice(0, 120), lang);
  if (normalized === null) {
    return err(400, "invalid_web_layout_params", "Neplatná stránka layoutu.");
  }
  const row = db.prepare(
    `SELECT COUNT(*) AS blocks, COALESCE(SUM(legal), 0) AS legalBlocks
       FROM web_blocks WHERE lang = ? AND page = ?`,
  ).get(lang, normalized);
  if (!row || Number(row.blocks) === 0) {
    return err(404, "web_page_not_found", "Stránka webu nenalezena.");
  }
  return {
    info: {
      lang, page: normalized,
      legal: Number(row.legalBlocks) > 0,
      blocks: Number(row.blocks),
    },
  };
}

function layoutUrl(value, { schemes }) {
  // Zpětné lomítko prohlížeč bere jako /, takže /\cizi-web by
  // obešlo zákaz // — v layoutu ho URL nesmí obsahovat vůbec.
  if (typeof value === "string" && value.includes("\\")) return null;
  const url = cleanUrl(value, { schemes });
  if (url === null) return null;
  if (/^mailto:/i.test(url) &&
      !/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/i.test(url)) return null;
  if (/^tel:/i.test(url) && !/^tel:\+?[0-9][0-9 ()-]{2,30}$/i.test(url)) {
    return null;
  }
  return url;
}

const layoutErr = (error) => err(400, "invalid_web_layout", error);

function plainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function onlyKeys(obj, allowed) {
  return Object.keys(obj).every((key) => allowed.includes(key));
}

/** Ověří props jedné custom komponenty; vrací normalizované props. */
function validateLayoutProps(component, props) {
  const bad = (error) => ({ error: layoutErr(error).error });
  if (props === undefined || props === null) props = {};
  if (!plainObject(props)) return bad("Props komponenty musí být objekt.");
  switch (component) {
    case "heading": {
      if (!onlyKeys(props, ["text", "level"])) {
        return bad("Heading smí mít jen props text a level.");
      }
      const text = cleanText(props.text, 300);
      if (text === null || ![2, 3].includes(props.level)) {
        return bad("Heading: text prostý bez HTML (1–300 znaků), level 2, nebo 3.");
      }
      return { props: { text, level: props.level } };
    }
    case "text": {
      if (!onlyKeys(props, ["text"])) return bad("Text smí mít jen props text.");
      const text = cleanText(props.text, 10000);
      if (text === null) {
        return bad("Text: prostý text bez HTML, 1–10000 znaků.");
      }
      return { props: { text } };
    }
    case "button": {
      if (!onlyKeys(props, ["text", "href"])) {
        return bad("Button smí mít jen props text a href.");
      }
      const text = cleanText(props.text, 300);
      const href = layoutUrl(props.href, { schemes: ["https", "mailto", "tel"] });
      if (text === null || href === null) {
        return bad("Button: text prostý bez HTML (1–300 znaků), href relativní, https, mailto: nebo tel: URL.");
      }
      return { props: { text, href } };
    }
    case "image": {
      if (!onlyKeys(props, ["src", "alt"])) {
        return bad("Image smí mít jen props src a alt.");
      }
      const src = layoutUrl(props.src, { schemes: ["https"] });
      const alt = props.alt === undefined || props.alt === null
        ? ""
        : typeof props.alt === "string"
          ? props.alt.replace(/\0/g, "").trim() : null;
      if (src === null || alt === null || alt.length > 500 ||
          /<\s*\/?\s*[a-z!]/i.test(alt)) {
        return bad("Image: src relativní, nebo https URL, alt nejvýš 500 znaků bez HTML.");
      }
      return { props: { src, alt } };
    }
    case "card": {
      if (!onlyKeys(props, ["title", "text"])) {
        return bad("Card smí mít jen props title a text.");
      }
      const title = cleanText(props.title, 300);
      const text = cleanText(props.text, 5000);
      if (title === null || text === null) {
        return bad("Card: title prostý bez HTML (1–300 znaků), text prostý bez HTML (1–5000 znaků).");
      }
      return { props: { title, text } };
    }
    case "divider": {
      if (!onlyKeys(props, [])) return bad("Divider nemá žádné props.");
      return { props: {} };
    }
    case "spacer": {
      if (!onlyKeys(props, ["size"]) || !["s", "m", "l"].includes(props.size)) {
        return bad('Spacer: size musí být "s", "m", nebo "l".');
      }
      return { props: { size: props.size } };
    }
    default:
      return bad(`Neznámá komponenta layoutu: ${component}.`);
  }
}

/**
 * Ověří a normalizuje layout dokument stránky. Klíče bloků
 * musí existovat pro danou lang/page a nesmí se opakovat,
 * custom id musí být jedinečná. Vrací { document } (kanonický
 * tvar přesně podle kontraktu) nebo { error }.
 */
export function validateWebLayout(db, { lang, page }, layout) {
  const { info, error } = resolveWebLayoutPage(db, lang, page);
  if (error) return { error };
  if (!plainObject(layout) || !onlyKeys(layout, ["version", "items"]) ||
      layout.version !== 1 || !Array.isArray(layout.items)) {
    return layoutErr("Layout musí být objekt {version:1, items:[...]}.");
  }
  if (layout.items.length > WEB_LAYOUT_MAX_ITEMS) {
    return layoutErr(`Layout smí mít nejvýš ${WEB_LAYOUT_MAX_ITEMS} položek.`);
  }
  const blockKeys = new Set(db.prepare(
    "SELECT key FROM web_blocks WHERE lang = ? AND page = ?",
  ).all(info.lang, info.page).map((r) => r.key));
  const seenBlocks = new Set();
  const seenCustom = new Set();
  const items = [];
  for (const item of layout.items) {
    if (!plainObject(item)) return layoutErr("Položka layoutu musí být objekt.");
    if (item.type === "block") {
      if (!onlyKeys(item, ["type", "key"]) || typeof item.key !== "string" ||
          !blockKeys.has(item.key)) {
        return layoutErr("Blok layoutu musí existovat pro danou stránku a jazyk.");
      }
      if (seenBlocks.has(item.key)) {
        return layoutErr("Blok se v layoutu nesmí opakovat.");
      }
      seenBlocks.add(item.key);
      items.push({ type: "block", key: item.key });
    } else if (item.type === "custom") {
      if (!onlyKeys(item, ["type", "id", "component", "props"]) ||
          typeof item.id !== "string" || !WEB_LAYOUT_CUSTOM_ID.test(item.id) ||
          !WEB_LAYOUT_COMPONENTS.includes(item.component)) {
        return layoutErr(
          `Custom položka: id ^c-[a-z0-9-]{4,60}$ a component jeden z: ${WEB_LAYOUT_COMPONENTS.join(", ")}.`);
      }
      if (seenCustom.has(item.id)) {
        return layoutErr("Custom id se v layoutu nesmí opakovat.");
      }
      seenCustom.add(item.id);
      const checked = validateLayoutProps(item.component, item.props);
      if (checked.error) return { error: checked.error };
      items.push({
        type: "custom", id: item.id,
        component: item.component, props: checked.props,
      });
    } else {
      return layoutErr('Položka layoutu musí mít type "block", nebo "custom".');
    }
  }
  const document = { version: 1, items };
  if (Buffer.byteLength(JSON.stringify(document), "utf8") > WEB_LAYOUT_MAX_BYTES) {
    return layoutErr("Layout je příliš velký.");
  }
  return { document, info };
}

const LAYOUT_SELECT = `SELECT lang, page,
  draft_layout AS draftLayout, published_layout AS publishedLayout,
  status, legal, terms_version AS termsVersion,
  draft_by AS draftBy, draft_author_id AS draftAuthorId,
  published_by AS publishedBy, published_at AS publishedAt,
  updated_by AS updatedBy, updated_at AS updatedAt,
  created_at AS createdAt
  FROM web_page_layouts`;

function rawLayout(db, info) {
  return db.prepare(`${LAYOUT_SELECT} WHERE lang = ? AND page = ?`)
    .get(info.lang, info.page) ?? null;
}

function parseLayoutDocument(stored) {
  if (typeof stored !== "string" || !stored) return null;
  try {
    const parsed = JSON.parse(stored);
    return plainObject(parsed) && parsed.version === 1 &&
      Array.isArray(parsed.items) ? parsed : null;
  } catch {
    return null;
  }
}

/** Pohled layoutu přesně podle kontraktu (legal z registru). */
function layoutView(info, row) {
  return {
    lang: info.lang,
    page: info.page,
    legal: info.legal,
    status: row?.status ?? "default",
    draft: parseLayoutDocument(row?.draftLayout),
    published: parseLayoutDocument(row?.publishedLayout),
    draftBy: row?.draftBy ?? null,
    publishedBy: row?.publishedBy ?? null,
    updatedAt: row?.updatedAt ?? null,
  };
}

/** Layout stránky pro administraci (i bez uloženého řádku). */
export function getWebPageLayout(db, { lang, page } = {}) {
  const { info, error } = resolveWebLayoutPage(db, lang, page);
  if (error) return { error };
  return { layout: layoutView(info, rawLayout(db, info)) };
}

/**
 * Veřejný publikovaný layout stránky, jinak null. Koncept
 * se ven nikdy nedostane; bez lang/page layout není.
 */
export function getPublicWebLayout(db, { lang = null, page = null } = {}) {
  if (!WEB_BLOCK_LANGS.includes(lang) ||
      typeof page !== "string" || !page) return null;
  const normalized = normalizeWebBlockPage(page.slice(0, 120), lang);
  if (normalized === null) return null;
  const row = db.prepare(
    "SELECT published_layout AS publishedLayout FROM web_page_layouts WHERE lang = ? AND page = ?",
  ).get(lang, normalized);
  const doc = parseLayoutDocument(row?.publishedLayout);
  if (!doc) return null;
  // Block položky obohatit o selector/occurrence z registru, ať
  // cms.js najde i nezměněné prvky (veřejné blocks[] nesou jen
  // publikované hodnoty lišící se od výchozích).
  const lookup = db.prepare(
    "SELECT selector, occurrence FROM web_blocks WHERE key = ? AND lang = ? AND page = ?");
  doc.items = doc.items.map((item) => {
    if (item.type !== "block") return item;
    const found = lookup.get(item.key, lang, normalized);
    return found ? { ...item, selector: found.selector, occurrence: found.occurrence } : item;
  });
  return doc;
}

function snapshotLayoutRevision(db, info, action, viewer, {
  layout, reason = null, legalAck = false, termsVersion = null,
}) {
  const row = rawLayout(db, info);
  db.prepare(
    `INSERT INTO web_page_layout_revisions
       (lang, page, action, layout, draft_layout, published_layout,
        status, actor, actor_id, actor_role, reason, legal_ack,
        terms_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    info.lang, info.page, action,
    layout ? JSON.stringify(layout) : null,
    row?.draftLayout ?? null, row?.publishedLayout ?? null,
    row?.status ?? "default", viewer.actor, viewer.userId ?? null,
    viewer.role, reason, legalAck ? 1 : 0, termsVersion,
  );
}

/** Uloží koncept layoutu (web.content.write; právní jen admin). */
export function saveWebPageLayoutDraft(db, { lang, page } = {}, layout, viewer, opts = {}) {
  if (!canWrite(viewer)) {
    return err(403, "permission_denied", "Na psaní obsahu webu nemáte oprávnění (web.content.write).");
  }
  const { info, error } = resolveWebLayoutPage(db, lang, page);
  if (error) return { error };
  const legalError = legalGuard(info, viewer, opts);
  if (legalError) return legalError;
  const checked = validateWebLayout(db, info, layout);
  if (checked.error) return checked;
  db.prepare(
    `INSERT INTO web_page_layouts
       (lang, page, draft_layout, status, legal, terms_version,
        draft_by, draft_author_id, updated_by, updated_at)
     VALUES (?, ?, ?, 'draft', ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(lang, page) DO UPDATE SET
        draft_layout = excluded.draft_layout, status = 'draft',
        legal = excluded.legal,
        terms_version = CASE WHEN excluded.legal = 1
          THEN excluded.terms_version ELSE web_page_layouts.terms_version END,
        draft_by = excluded.draft_by,
        draft_author_id = excluded.draft_author_id,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')`,
  ).run(
    info.lang, info.page, JSON.stringify(checked.document),
    info.legal ? 1 : 0, opts.termsVersion ?? null,
    viewer.actor, viewer.userId ?? null, viewer.actor,
  );
  snapshotLayoutRevision(db, info, "draft", viewer, {
    layout: checked.document,
    legalAck: opts.legalAck === true,
    termsVersion: info.legal ? opts.termsVersion : null,
  });
  return { layout: layoutView(info, rawLayout(db, info)) };
}

/** Publikuje koncept layoutu (web.content.publish; nikdy autor). */
export function publishWebPageLayout(db, { lang, page } = {}, viewer, opts = {}) {
  if (!canPublish(viewer)) {
    return err(403, "permission_denied", "Na publikaci obsahu webu nemáte oprávnění (web.content.publish).");
  }
  const { info, error } = resolveWebLayoutPage(db, lang, page);
  if (error) return { error };
  const legalError = legalGuard(info, viewer, opts);
  if (legalError) return legalError;
  const row = rawLayout(db, info);
  const draft = parseLayoutDocument(row?.draftLayout);
  if (!draft) {
    return err(409, "web_layout_no_draft", "Layout stránky nemá koncept k publikaci.");
  }
  if (isSelfAction(viewer, row.draftBy, row.draftAuthorId)) {
    return err(403, "self_web_layout_publish",
      "Vlastní koncept layoutu si publikovat nemůžete; publikuje jiný editor/admin.");
  }
  // Koncept se před publikací znovu ověří proti aktuálnímu
  // registru (blok mezitím mohl ze stránky zmizet).
  const checked = validateWebLayout(db, info, draft);
  if (checked.error) return checked;
  db.prepare(
    `UPDATE web_page_layouts
        SET published_layout = ?, draft_layout = NULL,
            status = 'published', legal = ?,
            draft_by = NULL, draft_author_id = NULL,
            published_by = ?, published_at = datetime('now'),
            terms_version = CASE WHEN ? = 1 THEN ? ELSE terms_version END,
            updated_by = ?, updated_at = datetime('now')
      WHERE lang = ? AND page = ?`,
  ).run(
    JSON.stringify(checked.document), info.legal ? 1 : 0,
    viewer.actor, info.legal ? 1 : 0, opts.termsVersion ?? null,
    viewer.actor, info.lang, info.page,
  );
  snapshotLayoutRevision(db, info, "publish", viewer, {
    layout: checked.document,
    legalAck: opts.legalAck === true,
    termsVersion: info.legal ? opts.termsVersion : null,
  });
  return { layout: layoutView(info, rawLayout(db, info)) };
}

/**
 * Vrátí layout z revize jako publikovaný (web.content.publish;
 * autor revize si vlastní nevrátí — čtyřoči jako u publikace).
 * Případný čekající koncept se zahodí.
 */
export function revertWebPageLayout(db, { lang, page } = {}, revisionId, viewer, opts = {}) {
  if (!canPublish(viewer)) {
    return err(403, "permission_denied", "Na vrácení revize webu nemáte oprávnění (web.content.publish).");
  }
  const { info, error } = resolveWebLayoutPage(db, lang, page);
  if (error) return { error };
  const legalError = legalGuard(info, viewer, opts);
  if (legalError) return legalError;
  const revision = Number.isInteger(Number(revisionId)) && Number(revisionId) > 0
    ? db.prepare(
      `SELECT id, action, layout, actor, actor_id AS actorId
         FROM web_page_layout_revisions
        WHERE id = ? AND lang = ? AND page = ?`,
    ).get(Number(revisionId), info.lang, info.page)
    : null;
  if (!revision) {
    return err(404, "web_layout_revision_not_found", "Revize layoutu nenalezena.");
  }
  if (isSelfAction(viewer, revision.actor, revision.actorId)) {
    return err(403, "self_web_layout_publish",
      "Vlastní revizi layoutu si vrátit nemůžete; vrací jiný editor/admin.");
  }
  const document = parseLayoutDocument(revision.layout);
  if (!document) {
    return err(409, "web_layout_revision_empty", "Revize layoutu nemá dokument k vrácení.");
  }
  const checked = validateWebLayout(db, info, document);
  if (checked.error) return checked;
  db.prepare(
    `INSERT INTO web_page_layouts
       (lang, page, published_layout, status, legal, terms_version,
        published_by, published_at, updated_by, updated_at)
     VALUES (?, ?, ?, 'published', ?, ?, ?, datetime('now'), ?, datetime('now'))
     ON CONFLICT(lang, page) DO UPDATE SET
        published_layout = excluded.published_layout,
        draft_layout = NULL, status = 'published',
        legal = excluded.legal, draft_by = NULL,
        draft_author_id = NULL,
        published_by = excluded.published_by,
        published_at = datetime('now'),
        terms_version = CASE WHEN excluded.legal = 1
          THEN excluded.terms_version ELSE web_page_layouts.terms_version END,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')`,
  ).run(
    info.lang, info.page, JSON.stringify(checked.document),
    info.legal ? 1 : 0, opts.termsVersion ?? null,
    viewer.actor, viewer.actor,
  );
  snapshotLayoutRevision(db, info, "revert", viewer, {
    layout: checked.document, reason: `revision:${revision.id}`,
    legalAck: opts.legalAck === true,
    termsVersion: info.legal ? opts.termsVersion : null,
  });
  return {
    layout: layoutView(info, rawLayout(db, info)),
    revisionId: revision.id,
  };
}

/** Revize layoutu stránky (bez hodnot, jen počet položek). */
export function listWebPageLayoutRevisions(db, { lang, page } = {}) {
  const { info, error } = resolveWebLayoutPage(db, lang, page);
  if (error) return { error };
  const revisions = db.prepare(
    `SELECT id, action, layout, actor, actor_role AS actorRole,
            created_at AS createdAt
       FROM web_page_layout_revisions
      WHERE lang = ? AND page = ?
      ORDER BY id DESC LIMIT 100`,
  ).all(info.lang, info.page).map((r) => ({
    id: r.id,
    action: r.action,
    actor: r.actor,
    actorRole: r.actorRole,
    createdAt: r.createdAt,
    items: parseLayoutDocument(r.layout)?.items.length ?? 0,
  }));
  return { revisions };
}
