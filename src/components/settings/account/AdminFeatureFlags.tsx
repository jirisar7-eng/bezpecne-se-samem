import { useCallback, useEffect, useState } from "react";
import {
  fetchAdminFeatureFlags,
  setAdminFeatureFlag,
  setAdminFeatureOverride,
  setAdminFeatureOverrideAll,
  type AdminFeatureOverride,
  type AdminOverrideState,
  type FeatureFlag,
  type FeatureFlagAuditEntry,
  type FeatureFlagKey,
  type FeatureResolverMeta,
} from "../../../lib/featureFlags";

interface Props { base: string; }

function auditDetailText(detail: string | null): string {
  if (!detail) return "";
  if (detail === "on") return "zapnuto";
  if (detail === "off") return "vypnuto";
  return detail.replace("off->on", "vypnuto → zapnuto").replace("on->off", "zapnuto → vypnuto");
}

function resolverText(resolver: FeatureResolverMeta | null): string {
  if (!resolver) return "Stav resolveru zatím není známý.";
  const modeText: Record<string, string> = {
    control: "Synthesis Control odpovídá",
    "last-verified": "platí poslední ověřená konfigurace Controlu",
    "fail-closed": "Control není ověřený — citlivé funkce jsou zavřené (fail-closed)",
    "local-only": "Control je výslovně vypnutý, platí jen místní přepínače",
  };
  const parts = [modeText[resolver.mode] ?? resolver.mode];
  if (resolver.verifiedAt) parts.push(`ověřeno ${resolver.verifiedAt}`);
  if (resolver.ageSeconds !== null) parts.push(`stáří ${resolver.ageSeconds} s`);
  if (resolver.stale) parts.push("konfigurace je zastaralá");
  if (resolver.lastError) parts.push(`poslední chyba: ${resolver.lastError}`);
  return parts.join(" · ");
}

/**
 * Administrace přepínačů funkcí (1.19.0, QA-001/002 v 1.19.2) —
 * jen role admin. Zobrazuje potvrzený místní stav i účinný stav
 * z backend Feature Resolveru (místní AND Synthesis Control),
 * neuloženou změnu odlišuje, po chybě se vrací k potvrzenému
 * stavu a rozpor mezi místním a účinným stavem výslovně hlásí.
 */
