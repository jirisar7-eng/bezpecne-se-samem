import { useEffect, useState } from "react";
import {
  acceptTeacherInvite,
  createProfileTransferConsent,
  fetchLicenseRequests,
  fetchMe,
  fetchOrganization,
  inviteTeacher,
  removeTeacher,
  resendLicenseVerification,
  resendTeacherInvite,
  requestLicense,
  requestProfileLimit,
  revokeProfileTransferConsent,
  updateSchoolAiSettings,
  updateUsageTypes,
} from "../../../lib/serverAi";
import type {
  LicenseRequestInfo,
  OrganizationMember,
  ProfileTransferConsent,
  ProfileTransferLegalBasisType,
} from "../../../lib/serverAi";
import { loadProfilesAndSettings } from "../../../lib/profiles";
import { USAGE_TYPES, loadLocalUsageTypes, takePendingUsageTypes } from "../../../lib/usageTypes";
import type { OrganizationInfo, UsageType } from "../../../lib/usageTypes";
import UsageTypesPicker from "./UsageTypesPicker";

/**
 * Způsob užívání, licence a limity profilů v nastavení účtu:
 * změna typu užívání, žádost o licenci škola/kroužek/organizace,
 * žádost o navýšení limitu zdarma, správa učitelů školy a
 * pravidla školy pro AI. Komunikace s uživateli = tickety.
 */
