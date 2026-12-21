import { useState } from "react";
import {
  CALL_LOG_MAX_AGE_DAYS,
  CALL_LOG_MAX_COUNT,
  clearCallLogs,
  deleteCallLog,
  exportCallLogText,
  loadCallLogs,
  type CallLog,
} from "../lib/callLog";
import { callLogReportPreview, sendCallLogReport } from "../lib/callLogReport";
import { saveBlobDownload } from "../lib/androidShell";
import { useEscapeLayer } from "../lib/escapeMenu";

/**
 * Záznamy hovorů pro rodiče (1.18.22): otázky dispečera a
 * odpovědi dítěte z tréninkových i volných hovorů, jen v tomto
 * zařízení a za PINem (sekce Více). Rodič může záznam smazat
 * nebo exportovat jako textový soubor pro nahlášení chyby —
 * odeslání je vždy jeho výslovná akce, samo se nic neposílá
 * a záznamy se nesynchronizují.
 */
interface Props {
  onBack: () => void;
}

const SOURCE_LABELS: Record<string, string> = {
  ai: "AI",
  fallback: "záložní věta",
  prepared: "předpřipravený text",
  rescue: "uklidnění",
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString("cs-CZ");
}

function downloadLog(log: CallLog) {
  const blob = new Blob([exportCallLogText(log)], {
    type: "text/plain;charset=utf-8",
  });
  void saveBlobDownload(blob, `zaznam-hovoru-${log.startedAt.slice(0, 10)}.txt`);
}

