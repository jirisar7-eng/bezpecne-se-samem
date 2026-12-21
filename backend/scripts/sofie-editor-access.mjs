#!/usr/bin/env node
/**
 * Redaktorský přístup Sofie s nejmenším přístupem (15. 12. 2026).
 *
 * Účet sofie-test@tatovacesta.cz má systémová admin práva
 * aplikace (users.role='admin'). Systémový admin v
 * volunteerAdminAccess dostává VŠECHNA oprávnění a obchází
 * individuální výjimky — nejmenší přístup s ním nejde udělat.
 * Tenhle skript pro administrátora proto:
 *   1. ověří předpoklady (účet existuje, ověřený e-mail,
 *      schválená aktivní e-smlouva, platná školení
 *      safeguarding_basics + gdpr_privacy + content_review),
 *      nic z toho sám nevymýšlí ani nefalšuje — chybějící
 *      předpoklad vypíše a skončí bez zápisu,
 *   2. sníží systémovou roli na 'user' (jen s výslovným
 *      --demote-system-admin a jen když existuje jiný ověřený
 *      systémový admin, aby se správa nezamkla),
 *   3. udělí dobrovolnickou roli reviewer (content.read +
 *      content.review v základu) a individuální výjimky tak,
 *      aby účinná oprávnění byla PŘESNĚ:
 *        web.content.write, content.read, content.review
 *      (bez web.content.publish — vlastní obsah si Sofie
 *      neschválí ani nepublikuje; bez rolí, licencí a
 *      přepínačů — ty v katalogu oprávnění ani nejsou a
 *      systémová role user na ně nemá přístup),
 *   4. každou změnu zapíše do admin_audit_logu
 *      (sofie.editor.*) bez e-mailu a bez obsahu.
 * Každá akce Sofie nad obsahem (čtení, vytvoření, úprava,
 * odeslání ke schválení, náhled, revize, média) se audituje
 * v endpointu — viz server.mjs volunteer.content.*.
 *
 * Heslo se nikdy nezapisuje, negeneruje ani nemění.
 * Výchozí režim je dry-run (jen výpis plánu); zápis až --apply.
 *
 * Použití (admin, na serveru / nad kopií DB):
 *   node scripts/sofie-editor-access.mjs [--db cesta] [--email …]
 *   node scripts/sofie-editor-access.mjs --apply --demote-system-admin [--actor jmeno]
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  effectivePermissions,
  getPermissionOverrides,
  getVolunteerRole,
  grantVolunteerRole,
  permissionsForRole,
  setPermissionOverride,
} from "../server/volunteerAdmin.mjs";
import { getVolunteerAgreement, isVolunteerAgreementVersionValid } from "../server/volunteer.mjs";
import { permissionSafeguardingOk } from "../server/volunteerAdmin.mjs";

export const SOFIE_EDITOR_EMAIL = "sofie-test@tatovacesta.cz";
export const SOFIE_EDITOR_PERMISSIONS = ["web.content.write", "content.read", "content.review"];
const EDITOR_ROLE = "reviewer";

function audit(db, actor, action, target, detail) {
  db.prepare(
    "INSERT INTO admin_audit_log (actor, action, target, detail) VALUES (?, ?, ?, ?)",
  ).run(String(actor), action, target, detail ?? null);
}

/** Stav účtu a předpokladů; nic nezapisuje. */
export function inspectSofieEditor(db, email = SOFIE_EDITOR_EMAIL) {
  const user = db
    .prepare("SELECT id, email, role, email_verified_at AS emailVerifiedAt FROM users WHERE lower(email) = lower(?)")
    .get(email);
  if (!user) return { ok: false, problems: [`Účet ${email} v databázi není.`], user: null };
  const problems = [];
  if (user.emailVerifiedAt === null) problems.push("E-mail účtu není ověřený.");
  const agreement = getVolunteerAgreement(db, user.id);
  if (!agreement?.active || !isVolunteerAgreementVersionValid(agreement)) {
    problems.push("Chybí schválená aktivní e-smlouva dobrovolníka v aktuální verzi (schvaluje administrátor v Controlu).");
  }
  for (const permission of SOFIE_EDITOR_PERMISSIONS) {
    if (!permissionSafeguardingOk(db, user.id, permission)) {
      problems.push(`Chybí platné školení pro oprávnění ${permission} (safeguarding_basics, gdpr_privacy, content_review — eviduje koordinátor, skript ho nefalšuje).`);
    }
  }
  const otherAdmins = db
    .prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND email_verified_at IS NOT NULL AND id <> ?")
    .get(user.id).n;
  const role = getVolunteerRole(db, user.id);
  return {
    ok: problems.length === 0,
    problems,
    user: { id: user.id, email: user.email, systemRole: user.role, emailVerified: user.emailVerifiedAt !== null },
    otherVerifiedAdmins: Number(otherAdmins),
    volunteerRole: role?.role ?? null,
    overrides: getPermissionOverrides(db, user.id),
  };
}

