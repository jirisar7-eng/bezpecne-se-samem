import { useCallback, useEffect, useState } from "react";
import {
  ENTITLEMENT_LABELS,
  LICENSE_GRACE_DAYS,
  fetchAdminLicenses,
  issueAdminLicense,
  revokeAdminLicense,
  type AdminLicense,
  type Entitlement,
  type LicenseAuditEntry,
  type LicenseEdition,
} from "../../../lib/license";

interface Props {
  base: string;
}

function licenseListStatus(license: AdminLicense): string {
  if (license.revokedAt || license.status === "revoked") return "zneplatněná";
  if (license.status === "valid") return "platná";
  if (license.status === "grace") return "po platnosti (ochranná lhůta)";
  if (license.status === "expired") return "vypršela";
  if (!license.expiresAt) return "platná";
  const expires = Date.parse(license.expiresAt);
  const now = Date.now();
  if (now <= expires) return "platná";
  if (now <= expires + LICENSE_GRACE_DAYS * 24 * 60 * 60 * 1000) {
    return "po platnosti (ochranná lhůta)";
  }
  return "vypršela";
}

function kindLabel(kind: string): string {
  if (kind === "school") return "škola";
  if (kind === "sponsor") return "sponzor";
  return kind;
}

/**
 * Administrace bezplatných licencí (1.19.0) — jen role admin
 * (obrazovku ukazuje jen admin a server roli ověřuje znovu).
 * Vydání licence pro školu/sponzora, token ke zkopírování,
 * seznam se zneplatněním a audit log.
 */
