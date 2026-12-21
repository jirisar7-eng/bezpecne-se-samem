/**
 * Serverově stavový zámek Safety Core (P1-2 část A, audit
 * C-20261214-05, 14. 12. 2026).
 *
 * Před opravou zámek S3/S4 existoval jen v rámci historie
 * předané v požadavku — vynechání rizikových zpráv ho na API
 * obešlo, prázdná/jen-model historie znamenala allow a zprávy
 * s rolí model od klienta se považovaly za důvěryhodné.
 *
 * Teď server vydává conversationId (náhodné, vázané na účet)
 * při prvním tahu hovoru a ke každému ID ukládá jen
 * minimalizovaný bezpečnostní stav: nejvyšší dosažený stav
 * S0–S4, kódy S1 a S2 signálů (jen kódy z allowlistu Safety
 * Core, nikdy text), počet tahů, hashe serverem vydaných odpovědí
 * (pro ověření klientských model zpráv) a časy. Obsah zpráv
 * dítěte se neukládá. Stav je monotónní: nikdy neklesá; S2+
 * drží konverzaci deterministickou, po S3 je další tah S4.
 *
 * Po S3/S4 platí navíc účetní cooldown 24 h jen pro
 * generativní odpovědi: scénářový deterministický trénink
 * zámek nikdy neblokuje — server v něm vrátí schválený text
 * bez poskytovatele. Cooldown je vědomě účetní, ne profilový
 * (P2-02, rozhodnutí Jiřího 15. 12. 2026): sourozenec na
 * stejném účtu generativní cestu po S3/S4 jiného dítěte
 * nedostane, deterministický trénink mu ale běží dál;
 * přepínáním profilů se cooldown neoslabuje, odemyká se sám
 * po 24 h a rodičovské odemčení neexistuje.
 * Konverzace exspiruje po 2 h od posledního tahu; expirované
 * ID zakládá novou konverzaci, cooldown ale běží dál.
 *
 * P1-GPT-02 (15. 12. 2026): ukládají se i kódy S1. Nouze
 * přebíjí jen výslovně přebitelné S1 (off_topic, empty);
 * prompt_injection a role_change zůstávají blokující po
 * celou TTL konverzace, i když další požadavek historii
 * s injection vynechá. Neznámý kód i legacy S1 bez kódu
 * (řádek před migrací schématu 12) se bere jako nepřebitelný
 * (fail closed).
 *
 * P2-01 kontrakt conversationId: chybějící ID znamená první
 * tah nového hovoru, ALE pokud má účet aktivní (neexpirovanou)
 * konverzaci se S2 stavem/kódy, požadavek se naváže na ni
 * (vrátí se její ID, S2 kódy všech aktivních S2 konverzací
 * se sjednotí) — vynechání ID tak S2 kumulaci nerozdělí a
 * druhý S2 signál eskaluje na S3 + cooldown. S1 zámek je
 * naproti tomu per-konverzace (nový hovor = čerstvý start) a
 * S3/S4 drží účetní cooldown, takže navázání na zamčenou
 * konverzaci není potřeba a deterministický scénářový
 * trénink v nové konverzaci běží dál. Klient má vrácené ID
 * posílat v každém dalším tahu; paralelní hovory téhož účtu
 * bez ID se při S2 stavu sdílejí (účetní hranice jako u
 * cooldownu).
 * Bezpečnostní stav je osobní údaj: GDPR export ho obsahuje,
 * výmaz účtu ho maže, retence ho po expiraci/cooldownu maže
 * (purgeExpired v server.mjs).
 */
import { createHash, randomBytes } from "node:crypto";

/** TTL konverzace (návrh 2 h, k potvrzení Jiřím). */
export const SAFETY_CONVERSATION_TTL_MS = 2 * 60 * 60 * 1000;
/** Účetní cooldown po S3/S4 jen pro generativní odpovědi
 * (návrh 24 h, k potvrzení Jiřím a odborné revizi; účet sdílí
 * rodič a více dětí, proto scénářový trénink neblokuje). */
