import type { Dispatch, SetStateAction } from "react";
import type { Settings } from "../../../types";

/**
 * Sdílený stav stránky „Účet rodiče (Synthesis ID)" (1.18.6): drží ho hub
 * SettingsAccount, podstránky (Účet rodiče / Souhlas / ChatGPT
 * účet) ho jen čtou a mění. Souhlas a stav ChatGPT se ukládají
 * hned přes serverové volání; adresu backendu nastavuje stránka
 * AI dispečer → Serverová cesta.
 */
export interface AccountForm {
  settings: Settings;
  /** Adresa backendu z nastavení AI (serverová cesta). */
  base: string;
  serverConsent: boolean;
  setServerConsentState: Dispatch<SetStateAction<boolean>>;
  accountEmail: string;
  setAccountEmail: Dispatch<SetStateAction<string>>;
  accountPassword: string;
  setAccountPassword: Dispatch<SetStateAction<string>>;
  accountBusy: boolean;
  accountMsg: string | null;
  chatgptConnected: boolean;
  setChatgptConnected: Dispatch<SetStateAction<boolean>>;
  chatgptEmail: string | null;
  setChatgptEmail: Dispatch<SetStateAction<string | null>>;
  withAccountBusy: (fn: () => Promise<string>) => void;
  persistServerState: (next: {
    serverConsent?: boolean;
    chatgptConnected?: boolean;
    accountEmailVerified?: boolean;
  }) => void;
  onHelp: (section?: "server-ai") => void;
  /** Otevře podmínky užití (odkaz u souhlasu při registraci, UCET-027). */
  onTerms?: () => void;
  /**
   * Znovu načte stav účtu v hubu (role, e-mail, ověření) — po
   * přihlášení/registraci/odhlášení, aby ověřený admin viděl
   * Administraci hned, bez reloadu stránky (UCET-018).
   */
  refreshAccountState: () => Promise<void>;
}