export default function SettingsAccountUsage({
  base,
  language,
}: {
  base: string;
  language?: "cs" | "sk";
}) {
  const [usageTypes, setUsageTypes] = useState<UsageType[]>(() => loadLocalUsageTypes());
  const [profileLimit, setProfileLimit] = useState<number | null>(null);
  const [organization, setOrganization] = useState<OrganizationInfo | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [requests, setRequests] = useState<LicenseRequestInfo[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [orgName, setOrgName] = useState("");
  const [orgType, setOrgType] = useState<UsageType>("school");
  const [limitCount, setLimitCount] = useState(8);
  const [limitReason, setLimitReason] = useState("");
  const [teacherEmail, setTeacherEmail] = useState("");
  // Převod profilů třídy (P1-3): brána, souhlasy, výběr učitele.
  const [profileTransferEnabled, setProfileTransferEnabled] = useState(false);
  const [transferConsents, setTransferConsents] = useState<ProfileTransferConsent[]>([]);
  const [localProfiles] = useState(() => {
    try { return loadProfilesAndSettings().profiles.profiles; } catch { return []; }
  });
  const [selectedProfileIds, setSelectedProfileIds] = useState<string[]>([]);
  const [includeCrisisCard, setIncludeCrisisCard] = useState(false);
  const [deleteFromTeacher, setDeleteFromTeacher] = useState(false);
  const [legalBasisType, setLegalBasisType] =
    useState<ProfileTransferLegalBasisType>("parental_consent");
  const [legalBasisReference, setLegalBasisReference] = useState("");

  const refresh = async () => {
    const me = await fetchMe(base);
    if (me) {
      if (me.usageTypes) setUsageTypes(me.usageTypes);
      setProfileLimit(me.profileLimit);
      setOrganization(me.organization);
    }
    setRequests(await fetchLicenseRequests(base));
    const org = await fetchOrganization(base);
    setOrganization(org.organization);
    setMembers(org.members);
    setProfileTransferEnabled(org.profileTransferEnabled);
    setTransferConsents(org.transferConsents);
  };

  useEffect(() => {
    void (async () => {
      // Výběr z registrace přes Google se uloží po přihlášení.
      const pending = takePendingUsageTypes();
      if (pending.length) {
        try { await updateUsageTypes(base, pending); } catch { /* ukáže se v UI níže */ }
      }
      await refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    try {
      setMsg(await fn());
      await refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Akce se nezdařila.");
    } finally {
      setBusy(false);
    }
  };

  // Pozvánka učitele chodí tokenem ve fragmentu (P1-5); starý
  // query tvar se čte jako záloha. Token se z adresy hned maže.
  const [inviteToken] = useState<string | null>(() =>
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.hash.replace(/^#/, "")).get("pozvanka-ucitele") ??
        new URLSearchParams(window.location.search).get("pozvanka-ucitele")
      : null,
  );
  useEffect(() => {
    if (!inviteToken || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    params.delete("pozvanka-ucitele");
    window.history.replaceState(
      null, "",
      window.location.pathname + (params.toString() ? `?${params.toString()}` : ""),
    );
  }, [inviteToken]);

  return (
    <div className="card">
      <h3>Způsob užívání a licence</h3>
      <p className="sub">
        Licence je zdarma pro všechny způsoby užívání. Doma hned do
        5 profilů, škola po schválení 30 profilů na učitele (celá
        třída), kroužek a organizace po schválení podle návrhu 30.
        O víc lze zdarma požádat níže.
        {profileLimit !== null && <> Váš současný limit: <b>{profileLimit} profilů</b>.</>}
      </p>
      {inviteToken && (
        <div className="row">
          <button
            type="button"
            className="btn small"
            disabled={busy}
            onClick={() => void run(async () => {
              await acceptTeacherInvite(base, inviteToken);
              return "Pozvánka přijatá. Účet je spojený se školní licencí.";
            })}
          >
            Přijmout pozvánku učitele
          </button>
        </div>
      )}
      <UsageTypesPicker value={usageTypes} onChange={setUsageTypes} language={language} />
      <div className="row">
        <button
          type="button"
          className="btn small"
          disabled={busy || usageTypes.length === 0}
          onClick={() => void run(async () => {
            const result = await updateUsageTypes(base, usageTypes);
            return result.pendingLicenseTypes.length
              ? "Uloženo. Škola/kroužek/organizace čeká na schválení administrátorem; do té doby platí domácí limit."
              : "Způsob užívání uložený.";
          })}
        >
          Uložit způsob užívání
        </button>
      </div>

      <h4>Žádost o licenci škola / kroužek / organizace</h4>
      <p className="hint-text">
        Škola se registruje školním e-mailem na doméně školy
        (např. Microsoft 365 / Google Workspace školy). Žádost z
        osobního e-mailu posoudí administrátor ručně. Každá škola
        může mít vlastní pravidla pro práci s AI a poskytovatelé AI
        můžou pro školy a kroužky stanovovat vlastní podmínky, které
        mají přednost — ověřte si podmínky svého poskytovatele AI.
        Pro školní užívání je potřeba souhlas zákonného zástupce
        podle pravidel školy; do AI nepatří osobní údaje dětí.
      </p>
      <label htmlFor="usage-org-type">Typ užívání</label>
      <select
        id="usage-org-type"
        value={orgType}
        onChange={(e) => setOrgType(e.target.value as UsageType)}
      >
        {USAGE_TYPES.filter((t) => t.approvalRequired).map((t) => (
          <option key={t.key} value={t.key}>
            {language === "sk" ? t.labelSk : t.labelCs}
          </option>
        ))}
      </select>
      <label htmlFor="usage-org-name">Název školy / kroužku / organizace</label>
      <input
        id="usage-org-name"
        value={orgName}
        onChange={(e) => setOrgName(e.target.value)}
        placeholder="Např. ZŠ a MŠ Příklad"
      />
      <div className="row">
        <button
          type="button"
          className="btn small"
          disabled={busy || orgName.trim().length < 2}
          onClick={() => void run(async () => {
            await requestLicense(base, orgType, orgName.trim(), undefined, language);
            return "Žádost o licenci odeslaná. Výsledek pošleme e-mailem; komunikace běží přes ticket.";
          })}
        >
          Požádat o licenci zdarma
        </button>
      </div>
      {requests.length > 0 && (
        <ul>
          {requests.map((r) => (
            <li key={r.id}>
              {r.organizationName} ({r.usageType}):{" "}
              {r.status === "pending" ? "čeká na schválení" : r.status === "approved" ? "schváleno" : "zamítnuto"}
              {r.decisionReason ? ` — ${r.decisionReason}` : ""}
              {r.status === "pending" && !r.emailVerifiedAt && (
                <>
                  {" "}
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={busy}
                    onClick={() => void run(() => resendLicenseVerification(base, r.id, language))}
                  >
                    Poslat nový ověřovací odkaz
                  </button>
                  <span className="hint-text"> Odkaz platí 7 dní; nový starý zneplatní.</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <h4>Požádat o víc profilů zdarma</h4>
      <label htmlFor="usage-limit-count">Požadovaný počet profilů</label>
      <input
        id="usage-limit-count"
        type="number"
        min={2}
        max={500}
        value={limitCount}
        onChange={(e) => setLimitCount(Number(e.target.value))}
      />
      <label htmlFor="usage-limit-reason">Důvod</label>
      <textarea
        id="usage-limit-reason"
        value={limitReason}
        onChange={(e) => setLimitReason(e.target.value)}
        rows={3}
        placeholder="Např. máme doma šest dětí…"
      />
      <div className="row">
        <button
          type="button"
          className="btn small"
          disabled={busy || limitReason.trim().length < 10}
          onClick={() => void run(() => requestProfileLimit(base, limitCount, limitReason.trim()))}
        >
          Požádat o navýšení
        </button>
      </div>

      {organization && (
        <>
          <h4>{organization.name} — školní licence</h4>
          <p className="hint-text">
            {organization.maxTeachers} učitelů × {organization.profilesPerTeacher} žáků
            = až {organization.totalProfileLimit} profilů celkem. Každý učitel
            vidí jen své třídy a profily; děti mezi učiteli jsou oddělené.
            Vaše role: {organization.memberRole === "admin" ? "správce školy" : "učitel"}
            {" "}({organization.emailType === "personal" ? "osobní e-mail spojený se školou" : "školní e-mail"}).
            AI pro třídu: {organization.aiEnabled ? "zapnutá" : "vypnutá podle pravidel školy"}
            {organization.aiSupervisionRequired ? ", jen pod dohledem učitele" : ""}.
          </p>
          {members.length > 0 && (
            <ul>
              {members.map((m) => (
                <li key={m.id}>
                  {m.email} — {m.role === "admin" ? "správce" : "učitel"},{" "}
                  {m.emailType === "personal" ? "osobní e-mail" : "školní e-mail"},{" "}
                  {m.status === "active" ? "aktivní" : m.status === "invited" ? "pozvaný" : "odebraný"}
                  {organization.memberRole === "admin" && m.role === "teacher" && m.status === "invited" && (
                    <button
                      type="button"
                      className="btn ghost small"
                      disabled={busy}
                      onClick={() => void run(() => resendTeacherInvite(base, m.id, language))}
                    >
                      Poslat pozvánku znovu
                    </button>
                  )}
                  {organization.memberRole === "admin" && m.role === "teacher" && m.status === "active" && (
                    transferConsents.some((c) => c.memberId === m.id && c.status === "active")
                      ? " — souhlas s převodem profilů udělený"
                      : " — bez souhlasu s převodem profilů"
                  )}
                  {organization.memberRole === "admin" && m.role === "teacher" && m.status !== "removed" && (
                    <button
                      type="button"
                      className="btn ghost small"
                      disabled={busy}
                      onClick={() => void run(async () => {
                        if (!window.confirm("Odebrat učitele bez převodu profilů? Data třídy zůstanou na účtu učitele, nic se nezkopíruje ani nesmaže.")) {
                          return "Odebrání zrušeno.";
                        }
                        await removeTeacher(base, m.id, false);
                        return "Učitel odebraný bez převodu; přístup ke školní licenci zanikl, data třídy zůstala učiteli.";
                      })}
                    >
                      Odebrat bez převodu
                    </button>
                  )}
                  {organization.memberRole === "admin" && m.role === "teacher" && m.status === "active" && (
                    <button
                      type="button"
                      className="btn ghost small"
                      disabled={busy || !profileTransferEnabled ||
                        !transferConsents.some((c) => c.memberId === m.id && c.status === "active") ||
                        legalBasisReference.trim().length < 3}
                      onClick={() => void run(async () => {
                        const result = await removeTeacher(base, m.id, true, {
                          type: legalBasisType,
                          reference: legalBasisReference.trim(),
                        });
                        return `Učitel odebraný a profily převedené správci školy (${result.transferredCount ?? 0} převedeno, ${result.skippedCount ?? 0} přeskočeno). Převedené profily se odstranily z účtu učitele.`;
                      })}
                    >
                      Odebrat a převést profily
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h4>Převod profilů třídy na správce školy</h4>
          {!profileTransferEnabled && (
            <p className="hint-text">
              Převod profilů dětí mezi účty je dočasně vypnutý do právní revize.
              Bez převodu data třídy zůstávají na účtu učitele a nic se nekopíruje.
              Až bude převod zapnutý, půjde jen s evidovaným souhlasem učitele
              a doloženým právním základem vůči rodičům.
            </p>
          )}
          {organization.memberRole === "admin" && profileTransferEnabled && (
            <>
              <p className="hint-text">
                Převod vyžaduje platný souhlas učitele (vidíte u učitele výše)
                a doložený právní základ vůči rodičům. Krizová karta a adresa
                se přenesou jen tehdy, když to učitel v souhlasu výslovně povolil.
                Převedené profily se po převodu odstraní z účtu učitele, aby
                údaje dětí nebyly ve dvou kopiích.
              </p>
              <label htmlFor="usage-legal-basis-type">Právní základ vůči rodičům</label>
              <select
                id="usage-legal-basis-type"
                value={legalBasisType}
                onChange={(e) => setLegalBasisType(e.target.value as ProfileTransferLegalBasisType)}
              >
                <option value="parental_consent">Souhlas zákonných zástupců</option>
                <option value="school_legal_obligation">Právní povinnost školy</option>
                <option value="public_task">Veřejný úkol</option>
                <option value="legitimate_interests">Oprávněný zájem</option>
                <option value="contract">Smlouva</option>
                <option value="other_documented">Jiný doložený základ</option>
              </select>
              <label htmlFor="usage-legal-basis-reference">Odkaz na doložení (např. číslo dokumentu školy)</label>
              <input
                id="usage-legal-basis-reference"
                value={legalBasisReference}
                onChange={(e) => setLegalBasisReference(e.target.value)}
                placeholder="Např. souhlasy-rodicu-2026-12"
              />
            </>
          )}
          {organization.memberRole === "teacher" && (
            <>
              <p className="hint-text">
                Správce školy může převzít profily vaší třídy jen s vaším
                výslovným souhlasem pro vybrané synchronizované profily
                (platí 30 dní, jednorázově, jde odvolat) a s doloženým
                právním základem vůči rodičům. Bez souhlasu se nic nekopíruje.
                Rodič může podat námitku nebo požádat o výmaz přes ticket.
              </p>
              {localProfiles.length > 0 ? (
                <ul>
                  {localProfiles.map((profile) => (
                    <li key={profile.id}>
                      <label>
                        <input
                          type="checkbox"
                          checked={selectedProfileIds.includes(profile.id)}
                          onChange={(e) => setSelectedProfileIds((prev) =>
                            e.target.checked
                              ? [...prev, profile.id]
                              : prev.filter((id) => id !== profile.id))}
                        />{" "}
                        {profile.name}
                      </label>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="hint-text">V tomto zařízení nejsou žádné profily k výběru.</p>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={includeCrisisCard}
                  onChange={(e) => setIncludeCrisisCard(e.target.checked)}
                />{" "}
                Převést i krizovou kartu a adresu vybraných profilů
              </label>
              <br />
              <label>
                <input
                  type="checkbox"
                  checked={deleteFromTeacher}
                  onChange={(e) => setDeleteFromTeacher(e.target.checked)}
                />{" "}
                Souhlasím, že se převedené profily po převodu odstraní z mého účtu
                (včetně synchronizovaných zařízení), aby údaje dětí nebyly ve dvou kopiích
              </label>
              <div className="row">
                <button
                  type="button"
                  className="btn small"
                  disabled={busy || selectedProfileIds.length === 0 || !deleteFromTeacher}
                  onClick={() => void run(async () => {
                    await createProfileTransferConsent(base, {
                      organizationId: organization.id,
                      profileIds: selectedProfileIds,
                      includeCrisisCard,
                      deleteFromTeacher,
                      language,
                    });
                    return "Souhlas s převodem vybraných profilů uložený na 30 dní. Jde ho níže odvolat.";
                  })}
                >
                  Udělit souhlas s převodem
                </button>
              </div>
              {transferConsents.length > 0 && (
                <ul>
                  {transferConsents.map((consent) => (
                    <li key={consent.id}>
                      Souhlas: {consent.profileCount} profilů,{" "}
                      {consent.includeCrisisCard ? "včetně krizové karty" : "bez krizové karty a adresy"},{" "}
                      stav {consent.status === "active" ? "aktivní" : consent.status === "consumed" ? "použitý" : consent.status === "revoked" ? "odvolaný" : "vypršelý"}
                      {consent.status === "active" && (
                        <button
                          type="button"
                          className="btn ghost small"
                          disabled={busy}
                          onClick={() => void run(async () => {
                            await revokeProfileTransferConsent(base, consent.id);
                            return "Souhlas s převodem odvolaný.";
                          })}
                        >
                          Odvolat souhlas
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {organization.memberRole === "admin" && (
            <>
              <label htmlFor="usage-teacher-email">Pozvat učitele (školní i osobní e-mail)</label>
              <p className="hint-text">Pozvánka platí 14 dní. Po vypršení ji tlačítkem u učitele pošlete znovu; starý odkaz tím přestane platit.</p>
              <input
                id="usage-teacher-email"
                type="email"
                value={teacherEmail}
                onChange={(e) => setTeacherEmail(e.target.value)}
                placeholder="ucitel@skola.cz"
              />
              <div className="row">
                <button
                  type="button"
                  className="btn small"
                  disabled={busy || !teacherEmail.includes("@")}
                  onClick={() => void run(async () => {
                    const message = await inviteTeacher(base, teacherEmail.trim(), language);
                    setTeacherEmail("");
                    return message;
                  })}
                >
                  Pozvat učitele
                </button>
              </div>
              <h4>Pravidla školy pro AI</h4>
              <p className="hint-text">
                Každá škola si nastavuje vlastní pravidla pro práci
                s AI. Učitel za dodržování školních pravidel odpovídá.
                Podmínky poskytovatele AI mají přednost.
              </p>
              <div className="row">
                <button
                  type="button"
                  className="btn small"
                  disabled={busy}
                  onClick={() => void run(async () => {
                    await updateSchoolAiSettings(base, !organization.aiEnabled, organization.aiSupervisionRequired);
                    return organization.aiEnabled ? "AI pro třídu vypnutá." : "AI pro třídu zapnutá.";
                  })}
                >
                  {organization.aiEnabled ? "Vypnout AI pro třídu" : "Zapnout AI pro třídu"}
                </button>
                <button
                  type="button"
                  className="btn ghost small"
                  disabled={busy}
                  onClick={() => void run(async () => {
                    await updateSchoolAiSettings(base, organization.aiEnabled, !organization.aiSupervisionRequired);
                    return organization.aiSupervisionRequired
                      ? "Dohled učitele už není vyžadovaný."
                      : "AI jen pod dohledem učitele.";
                  })}
                >
                  {organization.aiSupervisionRequired ? "Zrušit povinný dohled" : "Jen pod dohledem učitele"}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