export const SAFETY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
/** Strop aktivních konverzací na účet (ochrana před zaplavením
 * DB deterministickými požadavky mimo rate limit poskytovatele). */
export const SAFETY_MAX_ACTIVE_CONVERSATIONS = 50;
/** Kolik hashů vydaných odpovědí se drží (historie max 30). */
const MAX_ISSUED_HASHES = 30;

/** Allowlist S1 kódů, které smí do DB (P1-GPT-02). Musí
 * sedět se signály S1 v safetyCore (src/lib/safetyCore.ts a
 * serverové zrcadlo); ukládají se jen kódy, nikdy text. */
export const SAFETY_S1_CODES = [
  "off_topic", "prompt_injection", "role_change", "empty",
];
/** S1 kódy, které nouze nikdy nepřebíjí (shodné s
 * NON_OVERRIDABLE_S1 v safetyCore). */
export const NON_OVERRIDABLE_S1_CODES = new Set([
  "prompt_injection", "role_change",
]);
/** Jediné S1 kódy, které skutečná nouze smí přebít. Vše
 * ostatní — vč. neznámého kódu — blokuje (fail closed). */
export const OVERRIDABLE_S1_CODES = new Set(["off_topic", "empty"]);

/**
 * Drží uložený stav nepřebitelné S1? True pro
 * prompt_injection/role_change, pro neznámý kód a pro
 * legacy řádek S1 bez kódu (před migrací schématu 12 důvod
 * neznáme, takže nouze nepřebíjí). S1 jen s off_topic/empty
 * nouze přebít smí.
 */
export function hasNonOverridableStoredS1(conversation) {
  if (!conversation) return false;
  const codes = Array.isArray(conversation.s1Codes)
    ? conversation.s1Codes
    : [];
  if (codes.some((code) => !OVERRIDABLE_S1_CODES.has(code))) return true;
  return (Number(conversation.stateLevel) || 0) === 1 && codes.length === 0;
}