/**
 * Plán výjimek: základ role reviewer + grant/revoke tak, aby
 * účinná sada byla přesně SOFIE_EDITOR_PERMISSIONS.
 */
export function sofieEditorOverridePlan() {
  const base = new Set(permissionsForRole(EDITOR_ROLE));
  const wanted = new Set(SOFIE_EDITOR_PERMISSIONS);
  const plan = [];
  for (const permission of wanted) {
    if (!base.has(permission)) plan.push({ permission, effect: "grant" });
  }
  for (const permission of base) {
    if (!wanted.has(permission)) plan.push({ permission, effect: "revoke" });
  }
  return plan;
}

/**
 * Provede nastavení. Bez apply jen vrací plán. Chyby vrací
 * { error } a nic částečně nezapisuje (předpoklady i brány
 * se ověří před první mutací).
 */
export function applySofieEditorAccess(db, options = {}) {
  const email = options.email ?? SOFIE_EDITOR_EMAIL;
  const actor = options.actor ?? "admin:seed-script";
  const apply = options.apply === true;
  const state = inspectSofieEditor(db, email);
  if (!state.user) return { error: { code: "user_not_found", problems: state.problems } };
  if (!state.ok) return { error: { code: "prerequisites_missing", problems: state.problems }, state };
  const plan = {
    email: state.user.email,
    userId: state.user.id,
    demoteSystemAdmin: state.user.systemRole === "admin",
    volunteerRole: EDITOR_ROLE,
    overrides: sofieEditorOverridePlan(),
    effectivePermissions: [...SOFIE_EDITOR_PERMISSIONS],
  };
  if (plan.demoteSystemAdmin) {
    if (options.demoteSystemAdmin !== true) {
      return {
        error: {
          code: "demote_confirmation_required",
          problems: ["Účet má systémovou roli admin, která obchází nejmenší přístup. Snížení na user potvrďte výslovně (--demote-system-admin)."],
        },
        state, plan,
      };
    }
    if (state.otherVerifiedAdmins < 1) {
      return {
        error: {
          code: "last_admin",
          problems: ["Není žádný jiný ověřený systémový admin — snížením by se správa zamkla. Nejdřív ověřte jiný admin účet."],
        },
        state, plan,
      };
    }
  }
  if (!apply) return { dryRun: true, state, plan };

  const changes = [];
  if (plan.demoteSystemAdmin) {
    db.prepare("UPDATE users SET role = 'user' WHERE id = ?").run(state.user.id);
    audit(db, actor, "sofie.editor.system_role_demoted", `user:${state.user.id}`, "admin->user");
    changes.push("system_role:admin->user");
  }
  const granted = grantVolunteerRole(db, state.user.id, EDITOR_ROLE, actor);
  if (granted.error) return { error: granted.error, state, plan, changes };
  if (granted.changed) {
    audit(db, actor, "sofie.editor.role_granted", `user:${state.user.id}`, EDITOR_ROLE);
    changes.push(`volunteer_role:${EDITOR_ROLE}`);
  }
  for (const { permission, effect } of plan.overrides) {
    const result = setPermissionOverride(db, state.user.id, permission, effect, actor);
    if (result.error) return { error: result.error, state, plan, changes };
    if (result.changed) {
      audit(db, actor, "sofie.editor.permission_override", `user:${state.user.id}`, `${permission}:${effect}`);
      changes.push(`${permission}:${effect}`);
    }
  }
  const effective = effectivePermissions(db, state.user.id, EDITOR_ROLE);
  audit(db, actor, "sofie.editor.access_applied", `user:${state.user.id}`,
    effective.permissions.join(","));
  return {
    applied: true, state, plan, changes,
    effectivePermissions: effective.permissions,
    blockedPermissions: effective.blockedPermissions,
  };
}

function parseArgs(argv) {
  const out = { apply: false, demoteSystemAdmin: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--apply") out.apply = true;
    else if (a === "--demote-system-admin") out.demoteSystemAdmin = true;
    else if (a === "--db") out.db = argv[++i];
    else if (a === "--email") out.email = argv[++i];
    else if (a === "--actor") out.actor = argv[++i];
    else if (a === "--help" || a === "-h") out.help = true;
    else throw new Error(`Neznámý argument: ${a}`);
  }
  return out;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Použití: node scripts/sofie-editor-access.mjs [--db cesta] [--email …] [--actor …] [--apply --demote-system-admin]");
    process.exit(0);
  }
  const dbPath = args.db ?? join(process.env.DATA_DIR ?? "./data", "maly-zachranar.db");
  if (!existsSync(dbPath)) {
    console.error(`Databáze ${dbPath} neexistuje. Zadejte --db cestu k backend DB.`);
    process.exit(2);
  }
  const db = new DatabaseSync(dbPath);
  try {
    const result = applySofieEditorAccess(db, args);
    console.log(JSON.stringify(result, null, 2));
    if (result.error) process.exit(1);
    if (result.dryRun) console.log("Dry-run: nic se nezapsalo. Zápis: přidejte --apply (a u admin účtu --demote-system-admin).");
  } finally {
    db.close();
  }
}
