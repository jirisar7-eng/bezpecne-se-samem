import { disconnectChatgpt, getSessionToken } from "../../../lib/serverAi";
import type { AccountForm } from "./accountForm";
import { IconSpeak } from "../../MenuIcons";

interface Props {
  form: AccountForm;
  onBack: () => void;
}

/**
 * Podstránka „Účet rodiče (Synthesis ID)" — ChatGPT účet (1.18.6). Právě jedno
 * téma: připojení ChatGPT účtu pro serverovou cestu AI dispečera.
 *
 * UCET-025: OpenAI zatím nezpřístupnilo Sign in with ChatGPT pro
 * tuto aplikaci (žádost odeslána 12. 12. 2026, rozšíření přístupu
 * plánováno na začátek 4. čtvrtletí). Tlačítko Připojit je proto
 * zašedlé a neklikatelné a server authorize tok odmítá — žádný
 * rozbitý externí tok ani tvrzení o otevřeném přihlášení. Dřív
 * připojený účet jde dál odpojit.
 */
export default function SettingsAccountChatgpt({ form, onBack }: Props) {
  const {
    base,
    accountBusy,
    accountMsg,
    chatgptConnected,
    setChatgptConnected,
    chatgptEmail,
    setChatgptEmail,
    withAccountBusy,
    persistServerState,
    onHelp,
  } = form;
  return (
    <div className="card">
      <h2><IconSpeak size={24} /> ChatGPT účet (serverová cesta)</h2>
      <div className="check" role="status" style={{ marginBottom: 12 }}>
        <b>Připojení ChatGPT účtu zatím není dostupné.</b> OpenAI zatím
        nezpřístupnilo Sign in with ChatGPT pro naši aplikaci. Žádost o
        přístup jsme odeslali 12. 12. 2026; OpenAI plánuje rozšíření
        přístupu na začátek 4. čtvrtletí. Dokud přístup neschválí,
        tlačítko zůstává vypnuté a přihlášení k ChatGPT se neotevře.
      </div>
      <p className="sub">
        AI dispečer mezitím funguje přes jiného poskytovatele — vyberete
        ho v nastavení AI dispečera.
      </p>
      <p className="hint-text">
        Stav:{" "}
        <b>
          {chatgptConnected
            ? `Připojeno${chatgptEmail ? ` (${chatgptEmail})` : ""}`
            : "Nepřipojeno"}
        </b>
        .
      </p>
      <div className="row">
        <button
          type="button"
          className="btn ghost small"
          style={{ flex: 1, marginTop: 0 }}
          disabled
          aria-disabled="true"
          title="Připojení ChatGPT účtu zatím není dostupné"
        >
          Připojit ChatGPT účet
        </button>
        {chatgptConnected && (
        <button
          type="button"
          className="btn ghost small"
          style={{ flex: 1, marginTop: 0 }}
          disabled={accountBusy || !getSessionToken()}
          onClick={() =>
            withAccountBusy(async () => {
              await disconnectChatgpt(base);
              setChatgptConnected(false);
              setChatgptEmail(null);
              persistServerState({ chatgptConnected: false });
              return "ChatGPT účet odpojen — tokeny smazány ze serveru.";
            })
          }
        >
          Odpojit ChatGPT účet
        </button>
        )}
      </div>
      {accountMsg && (
        <p className="hint" style={{ marginTop: 12 }}>
          {accountMsg}
        </p>
      )}
      <p style={{ marginTop: 12 }}>
        <button type="button" className="footer-link" onClick={() => onHelp("server-ai")}>
          Jak funguje serverová cesta →
        </button>
      </p>
      <button className="btn ghost" onClick={onBack}>
        ← Zpět na Účet rodiče (Synthesis ID)
      </button>
    </div>
  );
}