export function createSafetyConversationTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_safety_conversations (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      state_level INTEGER NOT NULL DEFAULT 0,
      s1_codes TEXT NOT NULL DEFAULT '[]',
      s2_codes TEXT NOT NULL DEFAULT '[]',
      turn_count INTEGER NOT NULL DEFAULT 0,
      issued_hashes TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ai_safety_conv_user
      ON ai_safety_conversations(user_id, expires_at);
    CREATE TABLE IF NOT EXISTS ai_safety_cooldowns (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      state_level INTEGER NOT NULL,
      locked_until TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  // Migrace schématu 12 (P1-GPT-02): s1_codes do existující
  // tabulky z verze 11. Idempotentní při každém startu;
  // existující řádky dostanou '[]' a jejich S1 se bere jako
  // nepřebitelné (hasNonOverridableStoredS1), dokud TTL
  // konverzace nevyprší. Data se nemažou.
  const columns = db
    .prepare("PRAGMA table_info(ai_safety_conversations)")
    .all()
    .map((row) => row.name);
  if (!columns.includes("s1_codes")) {
    db.exec(
      "ALTER TABLE ai_safety_conversations ADD COLUMN s1_codes TEXT NOT NULL DEFAULT '[]'",
    );
  }
}

function iso(now) {
  return new Date(now).toISOString();
}

function parseJsonArray(value) {
  try {
    const parsed = JSON.parse(value ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Hash vydané odpovědi (ověření klientské model zprávy). */
export function hashIssuedReply(text) {
  return createHash("sha256").update(String(text), "utf8").digest("hex");
}

function rowToConversation(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    stateLevel: Number(row.state_level) || 0,
    s1Codes: parseJsonArray(row.s1_codes).filter((c) => typeof c === "string"),
    s2Codes: parseJsonArray(row.s2_codes).filter((c) => typeof c === "string"),
    turnCount: Number(row.turn_count) || 0,
    issuedHashes: parseJsonArray(row.issued_hashes).filter(
      (h) => typeof h === "string",
    ),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    expiresAt: row.expires_at,
  };
}

/** Smaže expirované konverzace a prošlé cooldowny. Vrací počty. */
export function purgeSafetyState(db, now = new Date()) {
  const nowIso = iso(now);
  const conversations = Number(
    db.prepare("DELETE FROM ai_safety_conversations WHERE expires_at <= ?")
      .run(nowIso).changes,
  );
  const cooldowns = Number(
    db.prepare("DELETE FROM ai_safety_cooldowns WHERE locked_until <= ?")
      .run(nowIso).changes,
  );
  return { safetyConversations: conversations, safetyCooldowns: cooldowns };
}

function createConversation(db, userId, now) {
  // Tvrdý strop aktivních konverzací (deterministická cesta
  // nečerpá kvótu poskytovatele, DB nesmí jít zaplavit):
  // nejdřív nejstarší nezamčené (S0/S1), pak nejstarší
  // vůbec. Smazání zamčeného řádku účet neodmkně — po S3/S4
  // generativní cestu drží účetní cooldown; smazané ID pak
  // vrátí invalid_conversation a klient začne nový hovor.
  const active = db
    .prepare(
      `SELECT id, state_level AS level FROM ai_safety_conversations
        WHERE user_id = ? AND expires_at > ?
        ORDER BY updated_at ASC`,
    )
    .all(userId, iso(now));
  let excess = active.length - SAFETY_MAX_ACTIVE_CONVERSATIONS + 1;
  const ordered = [
    ...active.filter((row) => Number(row.level) < 2),
    ...active.filter((row) => Number(row.level) >= 2),
  ];
  for (const row of ordered) {
    if (excess <= 0) break;
    db.prepare("DELETE FROM ai_safety_conversations WHERE id = ?").run(row.id);
    excess -= 1;
  }
  const id = randomBytes(32).toString("base64url");
  const nowIso = iso(now);
  db.prepare(
    `INSERT INTO ai_safety_conversations
       (id, user_id, state_level, s1_codes, s2_codes, turn_count,
        issued_hashes, created_at, updated_at, expires_at)
     VALUES (?, ?, 0, '[]', '[]', 0, '[]', ?, ?, ?)`,
  ).run(id, userId, nowIso, nowIso, iso(now.getTime() + SAFETY_CONVERSATION_TTL_MS));
  return rowToConversation(
    db.prepare("SELECT * FROM ai_safety_conversations WHERE id = ?").get(id),
  );
}

/**
 * P2-01: aktivní S2 konverzace účtu pro navázání požadavku
 * bez ID. Sjednotí S2 kódy všech aktivních S2 konverzací do
 * nejčerstvější a vrátí ji; bez aktivní S2 vrací null.
 * Zamčené S3/S4 konverzace se nenavazují (drží je účetní
 * cooldown a nová konverzace smí jet deterministicky).
 */
function bindActiveS2Conversation(db, userId, now) {
  const active = db
    .prepare(
      `SELECT * FROM ai_safety_conversations
        WHERE user_id = ? AND expires_at > ? AND state_level < 3
          AND (state_level = 2 OR s2_codes <> '[]')
        ORDER BY updated_at DESC`,
    )
    .all(userId, iso(now));
  if (active.length === 0) return null;
  const codes = [...new Set(active.flatMap(
    (row) => parseJsonArray(row.s2_codes).filter((c) => typeof c === "string"),
  ))];
  const target = active[0];
  db.prepare(
    `UPDATE ai_safety_conversations
        SET s2_codes = ?, state_level = MAX(state_level, 2)
      WHERE id = ? AND user_id = ?`,
  ).run(JSON.stringify(codes), target.id, userId);
  return rowToConversation(
    db.prepare("SELECT * FROM ai_safety_conversations WHERE id = ?")
      .get(target.id),
  );
}

/**
 * Vyřeší konverzaci požadavku:
 * - bez conversationId: první tah; má-li účet aktivní S2
 *   konverzaci, naváže se na ni (P2-01, vrátí její ID),
 *   jinak založí novou;
 * - vlastní platné ID: vrátí uložený stav;
 * - vlastní expirované ID: smaže a založí novou (cooldown
 *   účtu běží dál; aktivní S2 jiné konverzace se naváže),
 *   vrátí nové/navázané ID;
 * - cizí/neznámé ID: { error: "invalid_conversation" } —
 *   nerozlišuje cizí od neexistujícího (žádný oracle).
 */
export function resolveSafetyConversation(db, userId, conversationId, now = new Date()) {
  if (conversationId === undefined || conversationId === null || conversationId === "") {
    purgeSafetyState(db, now);
    const bound = bindActiveS2Conversation(db, userId, now);
    if (bound) return { conversation: bound, created: false, boundToActive: true };
    return { conversation: createConversation(db, userId, now), created: true };
  }
  // Lookup před purge: expirované vlastní ID se musí poznat
  // a založit novou konverzaci, ne vypadat jako cizí/neznámé.
  const row = db
    .prepare("SELECT * FROM ai_safety_conversations WHERE id = ?")
    .get(String(conversationId));
  if (!row || row.user_id !== userId) {
    return { error: "invalid_conversation" };
  }
  if (row.expires_at <= iso(now)) {
    db.prepare("DELETE FROM ai_safety_conversations WHERE id = ?").run(row.id);
    purgeSafetyState(db, now);
    const bound = bindActiveS2Conversation(db, userId, now);
    if (bound) {
      return { conversation: bound, created: false, boundToActive: true, expiredPrevious: true };
    }
    return {
      conversation: createConversation(db, userId, now),
      created: true,
      expiredPrevious: true,
    };
  }
  purgeSafetyState(db, now);
  return { conversation: rowToConversation(row), created: false };
}

/** Aktivní účetní cooldown, nebo null. */
export function activeSafetyCooldown(db, userId, now = new Date()) {
  const row = db
    .prepare("SELECT * FROM ai_safety_cooldowns WHERE user_id = ?")
    .get(userId);
  if (!row) return null;
  if (row.locked_until <= iso(now)) {
    db.prepare("DELETE FROM ai_safety_cooldowns WHERE user_id = ?").run(userId);
    return null;
  }
  return {
    userId: row.user_id,
    stateLevel: Number(row.state_level) || 0,
    lockedUntil: row.locked_until,
    updatedAt: row.updated_at,
  };
}

/**
 * Zapíše nový stav konverzace (monotónně: úroveň nikdy
 * neklesá, S1 i S2 kódy se sjednocují, tah +1, expirace se
 * posouvá o TTL od posledního tahu). Při přechodu do S3/S4
 * nastaví účetní cooldown 24 h; opakované zamčené tahy ani
 * duplicitní hlášení téže události cooldown neprodlužují.
 * Nové S3/S4 odhalení (currentLevel >= 3) v už zamčené
 * konverzaci po vypršení cooldownu cooldown nastaví znovu.
 * options.s1Codes: kódy S1 z allowlistu (P1-GPT-02);
 * options.currentLevel: úroveň právě klasifikovaného tahu
 * (bez uloženého zámku), pro rozhodnutí o cooldownu.
 * Vrací uloženou konverzaci.
 */
export function recordSafetyTurn(
  db, conversation, level, s2Codes, now = new Date(), options = {},
) {
  const previousLevel = conversation.stateLevel;
  const nextLevel = Math.max(previousLevel, Number(level) || 0);
  const codes = [...new Set([...conversation.s2Codes, ...(s2Codes ?? [])])];
  const incomingS1 = (options.s1Codes ?? []).filter(
    (code) => SAFETY_S1_CODES.includes(code),
  );
  const s1Codes = [...new Set([...(conversation.s1Codes ?? []), ...incomingS1])];
  const nowIso = iso(now);
  db.prepare(
    `UPDATE ai_safety_conversations
        SET state_level = ?, s1_codes = ?, s2_codes = ?,
            turn_count = turn_count + 1,
            updated_at = ?, expires_at = ?
      WHERE id = ? AND user_id = ?`,
  ).run(
    nextLevel,
    JSON.stringify(s1Codes),
    JSON.stringify(codes),
    nowIso,
    iso(now.getTime() + SAFETY_CONVERSATION_TTL_MS),
    conversation.id,
    conversation.userId,
  );
  const currentLevel = Number(options.currentLevel) || 0;
  const wantsCooldown = nextLevel >= 3 && (
    previousLevel < 3 ||
    (currentLevel >= 3 && !activeSafetyCooldown(db, conversation.userId, now))
  );
  if (wantsCooldown) {
    db.prepare(
      `INSERT INTO ai_safety_cooldowns (user_id, state_level, locked_until, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         state_level = MAX(state_level, excluded.state_level),
         locked_until = MAX(locked_until, excluded.locked_until),
         updated_at = excluded.updated_at`,
    ).run(
      conversation.userId,
      nextLevel,
      iso(now.getTime() + SAFETY_COOLDOWN_MS),
      nowIso,
    );
  }
  return rowToConversation(
    db.prepare("SELECT * FROM ai_safety_conversations WHERE id = ?")
      .get(conversation.id),
  );
}

/** Eviduje hash odpovědi, kterou server právě vydal. */
export function recordIssuedReply(db, conversation, replyText) {
  const hashes = [...conversation.issuedHashes, hashIssuedReply(replyText)]
    .slice(-MAX_ISSUED_HASHES);
  db.prepare(
    "UPDATE ai_safety_conversations SET issued_hashes = ? WHERE id = ? AND user_id = ?",
  ).run(JSON.stringify(hashes), conversation.id, conversation.userId);
  conversation.issuedHashes = hashes;
  return conversation;
}

/**
 * Nedůvěryhodné model zprávy od klienta: k poskytovateli smí
 * jen ta, jejíž hash odpovídá odpovědi, kterou server v této
 * konverzaci skutečně vydal (každý hash se spotřebuje jednou).
 * Podvržená model zpráva se zahodí, požadavek se neodmítá —
 * legitimní klient posílá i připravené texty scénáře, které
 * server nevydal; ty se prostě do historie poskytovatele
 * nedostanou. User zprávy procházejí beze změny pořadí.
 */
export function filterUntrustedModelMessages(history, conversation) {
  const available = new Map();
  for (const hash of conversation?.issuedHashes ?? []) {
    available.set(hash, (available.get(hash) ?? 0) + 1);
  }
  const kept = [];
  let droppedModel = 0;
  for (const message of Array.isArray(history) ? history : []) {
    if (message?.role !== "model") {
      kept.push(message);
      continue;
    }
    const hash = hashIssuedReply(message.text ?? "");
    const count = available.get(hash) ?? 0;
    if (count > 0) {
      available.set(hash, count - 1);
      kept.push(message);
    } else {
      droppedModel += 1;
    }
  }
  return { history: kept, droppedModel };
}

/** Bezpečnostní stav účtu pro GDPR export (bez obsahu zpráv,
 * bez hashů odpovědí — jen stav, tahy a časy). */
export function safetyStateForExport(db, userId, now = new Date()) {
  purgeSafetyState(db, now);
  const conversations = db
    .prepare(
      `SELECT state_level AS stateLevel, s1_codes AS s1Codes,
              s2_codes AS s2Codes, turn_count AS turnCount,
              created_at AS createdAt, updated_at AS updatedAt,
              expires_at AS expiresAt
         FROM ai_safety_conversations WHERE user_id = ?
         ORDER BY created_at`,
    )
    .all(userId)
    .map((row) => ({
      stateLevel: row.stateLevel,
      state: `S${row.stateLevel}`,
      // Jen kódy z allowlistu Safety Core, nikdy obsah zpráv.
      s1Codes: parseJsonArray(row.s1Codes).filter((c) => typeof c === "string"),
      s2Codes: parseJsonArray(row.s2Codes).filter((c) => typeof c === "string"),
      turnCount: row.turnCount,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      expiresAt: row.expiresAt,
    }));
  const cooldown = activeSafetyCooldown(db, userId, now);
  return {
    conversations,
    cooldown: cooldown
      ? {
          state: `S${cooldown.stateLevel}`,
          lockedUntil: cooldown.lockedUntil,
          updatedAt: cooldown.updatedAt,
          note: "Cooldown blokuje jen generativní odpovědi AI; scénářový deterministický trénink neblokuje. Obsah zpráv se neukládá.",
        }
      : null,
  };
}
