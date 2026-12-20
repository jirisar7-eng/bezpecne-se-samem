import type { AiForm, ServerProvider } from "./aiForm";
import { IconRobot } from "../../MenuIcons";

interface Props {
  form: AiForm;
  onBack: () => void;
}

/**
 * Podstránka AI dispečera — Serverová cesta (1.18.6). Právě jedno
 * téma: hovor přes server místo přímo z telefonu. Vyžaduje účet
 * rodiče a souhlas — ty jsou v nastavení „Účet rodiče (Synthesis ID)".
 */
export default function SettingsAiServer({ form, onBack }: Props) {
  const { ai, apiBase, setApiBase, serverMode, setServerMode, serverProvider, setServerProvider, save } = form;
  return (
    <div className="card">
      <h2><IconRobot size={24} /> Serverový AI dispečer (volitelné)</h2>
      <p className="sub">
        Hovor může jít přes server místo přímo z telefonu — ten pak volá poskytovatele svým klíčem, nebo přes váš připojený
        ChatGPT účet (Plus/Pro). Vyžaduje účet rodiče a souhlas
        zákonného zástupce. Bez účtu a souhlasu serverová cesta neběží
        a nic se na server neukládá. Aplikace funguje plně i bez účtu,
        jen lokálně.
      </p>
      <p className="hint" role="status">
        Volný hovor s AI je dočasně vypnutý a server to vynucuje i pro
        přímé volání API. AI smí jen přeformulovat schválené odpovědi
        vestavěných českých scénářů; slovenština a vlastní scénáře
        používají dočasně připravený deterministický text, dokud
        nebude odborně revidovaný slovenský katalog schválených
        odpovědí. (Voľný hovor je dočasne vypnutý a server to
        vynucuje aj pre priame volanie API; slovenčina a vlastné
        scenáre používajú pripravený text.)
      </p>
      <label htmlFor="set-apibase">Adresa backendu (prázdné = stejný web, na kterém běží aplikace)</label>
      <input
        type="text"
        id="set-apibase"
        value={apiBase}
        onChange={(e) => setApiBase(e.target.value)}
        placeholder="https://zachranar.tatovacesta.cz"
        autoComplete="off"
      />
      <div className="row">
        <button
          className={`toggle${serverMode ? " on" : ""}`}
          role="switch"
          aria-checked={serverMode}
          aria-label="Serverový AI dispečer"
          onClick={() => setServerMode((v) => !v)}
        />
        <span>Používat serverového dispečera (místo přímého volání)</span>
      </div>
      {serverMode && ai.accountEmailVerified !== true && (
        <p className="hint" role="status">
          Serverová cesta AI je nedostupná, dokud neověříte e-mail účtu
          odkazem z e-mailu. Neověřený účet serverovou AI používat nemůže —
          ověření dokončíte v nastavení Účet rodiče (Synthesis ID). Trénink i přímá
          cesta s vlastním klíčem fungují dál.
        </p>
      )}
      {serverMode && (
        <>
          <label htmlFor="set-server-provider">Poskytovatel na serveru</label>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {(
              [
                ["groq", "Groq (serverový klíč)"],
                ["cloudflare", "Cloudflare (serverový klíč)"],
                ["openrouter", "OpenRouter (serverový klíč)"],
                ["gemini", "Gemini (serverový klíč)"],
                ["nvidia", "NVIDIA (serverový klíč)"],
                ["chatgpt", "ChatGPT účet (Plus/Pro)"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`btn ghost small${serverProvider === value ? " blue" : ""}`}
                style={{ flex: 1, marginTop: 0, minWidth: 140 }}
                onClick={() => setServerProvider(value as ServerProvider)}
                aria-pressed={serverProvider === value}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="hint-text">
            {serverProvider === "chatgpt"
              ? "ChatGPT účet: jen Plus/Pro, jen Responses API. Hostovaná cesta je zatím v limited trial u OpenAI — připojení může vyžadovat schválení OpenAI (viz nápověda)."
              : serverProvider === "groq" || serverProvider === "cloudflare"
                ? "Serverový klíč nastavuje správce serveru — rodič žádný klíč nevkládá. Groq ani Cloudflare netrénují na datech z hovoru."
                : "Pozor: tento poskytovatel na serveru může trénovat na datech z hovoru (nebo to není ověřené) — serverová cesta běží jen s vaším souhlasem v nastavení „Účet rodiče (Synthesis ID)\" a její užití je na vašem zvážení. Serverový klíč nastavuje správce serveru — rodič žádný klíč nevkládá."}
          </p>
        </>
      )}
      <button className="btn" onClick={save}>
        Uložit
      </button>
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na AI dispečera
      </button>
    </div>
  );
}