export default function CallLogsScreen({ onBack }: Props) {
  const [logs, setLogs] = useState<CallLog[]>(() => loadCallLogs());
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  /* Escape menu (P3): Escape potvrzení smazání jen zruší. */
  useEscapeLayer(confirmClear, () => setConfirmClear(false));
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sendConsent, setSendConsent] = useState(false);
  const [sendState, setSendState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [sendMsg, setSendMsg] = useState<string | null>(null);

  const sendAll = async () => {
    if (!sendConsent || logs.length === 0 || sendState === "sending") return;
    setSendState("sending");
    setSendMsg(null);
    try {
      const language = document.documentElement.lang === "sk" ? "sk" : "cs";
      const id = await sendCallLogReport(logs, language);
      setSendState("sent");
      setSendMsg(`Odesláno. Děkujeme — záznamy pomůžou vylepšit odpovědi dispečera. Číslo hlášení: ${id}.`);
      setSendConsent(false);
    } catch (e) {
      setSendState("error");
      setSendMsg(e instanceof Error ? e.message : "Odeslání se nezdařilo.");
    }
  };

  const remove = (id: string) => {
    deleteCallLog(id);
    setLogs(loadCallLogs());
    if (openId === id) setOpenId(null);
  };

  const copy = async (log: CallLog) => {
    try {
      await navigator.clipboard.writeText(exportCallLogText(log));
      setCopiedId(log.id);
    } catch {
      /* schránka nedostupná — export souboru dál funguje */
    }
  };

  return (
    <div className="card">
      <h2>Záznamy hovorů</h2>
      <p className="sub">
        Otázky dispečera a odpovědi dítěte z hovorů — jen v tomto
        zařízení, nikam se samy neposílají.
      </p>
      <details className="song-lyrics">
        <summary style={{ display: "list-item", padding: "10px 0" }}>Jak záznamy fungují</summary>
        <p className="hint-text">
          Záznamy se nesynchronizují mezi zařízeními. Drží se nejvýš{" "}
          {CALL_LOG_MAX_COUNT} hovorů a nejdéle {CALL_LOG_MAX_AGE_DAYS}{" "}
          dnů, starší se mažou samy. Když dispečer řekne něco divného,
          záznam můžete exportovat a poslat nám ho jako nahlášení chyby.
        </p>
      </details>

      {logs.length === 0 && (
        <p className="hint-text" role="status">
          Zatím tu žádný záznam není. Objeví se po prvním tréninkovém nebo
          volném hovoru.
        </p>
      )}

      {logs.map((log) => {
        const open = openId === log.id;
        return (
          <section key={log.id} aria-label={`Záznam hovoru ${formatTime(log.startedAt)}`}>
            <button
              type="button"
              className="menu-row"
              aria-expanded={open}
              onClick={() => setOpenId(open ? null : log.id)}
            >
              <span className="menu-text">
                {log.kind === "free"
                  ? "Volný hovor s AI dispečerem"
                  : (log.scenarioTitle ?? "Scénář")}
                <small className="menu-sub">
                  {formatTime(log.startedAt)} · linka {log.line} · {log.personaName}
                  {log.profileName ? ` · ${log.profileName}` : ""}
                  {log.provider ? ` · AI ${log.provider}` : ""}
                </small>
              </span>
              <span className="chev" aria-hidden="true">{open ? "⌄" : "›"}</span>
            </button>

            {open && (
              <div>
                {(log.provider || log.model) && (
                  <p className="hint-text">
                    Poskytovatel: {log.provider ?? "neuveden"}, model:{" "}
                    {log.model ?? "neuveden"}
                    {log.route ? `, cesta: ${log.route}` : ""}
                  </p>
                )}
                {log.entries.map((entry, i) => (
                  <p key={i} className={entry.role === "dispatcher" ? "caption disp" : "caption me"}>
                    <b>{entry.role === "dispatcher" ? log.personaName : "Dítě"}:</b>{" "}
                    <span data-no-translate>{entry.text}</span>
                    {entry.role === "dispatcher" && entry.source && (
                      <small className="menu-sub"> ({SOURCE_LABELS[entry.source] ?? entry.source})</small>
                    )}
                  </p>
                ))}
                <div className="row">
                  <button
                    type="button"
                    className="btn blue small"
                    style={{ flex: 1, marginTop: 8 }}
                    onClick={() => downloadLog(log)}
                  >
                    Exportovat záznam
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    style={{ flex: 1, marginTop: 8 }}
                    onClick={() => void copy(log)}
                  >
                    {copiedId === log.id ? "Zkopírováno" : "Kopírovat text"}
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    style={{ flex: 1, marginTop: 8 }}
                    onClick={() => remove(log.id)}
                  >
                    Smazat záznam
                  </button>
                </div>
              </div>
            )}
          </section>
        );
      })}

      {logs.length > 0 &&
        (confirmClear ? (
          <div className="hint bad">
            Opravdu smazat všechny záznamy hovorů v tomto zařízení?
            <div className="row">
              <button
                type="button"
                className="btn ghost small"
                style={{ flex: 1, marginTop: 8 }}
                onClick={() => {
                  clearCallLogs();
                  setLogs([]);
                  setConfirmClear(false);
                }}
              >
                Ano, smazat všechny
              </button>
              <button
                type="button"
                className="btn ghost small"
                style={{ flex: 1, marginTop: 8 }}
                onClick={() => setConfirmClear(false)}
              >
                Ne, zpět
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn ghost small"
            onClick={() => setConfirmClear(true)}
          >
            Smazat všechny záznamy
          </button>
        ))}

      {logs.length > 0 && (
        <section aria-label="Odeslat záznamy k vylepšení odpovědí">
          <h3>Odeslat záznamy k vylepšení odpovědí</h3>
          <p className="hint-text">
            Můžete všechny záznamy z tohoto zařízení odeslat na server,
            aby šly vylepšit odpovědi dispečera. Před odesláním se
            anonymizují: jméno ani ID profilu se neposílají, přesné časy
            se zkracují na den a v textech se skryje jméno, telefon,
            e-mail a adresa. Záznamy uvidí jen administrátor a smažou se
            nejpozději po 180 dnech. Nic se neposílá samo — jen tímto
            tlačítkem a jen s vaším souhlasem pro toto jedno odeslání.
          </p>
          <details className="song-lyrics">
            <summary style={{ display: "list-item", padding: "10px 0" }}>
              Náhled anonymizovaných záznamů ({logs.length})
            </summary>
            <pre data-no-translate style={{ whiteSpace: "pre-wrap", fontSize: 15 }}>
              {callLogReportPreview(logs)}
            </pre>
          </details>
          <label className="hint-text" style={{ display: "block", padding: "10px 0" }}>
            <input
              type="checkbox"
              checked={sendConsent}
              onChange={(e) => setSendConsent(e.target.checked)}
            />{" "}
            Souhlasím s odesláním anonymizovaných záznamů hovorů na server
            k vylepšení odpovědí dispečera.
          </label>
          <button
            type="button"
            className="btn blue"
            disabled={!sendConsent || sendState === "sending"}
            onClick={() => void sendAll()}
          >
            {sendState === "sending" ? "Odesílám…" : "Odeslat všechny záznamy na server"}
          </button>
          {sendMsg && (
            <p className="hint-text" role="status">{sendMsg}</p>
          )}
        </section>
      )}

      <button type="button" className="btn" onClick={onBack}>
        ← Zpět
      </button>
    </div>
  );
}