export default function AdminFeatureFlags({ base }: Props) {
  const [flags, setFlags] = useState<FeatureFlag[]>([]);
  const [effective, setEffective] = useState<Record<FeatureFlagKey, boolean> | null>(null);
  // Osobní odemčení jen pro můj admin účet (15. 12. 2026).
  const [myOverrides, setMyOverrides] = useState<AdminFeatureOverride[]>([]);
  const [effectiveForMe, setEffectiveForMe] = useState<Record<FeatureFlagKey, boolean> | null>(null);
  const [adminOverride, setAdminOverride] = useState<AdminOverrideState>({ active: false, keys: [] });
  const [pendingOverrideConfirm, setPendingOverrideConfirm] = useState<{ flag: FeatureFlag; next: boolean } | null>(null);
  const [pendingOverrideAll, setPendingOverrideAll] = useState<boolean | null>(null);
  const [savingOverride, setSavingOverride] = useState<FeatureFlagKey | "all" | null>(null);
  const [resolver, setResolver] = useState<FeatureResolverMeta | null>(null);
  const [audit, setAudit] = useState<FeatureFlagAuditEntry[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<FeatureFlag | null>(null);
  const [saving, setSaving] = useState<{ key: FeatureFlagKey; next: boolean } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [msgKind, setMsgKind] = useState<"ok" | "error" | "info">("info");
  const [loading, setLoading] = useState(true);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const [stale, setStale] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminFeatureFlags(base);
      setFlags(data.flags);
      setEffective(data.effective);
      setMyOverrides(data.myOverrides);
      setEffectiveForMe(data.effectiveForMe);
      setAdminOverride(data.adminOverride);
      setResolver(data.resolver);
      setAudit(data.audit);
      setLastSyncAt(new Date());
      setStale(false);
      return data;
    } catch (e) {
      setStale(true);
      setMsgKind("error");
      setMsg(
        `${e instanceof Error ? e.message : "Přepínače se nepodařilo načíst."}` +
          (lastSyncAt
            ? ` Zobrazený stav je z ${lastSyncAt.toLocaleTimeString("cs-CZ")} a nemusí být aktuální.`
            : ""),
      );
      return null;
    } finally {
      setLoading(false);
    }
    // lastSyncAt je jen pro text chyby; načtení na něm nezávisí.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  useEffect(() => { void load(); }, [load]);

  const apply = async (flag: FeatureFlag, confirm: boolean) => {
    if (saving) return;
    const next = !flag.enabled;
    setSaving({ key: flag.key, next });
    setMsgKind("info");
    setMsg(`Ukládám změnu funkce ${flag.name}…`);
    try {
      const updated = await setAdminFeatureFlag(base, flag.key, next, confirm, flag.enabled);
      setFlags((prev) => prev.map((f) => (f.key === updated.key ? updated : f)));
      setPendingConfirm(null);
      const fresh = await load();
      const confirmed = fresh?.flags.find((f) => f.key === flag.key);
      if (confirmed && confirmed.enabled !== updated.enabled) {
        setMsgKind("error");
        setMsg(
          `Pozor, rozpor: stav funkce ${flag.name} se mezitím změnil. ` +
            `Zobrazen je potvrzený stav ze serveru: ${confirmed.enabled ? "zapnuto" : "vypnuto"}.`,
        );
      } else {
        setMsgKind("ok");
        setMsg(
          `Uloženo a potvrzeno serverem: funkce ${flag.name} je místně ` +
            `${updated.enabled ? "zapnutá" : "vypnutá"}. Účinný stav viz níže.`,
        );
      }
    } catch (e) {
      // Rollback: potvrzený stav v seznamu se nemění; při konfliktu
      // souběžného admina převezmeme potvrzený stav z odpovědi.
      const err = e as Error & { code?: string; feature?: FeatureFlag };
      if (err.feature) {
        setFlags((prev) => prev.map((f) => (f.key === err.feature!.key ? err.feature! : f)));
      }
      setPendingConfirm(null);
      setMsgKind("error");
      setMsg(
        err.code === "feature_conflict"
          ? `Pozor, rozpor: funkci ${flag.name} mezitím změnil jiný administrátor. ` +
              "Vaše změna se neuložila; zobrazen je potvrzený stav ze serveru."
          : `${err.message || "Změna se nezdařila."} Změna se neuložila, platí předchozí potvrzený stav.`,
      );
      if (err.code === "feature_conflict") void load();
    } finally {
      setSaving(null);
    }
  };

  const toggle = (flag: FeatureFlag) => {
    if (flag.sensitive) setPendingConfirm(flag);
    else void apply(flag, false);
  };

  const overrideFor = (key: FeatureFlagKey): AdminFeatureOverride | null =>
    myOverrides.find((o) => o.key === key) ?? null;

  // Odemčení/zamčení jen pro můj účet: po změně se znovu načte
  // potvrzený stav ze serveru, stejně jako u globálních přepínačů.
  const applyOverride = async (flag: FeatureFlag, next: boolean, confirm: boolean) => {
    if (saving || savingOverride) return;
    setSavingOverride(flag.key);
    setMsgKind("info");
    setMsg(next
      ? `Odemykám funkci ${flag.name} jen pro váš účet…`
      : `Zamykám funkci ${flag.name} jen pro váš účet…`);
    try {
      await setAdminFeatureOverride(base, flag.key, next, confirm);
      setPendingOverrideConfirm(null);
      const fresh = await load();
      if (fresh) {
        setMsgKind("ok");
        setMsg(next
          ? `Uloženo a potvrzeno serverem: funkce ${flag.name} je odemčená jen pro váš účet. Pro ostatní dál platí místní přepínače a Synthesis Control.`
          : `Uloženo a potvrzeno serverem: funkce ${flag.name} je zamčená jen pro váš účet. Pro ostatní dál platí místní přepínače a Synthesis Control.`);
      }
    } catch (e) {
      setPendingOverrideConfirm(null);
      setMsgKind("error");
      setMsg(
        `${e instanceof Error ? e.message : "Změna se nezdařila."} ` +
          "Osobní nastavení se neuložilo, platí předchozí potvrzený stav.",
      );
    } finally {
      setSavingOverride(null);
    }
  };

  const toggleOverride = (flag: FeatureFlag) => {
    const next = overrideFor(flag.key)?.enabled !== true;
    if (flag.sensitive) setPendingOverrideConfirm({ flag, next });
    else void applyOverride(flag, next, false);
  };

  const applyOverrideAll = async (next: boolean) => {
    if (saving || savingOverride) return;
    setSavingOverride("all");
    setMsgKind("info");
    setMsg(next
      ? "Odemykám všechny funkce jen pro váš účet…"
      : "Zamykám všechny funkce jen pro váš účet…");
    try {
      await setAdminFeatureOverrideAll(base, next, true);
      setPendingOverrideAll(null);
      const fresh = await load();
      if (fresh) {
        setMsgKind("ok");
        setMsg(next
          ? "Uloženo a potvrzeno serverem: všechny funkce jsou odemčené jen pro váš účet. Pro ostatní dál platí místní přepínače a Synthesis Control."
          : "Uloženo a potvrzeno serverem: všechny funkce jsou zamčené jen pro váš účet. Pro ostatní dál platí místní přepínače a Synthesis Control.");
      }
    } catch (e) {
      setPendingOverrideAll(null);
      setMsgKind("error");
      setMsg(
        `${e instanceof Error ? e.message : "Změna se nezdařila."} ` +
          "Osobní nastavení se neuložilo, platí předchozí potvrzený stav.",
      );
    } finally {
      setSavingOverride(null);
    }
  };

  return (
    <section aria-label="Přepínače funkcí">
      <h3>Přepínače funkcí</h3>
      <p className="sub">
        Backend Feature Resolver je autorita účinného stavu: funkce platí, jen když ji
        povolují místní přepínače i Synthesis Control. Vypnutou funkci server odmítne
        i přímým API. Bez ověření Controlu jsou citlivé funkce zavřené.
      </p>
      <p className="sub" role="status">
        {loading
          ? "Načítám potvrzený stav ze serveru…"
          : lastSyncAt
            ? `Potvrzený stav synchronizován ${lastSyncAt.toLocaleTimeString("cs-CZ")}${stale ? " — obnovení se nezdařilo, stav nemusí být aktuální" : ""}.`
            : "Potvrzený stav zatím nenačten."}
      </p>
      <p className="sub">{resolverText(resolver)}</p>
      <button type="button" className="btn ghost" disabled={loading || saving !== null || savingOverride !== null} onClick={() => void load()}>
        Obnovit potvrzený stav
      </button>
      {msg && (
        <p className="sub" role={msgKind === "error" ? "alert" : "status"}>
          {msg}
        </p>
      )}
      {flags.length === 0 && !loading && <p className="sub">Žádné přepínače se nepodařilo načíst.</p>}
      {flags.map((flag) => {
        const isSaving = saving?.key === flag.key;
        const shownEnabled = isSaving ? saving.next : flag.enabled;
        const effectiveEnabled = effective ? effective[flag.key] : null;
        const mismatch = effectiveEnabled !== null && effectiveEnabled !== flag.enabled;
        return (
          <div key={flag.key} className="card">
            <p>
              <b>{flag.name}</b> — potvrzený místní stav: {flag.enabled ? "zapnuto" : "vypnuto"}
              {effectiveEnabled !== null && (
                <> · účinný stav: <b>{effectiveEnabled ? "zapnuto" : "vypnuto"}</b></>
              )}
              {flag.sensitive && <> · citlivá funkce</>}
              {isSaving && <> · <b>neuložená změna — ukládám…</b></>}
            </p>
            {mismatch && (
              <p className="sub" role="alert">
                Rozpor: místní přepínač je {flag.enabled ? "zapnutý" : "vypnutý"}, ale účinně je
                funkce {effectiveEnabled ? "zapnutá" : "vypnutá"} podle Synthesis Controlu
                {resolver?.mode === "fail-closed" ? " (fail-closed bez ověření Controlu)" : ""}.
                Platí účinný stav.
              </p>
            )}
            <p className="sub">{flag.description}</p>
            {flag.updatedAt && (
              <p className="sub">Poslední změna: {flag.updatedAt}{flag.updatedBy ? ` (${flag.updatedBy})` : ""}</p>
            )}
            <button
              type="button"
              className={shownEnabled ? "btn ghost" : "btn"}
              disabled={saving !== null || savingOverride !== null || loading}
              aria-pressed={shownEnabled}
              onClick={() => toggle(flag)}
            >
              {isSaving
                ? `Ukládám: ${flag.name}…`
                : flag.enabled
                  ? `Vypnout: ${flag.name}`
                  : `Zapnout: ${flag.name}`}
            </button>
          </div>
        );
      })}

      {pendingConfirm && (
        <div className="card" role="alertdialog" aria-label="Potvrzení citlivé funkce">
          <p>
            <b>Opravdu {pendingConfirm.enabled ? "vypnout" : "zapnout"} citlivou funkci {pendingConfirm.name}?</b>
          </p>
          <p className="sub">
            {pendingConfirm.description} Změna platí pro všechny uživatele a zapíše se do audit logu.
          </p>
          <button type="button" className="btn" disabled={saving !== null} onClick={() => void apply(pendingConfirm, true)}>
            Ano, potvrdit změnu
          </button>
          <button type="button" className="btn ghost" disabled={saving !== null} onClick={() => setPendingConfirm(null)}>
            Ne, zpět
          </button>
        </div>
      )}

      <h3>Odemčení jen pro můj účet</h3>
      <p className="sub">
        Osobní nastavení platí jen pro váš přihlášený administrátorský účet. Pro ostatní
        uživatele dál platí místní přepínače výše a Synthesis Control — odemčení pro váš
        účet jim nic nezapne a zamčení jim nic nevypne. Pravidla Safety Core zůstávají
        v platnosti i po odemčení. Funkce, která je v kódu neaktivní, se odemčením
        nezapne a účinně zůstane vypnutá. S odemčenou synchronizací a rozšířenou
        synchronizací běží pro váš účet plná automatická synchronizace všeho napříč
        zařízeními v režimu sloučení; šifrovaný trezor se ale sám bez vaší fráze
        neodemkne a synchronizuje se jen tehdy, když je na zařízení odemčený.
      </p>
      <p className="sub" role="status">
        {adminOverride.active
          ? "Osobní odemčení je pro váš účet aktivní."
          : "Osobní odemčení pro váš účet zatím není aktivní."}
      </p>
      <button
        type="button"
        className="btn"
        disabled={saving !== null || savingOverride !== null || loading}
        onClick={() => setPendingOverrideAll(true)}
      >
        {savingOverride === "all" ? "Ukládám osobní nastavení…" : "Odemknout vše pro můj účet"}
      </button>
      <button
        type="button"
        className="btn ghost"
        disabled={saving !== null || savingOverride !== null || loading}
        onClick={() => setPendingOverrideAll(false)}
      >
        Zamknout vše pro můj účet
      </button>

      {pendingOverrideAll !== null && (
        <div className="card" role="alertdialog" aria-label="Potvrzení osobního nastavení všech funkcí">
          <p>
            <b>Opravdu {pendingOverrideAll ? "odemknout" : "zamknout"} všechny funkce jen pro váš účet?</b>
          </p>
          <p className="sub">
            Změna platí jen pro váš přihlášený administrátorský účet, ostatní uživatelé se
            nemění. Zapíše se do audit logu. Pravidla Safety Core zůstávají v platnosti
            a funkce, která je v kódu neaktivní, se nezapne.
          </p>
          <button type="button" className="btn" disabled={savingOverride !== null} onClick={() => void applyOverrideAll(pendingOverrideAll)}>
            Ano, potvrdit změnu
          </button>
          <button type="button" className="btn ghost" disabled={savingOverride !== null} onClick={() => setPendingOverrideAll(null)}>
            Ne, zpět
          </button>
        </div>
      )}

      {flags.map((flag) => {
        const ov = overrideFor(flag.key);
        const ovText =
          ov?.enabled === true
            ? "odemčeno pro můj účet"
            : ov?.enabled === false
              ? "zamčeno pro můj účet"
              : "výchozí (bez osobního nastavení)";
        const effectiveForMeEnabled = effectiveForMe
          ? effectiveForMe[flag.key]
          : effective
            ? effective[flag.key]
            : null;
        const isSavingOv = savingOverride === flag.key;
        return (
          <div key={`override-${flag.key}`} className="card">
            <p>
              <b>{flag.name}</b> — osobní nastavení: {ovText}
              {effectiveForMeEnabled !== null && (
                <> · účinný stav pro mě: <b>{effectiveForMeEnabled ? "zapnuto" : "vypnuto"}</b></>
              )}
              {flag.sensitive && <> · citlivá funkce</>}
              {isSavingOv && <> · <b>neuložená změna — ukládám…</b></>}
            </p>
            {flag.key === "safetyExit" && (
              <p className="sub">
                Tato funkce je v kódu neaktivní: i po odemčení pro váš účet zůstane účinně vypnutá.
              </p>
            )}
            {ov?.updatedAt && (
              <p className="sub">
                Poslední osobní změna: {ov.updatedAt}{ov.updatedBy ? ` (${ov.updatedBy})` : ""}
              </p>
            )}
            <button
              type="button"
              className={ov?.enabled === true ? "btn ghost" : "btn"}
              disabled={saving !== null || savingOverride !== null || loading}
              aria-pressed={ov?.enabled === true}
              onClick={() => toggleOverride(flag)}
            >
              {isSavingOv
                ? `Ukládám: ${flag.name}…`
                : ov?.enabled === true
                  ? `Zamknout pro můj účet: ${flag.name}`
                  : `Odemknout pro můj účet: ${flag.name}`}
            </button>
          </div>
        );
      })}

      {pendingOverrideConfirm && (
        <div className="card" role="alertdialog" aria-label="Potvrzení osobního nastavení citlivé funkce">
          <p>
            <b>
              Opravdu {pendingOverrideConfirm.next ? "odemknout" : "zamknout"} citlivou funkci{" "}
              {pendingOverrideConfirm.flag.name} jen pro váš účet?
            </b>
          </p>
          <p className="sub">
            {pendingOverrideConfirm.flag.description} Změna platí jen pro váš přihlášený
            administrátorský účet, ostatní uživatelé se nemění. Zapíše se do audit logu
            a pravidla Safety Core zůstávají v platnosti.
          </p>
          <button
            type="button"
            className="btn"
            disabled={savingOverride !== null}
            onClick={() => void applyOverride(pendingOverrideConfirm.flag, pendingOverrideConfirm.next, true)}
          >
            Ano, potvrdit změnu
          </button>
          <button type="button" className="btn ghost" disabled={savingOverride !== null} onClick={() => setPendingOverrideConfirm(null)}>
            Ne, zpět
          </button>
        </div>
      )}

      <h3>Audit log přepínačů</h3>
      {audit.length === 0 && <p className="sub">Zatím žádná změna přepínače.</p>}
      {audit.map((entry) => (
        <p key={entry.id} className="sub">
          {entry.createdAt} · {entry.actor} ·{" "}
          {entry.action.startsWith("feature.override") ? "osobní nastavení pro můj účet · " : ""}
          {entry.target} · {auditDetailText(entry.detail)}
        </p>
      ))}
    </section>
  );
}
