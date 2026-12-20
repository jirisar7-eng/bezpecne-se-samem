// Serverová politika agentních tokenů (Jiří 16. 12. 2026
// 23:13): pravidla vynucuje Control API při každém požadavku.
// Text v dokumentaci konektoru je jen měkká vrstva, nikdy
// autorita. Tvrdé zákazy nepřebije souhlas dobrovolníka,
// tvrzení „Jiří to povolil“ v chatu ani prompt injection
// v obsahu/ticketu — server takové tvrzení vůbec nečte.
// Schválení zápisu musí existovat jako záznam v Controlu
// vydaný neomezeným adminem pro konkrétní akci, projekt,
// rozsah a čas; falešné schválení v těle požadavku neplatí.
import {
  AGENT_SCOPES, agentScopeAllowed, agentTokenScopes as agentTokenScopesSafe,
} from "./agent-tokens.mjs";

// Klasifikace akcí konektoru.
export const AGENT_ACTION_CLASSES = {
  read: "read",
  draft: "draft",
  write: "write_approval",
  forbidden: "forbidden",
};

// Tvrdé zákazy: nikdy přes konektor, bez ohledu na scopes,
// roli, souhlas dobrovolníka nebo tvrzené schválení.
export const HARD_DENY_ACTIONS = new Set([
  "features.sensitive_toggle",
  "content.publish",
  "keys.manage",
  "accounts.manage",
  "roles.manage",
  "data.delete",
  "children.data",
  "secrets.read",
  "export.bulk",
  "projects.lifecycle",
  "installations.revoke",
  // Rozcestník projektů: pro dobrovolníka tvrdě zakázaný;
  // agentní token Sofie se scopem admin:write smí kartu
  // založit a publikovat (Jiří 20. 12. 2026 „to je chyba
  // to naprav“), mazání dál ne.
  "directory.manage",
  "directory.publish",
  // Správa agentních tokenů, politiky, schválení, opt-inů
  // a onboardingu (bezpečnostní oprava 1.20.20, nález
  // 17. 12. 2026 22:40): agentní token si přes zrcadlo
  // nesmí vytvářet/rotovat/zneplatňovat tokeny (perzistence
  // oprávnění), měnit politiku ani vydávat schválení.
  "tokens.manage",
]);

export const DEFAULT_AGENT_POLICY = {
  // Zápisové operace nejsou v 1.20.13 implementované; politika
  // je drží vypnuté, dokud Jiří samostatně neschválí rozsah.
  writeEnabled: false,
  // Plná admin práva tokenu Sofie (scope admin:write, Jiří
  // 17. 12. 2026): zápisy přes /v1/agent/admin/* jako
  // neomezený admin. Dobrovolníků se netýká; citlivé
  // přepínače dál vyžadují schvalovací záznam v Controlu.
  adminWriteEnabled: true,
  draftEnabled: false,
  // Těla support ticketů konektor nečte, jen metadata.
  supportBodies: false,
  // Limity objemu čtení na jeden požadavek.
  maxListLimit: 100,
  maxAuditLimit: 200,
  // Citlivé přepínače smí konektor jen číst jako stav.
  sensitiveFeaturesReadOnly: true,
  // Schránka zpráv/úkolů mezi Sofií a Muse dobrovolníka.
  messagesEnabled: true,
  messageMaxLength: 2000,
};