export default function AdminLicenses({ base }: Props) {
  const [licenses, setLicenses] = useState<AdminLicense[]>([]);
  const [audit, setAudit] = useState<LicenseAuditEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [edition, setEdition] = useState<LicenseEdition>("GRANTED_PARTNER");
  const [kind, setKind] = useState("school");
  const [holderName, setHolderName] = useState("");
  const [holderEmail, setHolderEmail] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [issuedToken, setIssuedToken] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchAdminLicenses(base);
      setLicenses(data.licenses);
      setAudit(data.audit);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Licence se nepodařilo načíst.");
    } finally {
      setLoaded(true);
    }
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const issue = async () => {
    if (busy || !holderName.trim()) return;
    setBusy(true);
    setMsg(null);
    setIssuedToken(null);
    try {
      const result = await issueAdminLicense(base, {
        edition,
        kind,
        holderName: holderName.trim(),
        ...(holderEmail.trim() ? { holderEmail: holderEmail.trim() } : {}),
        ...(expiresAt ? { expiresAt } : {}),
      });
      setIssuedToken(result.token);
      setMsg("Licence vydána. Token zkopírujte a pošlete držiteli; znovu se nemusí zobrazit.");
      setHolderName("");
      setHolderEmail("");
      setExpiresAt("");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Vydání licence se nezdařilo.");
    } finally {
      setBusy(false);
    }
  };

  const copyToken = async () => {
    if (!issuedToken) return;
    try {
      await navigator.clipboard.writeText(issuedToken);
      setMsg("Token zkopírován.");
    } catch {
      setMsg("Kopírování se nepodařilo, token označte a zkopírujte ručně.");
    }
  };

  const revoke = async (license: AdminLicense) => {
    if (busy) return;
    if (
      !window.confirm(
        `Opravdu zneplatnit licenci držitele ${license.holderName}? Funkce navíc přestanou platit, základní funkce zůstanou zdarma.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await revokeAdminLicense(base, license.id);
      setMsg("Licence zneplatněná.");
      await load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Zneplatnění licence se nezdařilo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Licence pro školy a partnery">
      <h3>Licence pro školy a partnery</h3>
      <p className="sub">
        Vydání bezplatné licence GRANTED_PARTNER pro školu nebo sponzora.
        Token po vydání pošlete držiteli; vloží ho v nastavení Účet rodiče (Synthesis ID)
        na stránce Licence. Všechny edice jsou zdarma.
      </p>
      {msg && (
        <p className="sub" role="status">
          {msg}
        </p>
      )}

      <label htmlFor="admin-license-edition">Edice</label>
      <select
        id="admin-license-edition"
        value={edition}
        onChange={(e) => setEdition(e.target.value as LicenseEdition)}
      >
        <option value="GRANTED_PARTNER">GRANTED_PARTNER — škola / partner (zdarma)</option>
        <option value="COMMUNITY">COMMUNITY — základní (zdarma)</option>
      </select>
      <label htmlFor="admin-license-kind">Druh</label>
      <select id="admin-license-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="school">Škola</option>
        <option value="sponsor">Sponzor</option>
      </select>
      <label htmlFor="admin-license-holder">Držitel (název školy nebo partnera)</label>
      <input
        id="admin-license-holder"
        type="text"
        value={holderName}
        onChange={(e) => setHolderName(e.target.value)}
        placeholder="Například Základní škola…"
        autoComplete="off"
      />
      <label htmlFor="admin-license-email">E-mail držitele (nepovinný)</label>
      <input
        id="admin-license-email"
        type="email"
        value={holderEmail}
        onChange={(e) => setHolderEmail(e.target.value)}
        placeholder="skola@example.cz"
        autoComplete="off"
      />
      <label htmlFor="admin-license-expires">
        Platnost do (nepovinné, prázdné = bez omezení)
      </label>
      <input
        id="admin-license-expires"
        type="date"
        value={expiresAt}
        onChange={(e) => setExpiresAt(e.target.value)}
      />
      <button
        type="button"
        className="btn"
        disabled={busy || !holderName.trim()}
        onClick={() => void issue()}
      >
        Vydat licenci
      </button>

      {issuedToken && (
        <div className="card">
          <label htmlFor="admin-license-token">Token vydané licence</label>
          <textarea
            id="admin-license-token"
            value={issuedToken}
            readOnly
            rows={4}
            data-no-translate
            onFocus={(e) => e.target.select()}
          />
          <button type="button" className="btn" onClick={() => void copyToken()}>
            Zkopírovat token
          </button>
        </div>
      )}

      <h3>Vydané licence ({licenses.length})</h3>
      {!loaded && <p className="sub">Načítám licence…</p>}
      {loaded && licenses.length === 0 && <p className="sub">Zatím žádná vydaná licence.</p>}
      {licenses.map((license) => {
        const status = licenseListStatus(license);
        return (
          <div key={license.id} className="card">
            <p>
              <b>{license.holderName}</b> — {license.edition}
              {license.kind ? ` · ${kindLabel(license.kind)}` : ""} · {status}
            </p>
            <p className="sub">
              {license.holderEmail && <>{license.holderEmail} · </>}
              platnost do:{" "}
              {license.expiresAt
                ? new Date(license.expiresAt).toLocaleDateString("cs-CZ")
                : "bez omezení"}
              {license.entitlements.length > 0 && (
                <>
                  {" "}
                  ·{" "}
                  {license.entitlements
                    .map((e) => ENTITLEMENT_LABELS[e as Entitlement] ?? e)
                    .join(", ")}
                </>
              )}
            </p>
            {status !== "zneplatněná" && (
              <button
                type="button"
                className="btn ghost"
                disabled={busy}
                onClick={() => void revoke(license)}
              >
                Zneplatnit licenci
              </button>
            )}
          </div>
        );
      })}

      <h3>Audit log licencí</h3>
      {audit.length === 0 && <p className="sub">Zatím žádný záznam o licencích.</p>}
      {audit.map((entry, index) => (
        <p key={entry.id || index} className="sub">
          {entry.createdAt} · {entry.actor} · {entry.action}
          {entry.target ? ` · ${entry.target}` : ""}
          {entry.detail ? ` · ${entry.detail}` : ""}
        </p>
      ))}
    </section>
  );
}
