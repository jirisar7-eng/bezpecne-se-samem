/**
 * Hromadné operace v Synthesis Controlu (16. 12. 2026,
 * odložené z etap Controlu): výběr více ticketů/podnětů a
 * hromadná změna stavu / přiřazení / rozhodnutí, vždy jen
 * podle stejných RBAC oprávnění jako jednotlivá akce
 * (tickets.status, tickets.note, feedback.decide, resp.
 * administrátor Controlu). Hromadné operace nedávají žádné
 * nové oprávnění — jen stejnou akci nad více položkami.
 *
 * Bezpečnostní pravidla:
 * - dávka je atomická: nejdřív se ověří všechny položky,
 *   jeden neplatný prvek odmítne celou dávku a nic se
 *   nezmění (žádné částečné provedení);
 * - server vyžaduje výslovné potvrzení (confirm: true),
 *   stejně jako mazání v Controlu;
 * - nejvýš 50 položek v dávce, duplicity se sloučí;
 * - žádné hromadné mazání a žádná hromadná odpověď
 *   e-mailem — ty zůstávají jen jednotlivé;
 * - audit zapisuje volající po položkách bez obsahu zpráv
 *   a bez kontaktů (jen id a stav/řešitel).
 */

export const BULK_MAX_ITEMS = 50;

function bulkError(status, code, error, extra = {}) {
  return { error: { status, code, error, ...extra } };
}

/**
 * Ověří tělo dávky: confirm + ids. Vrací { ids } (unikátní,
 * v pořadí zadání) nebo { error } pro odpověď handleru.
 */
export function parseBulkRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return bulkError(400, "bulk_invalid", "Neplatné tělo hromadné operace.");
  }
  if (body.confirm !== true) {
    return bulkError(
      409, "confirmation_required",
      "Hromadná operace vyžaduje výslovné potvrzení.",
    );
  }
  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    return bulkError(400, "bulk_invalid", "Vyberte aspoň jednu položku.");
  }
  if (body.ids.length > BULK_MAX_ITEMS) {
    return bulkError(
      400, "bulk_too_large",
      `Hromadně jde zpracovat nejvýš ${BULK_MAX_ITEMS} položek najednou.`,
    );
  }
  const ids = [];
  for (const raw of body.ids) {
    const id = Number(raw);
    if (!Number.isInteger(id) || id <= 0) {
      return bulkError(400, "bulk_invalid", "Neplatné id položky v dávce.");
    }
    if (!ids.includes(id)) ids.push(id);
  }
  return { ids };
}

function rejected(invalidIds, error) {
  return bulkError(409, "bulk_rejected", error, { invalidIds });
}

/**
 * Hromadná změna stavu ticketů. Stejná sémantika jako
 * jednotlivá akce: vyřízení smaže e-mail odesílatele a
 * nastaví resolved_at, ostatní stavy resolved_at mažou
 * (smazaný e-mail se vrácením stavu neobnoví).
 */
export function bulkTicketStatus(db, ids, status, ticketStatuses) {
  if (typeof status !== "string" || !ticketStatuses.includes(status)) {
    return bulkError(400, "bulk_invalid", "Neplatný stav ticketu.");
  }
  const found = new Map(
    db.prepare(
      `SELECT id, status FROM tickets WHERE id IN (${ids.map(() => "?").join(",")})`,
    ).all(...ids).map((r) => [r.id, r]),
  );
  const invalidIds = ids
    .filter((id) => !found.has(id))
    .map((id) => ({ id, reason: "not_found" }));
  if (invalidIds.length) {
    return rejected(
      invalidIds,
      "Některé tickety už neexistují; dávka se neprovedla, načtěte seznam znovu.",
    );
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const update = status === "resolved"
      ? db.prepare(
          "UPDATE tickets SET status = 'resolved', email = NULL, resolved_at = datetime('now') WHERE id = ?",
        )
      : db.prepare("UPDATE tickets SET status = ?, resolved_at = NULL WHERE id = ?");
    for (const id of ids) {
      if (status === "resolved") update.run(id);
      else update.run(status, id);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { updatedIds: ids };
}

/**
 * Hromadné přiřazení ticketů. Oprávněnost řešitele (účinné
 * tickets.read vč. školení a ověření totožnosti) ověřuje
 * volající stejně jako u jednotlivého přiřazení a předá
 * assigneeEligible; vyřízený ticket přiřadit nejde.
 * Přiřazení nového ticketu ho posune na „v řešení“ jako
 * jednotlivá akce; zrušení přiřazení stav nemění.
 */
export function bulkTicketAssign(db, ids, assigneeId, { assigneeEligible } = {}) {
  if (assigneeId !== null && (!Number.isInteger(assigneeId) || assigneeId <= 0)) {
    return bulkError(400, "bulk_invalid", "Neplatný řešitel ticketu.");
  }
  if (assigneeId !== null && !assigneeEligible) {
    return bulkError(
      409, "assignee_not_eligible",
      "Řešitelem může být jen ověřený dospělý účet s účinným oprávněním tickets.read (vč. školení a ověření totožnosti).",
    );
  }
  const found = new Map(
    db.prepare(
      `SELECT id, status FROM tickets WHERE id IN (${ids.map(() => "?").join(",")})`,
    ).all(...ids).map((r) => [r.id, r]),
  );
  const invalidIds = [];
  for (const id of ids) {
    const row = found.get(id);
    if (!row) invalidIds.push({ id, reason: "not_found" });
    else if (row.status === "resolved") invalidIds.push({ id, reason: "already_resolved" });
  }
  if (invalidIds.length) {
    return rejected(
      invalidIds,
      "Některé tickety už neexistují nebo jsou vyřízené; dávka se neprovedla, načtěte seznam znovu.",
    );
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const update = db.prepare(
      "UPDATE tickets SET assigned_to = ?, status = CASE WHEN status = 'new' AND ? IS NOT NULL THEN 'in_progress' ELSE status END WHERE id = ?",
    );
    for (const id of ids) update.run(assigneeId, assigneeId, id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { updatedIds: ids };
}

/**
 * Hromadné rozhodnutí o podnětech (schválení/zamítnutí).
 * Jen čekající podněty, stejně jako jednotlivá akce;
 * po rozhodnutí se kontakt maže. Veřejně se ukáže dál jen
 * schválený podnět se souhlasem se zveřejněním, bez kontaktu.
 */
export function bulkFeedbackDecide(db, ids, action) {
  if (action !== "approve" && action !== "reject") {
    return bulkError(400, "bulk_invalid", "Neplatné rozhodnutí o podnětu.");
  }
  const status = action === "approve" ? "approved" : "rejected";
  const found = new Map(
    db.prepare(
      `SELECT id, status FROM feedback WHERE id IN (${ids.map(() => "?").join(",")})`,
    ).all(...ids).map((r) => [r.id, r]),
  );
  const invalidIds = [];
  for (const id of ids) {
    const row = found.get(id);
    if (!row) invalidIds.push({ id, reason: "not_found" });
    else if (row.status !== "pending") invalidIds.push({ id, reason: "not_pending" });
  }
  if (invalidIds.length) {
    return rejected(
      invalidIds,
      "Některé podněty už neexistují nebo jsou vyřízené; dávka se neprovedla, načtěte seznam znovu.",
    );
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const update = db.prepare(
      "UPDATE feedback SET status = ?, decided_at = datetime('now'), contact = NULL WHERE id = ? AND status = 'pending'",
    );
    for (const id of ids) update.run(status, id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return { updatedIds: ids };
}