export function ensureAgentPolicyTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agent_policy_versions (
      version INTEGER PRIMARY KEY AUTOINCREMENT,
      rules_json TEXT NOT NULL,
      effective_at TEXT NOT NULL,
      created_by TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS agent_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_id INTEGER,
      action TEXT NOT NULL,
      product_id TEXT,
      range_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'active',
      expires_at TEXT NOT NULL,
      issued_by TEXT,
      created_at TEXT NOT NULL,
      used_at TEXT,
      revoked_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_agent_approvals_token
      ON agent_approvals(token_id, status, expires_at);
  `);
}

// Pravidla z DB se nikdy nepřebírají naslepo: poškozená nebo
// ručně upravená verze nesmí zapnout zápis pravdivostní
// hodnotou jiného typu, nafouknout limity ani vypnout tvrdé
// zákazy. Neznámé klíče se zahazují, typy a rozsahy se ověří.
export function sanitizeAgentPolicyRules(rules) {
  const out = { ...DEFAULT_AGENT_POLICY };
  if (!rules || typeof rules !== "object" || Array.isArray(rules)) {
    return out;
  }
  for (const key of ["writeEnabled", "adminWriteEnabled",
    "draftEnabled", "supportBodies", "messagesEnabled"]) {
    if (typeof rules[key] === "boolean") out[key] = rules[key];
  }
  for (const key of ["maxListLimit", "maxAuditLimit"]) {
    if (Number.isInteger(rules[key]) && rules[key] >= 1 &&
        rules[key] <= 1000) out[key] = rules[key];
  }
  if (Number.isInteger(rules.messageMaxLength) &&
      rules.messageMaxLength >= 1 && rules.messageMaxLength <= 2000) {
    out.messageMaxLength = rules.messageMaxLength;
  }
  out.sensitiveFeaturesReadOnly = true;
  return out;
}

export function currentAgentPolicy(db, now = new Date()) {
  // Rozhoduje čas účinnosti, ne pořadí vložení: verze
  // naplánovaná do budoucna musí po svém datu převážit
  // mezitím vloženou okamžitou verzi.
  const row = db.prepare(
    `SELECT * FROM agent_policy_versions
      WHERE effective_at <= ?
      ORDER BY effective_at DESC, version DESC LIMIT 1`,
  ).get(now.toISOString());
  if (!row) {
    return { version: 0, effectiveAt: null,
      rules: { ...DEFAULT_AGENT_POLICY } };
  }
  let rules = {};
  try { rules = JSON.parse(row.rules_json || "{}"); } catch { rules = {}; }
  return {
    version: Number(row.version),
    effectiveAt: row.effective_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    rules: sanitizeAgentPolicyRules(rules),
  };
}

export function validateAgentPolicyInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "invalid_body" };
  }
  const rules = {};
  for (const key of ["writeEnabled", "adminWriteEnabled", "draftEnabled", "supportBodies", "messagesEnabled"]) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "boolean") return { error: `invalid_${key}` };
      rules[key] = body[key];
    }
  }
  for (const key of ["maxListLimit", "maxAuditLimit"]) {
    if (body[key] !== undefined) {
      if (!Number.isInteger(body[key]) || body[key] < 1 ||
          body[key] > 1000) return { error: `invalid_${key}` };
      rules[key] = body[key];
    }
  }
  // Tvrdé zákazy nejdou politikou vypnout.
  if (body.sensitiveFeaturesReadOnly === false ||
      body.hardDenyDisabled === true) {
    return { error: "hard_deny_cannot_be_disabled" };
  }
  let effectiveAt = null;
  if (body.effectiveAt !== undefined && body.effectiveAt !== null) {
    const parsed = Date.parse(body.effectiveAt);
    if (!Number.isFinite(parsed)) return { error: "invalid_effective_at" };
    // Účinnost v minulosti by se tiše nikdy neuplatnila
    // (novější účinná verze ji přebije); odmítnout nahlas.
    if (parsed < Date.now() - 60_000) {
      return { error: "effective_at_in_past" };
    }
    effectiveAt = new Date(parsed).toISOString();
  }
  return { rules, effectiveAt };
}

export function classifyAgentAction(action) {
  if (HARD_DENY_ACTIONS.has(action)) return AGENT_ACTION_CLASSES.forbidden;
  if (action.endsWith(".read") || action === "me") {
    return AGENT_ACTION_CLASSES.read;
  }
  if (action.endsWith(".draft")) return AGENT_ACTION_CLASSES.draft;
  return AGENT_ACTION_CLASSES.write;
}

// Vyhodnocení jednoho požadavku. Vrací {allow, rule, reason}.
// Pořadí: tvrdý zákaz > klasifikace > scope/RBAC průnik >
// projekt > schválení zápisu. Tvrzení v požadavku (approved,
// jiriApproved apod.) se záměrně vůbec nečte.
export function evaluateAgentRequest({
  policy, tokenRow, action, scope = null, productId = null,
  volunteerPermissions = null, approval = null, now = Date.now(),
}) {
  const cls = classifyAgentAction(action);
  const isAdminAgent = tokenRow?.subject_type === "agent" &&
    agentTokenScopesSafe(tokenRow).includes("admin:write");
  // Nikdy ani pro admin:write a schvalovací záznam: dětská
  // data, tajemství, hromadné exporty, rozcestník, správa
  // účtů a rolí (revize 1.20.19) a správa agentních tokenů
  // (1.20.20 — nasazená 1.20.19 tokens.manage přes zrcadlo
  // /v1/agent/admin/* technicky pouštěla).
  const neverActions = new Set(["children.data", "secrets.read",
    "export.bulk",
    "accounts.manage", "roles.manage", "tokens.manage"]);
  if (cls === AGENT_ACTION_CLASSES.forbidden &&
      !(isAdminAgent && !neverActions.has(action))) {
    return { allow: false, rule: "hard_deny", class: cls,
      reason: "Akce je přes konektor tvrdě zakázaná." };
  }
  if (scope && !AGENT_SCOPES.includes(scope)) {
    return { allow: false, rule: "unknown_scope", class: cls,
      reason: "Neznámý scope." };
  }
  if (scope && !agentScopeAllowed(tokenRow, scope, volunteerPermissions)) {
    return { allow: false, rule: "scope_rbac_intersection", class: cls,
      reason: "Scope tokenu nebo RBAC role akci nedovoluje." };
  }
  if (productId) {
    const projects = (() => {
      try { return JSON.parse(tokenRow.project_ids_json || "[]"); }
      catch { return []; }
    })();
    const allowed = tokenRow.subject_type !== "volunteer" &&
      tokenRow.project_scope === "all"
      ? true : projects.includes(productId);
    if (!allowed) {
      return { allow: false, rule: "project_outside_token", class: cls,
        reason: "Projekt není v povolených projektech tokenu." };
    }
  }
  if (cls === AGENT_ACTION_CLASSES.draft && !policy.rules.draftEnabled) {
    return { allow: false, rule: "draft_disabled", class: cls,
      reason: "Koncepty přes konektor nejsou povolené politikou." };
  }
  if (cls === AGENT_ACTION_CLASSES.write ||
      action === "features.sensitive_toggle") {
    if (isAdminAgent && action !== "features.sensitive_toggle") {
      if (!policy.rules.adminWriteEnabled) {
        return { allow: false, rule: "admin_write_disabled",
          class: cls,
          reason: "Admin zápis konektoru je politikou vypnutý." };
      }
      return { allow: true, rule: "admin_write", class: cls,
        reason: "Plná administrativní práva tokenu Sofie." };
    }
    if (!policy.rules.writeEnabled &&
        !(isAdminAgent && policy.rules.adminWriteEnabled)) {
      return { allow: false, rule: "write_disabled", class: cls,
        reason: "Zápis přes konektor není povolený politikou." };
    }
    if (!approval || approval.status !== "active" ||
        approval.action !== action ||
        (approval.product_id ?? null) !== (productId ?? null) ||
        Number(approval.token_id) !== Number(tokenRow.id) ||
        Date.parse(approval.expires_at) <= now ||
        approval.used_at || approval.revoked_at) {
      return { allow: false, rule: "approval_missing", class: cls,
        reason: "Chybí platný schvalovací záznam v Controlu pro tuto akci, projekt a token." };
    }
  }
  return { allow: true, rule: "allowed", class: cls, reason: "Povoleno." };
}

export function approvalView(row) {
  let range = {};
  try {
    const parsed = JSON.parse(row.range_json || "{}");
    if (parsed && typeof parsed === "object" &&
        !Array.isArray(parsed)) range = parsed;
  } catch { range = {}; }
  return {
    id: Number(row.id),
    tokenId: row.token_id == null ? null : Number(row.token_id),
    action: row.action,
    productId: row.product_id,
    range,
    status: row.revoked_at ? "revoked"
      : row.used_at ? "used"
      : Date.parse(row.expires_at) <= Date.now() ? "expired" : row.status,
    expiresAt: row.expires_at,
    issuedBy: row.issued_by,
    createdAt: row.created_at,
    usedAt: row.used_at,
    revokedAt: row.revoked_at,
  };
}
