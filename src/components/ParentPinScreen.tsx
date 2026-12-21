import { useEffect, useState } from "react";
import SamMascot from "./SamMascot";
import {
  LOCKOUT_MS,
  MAX_ATTEMPTS,
  PIN_LENGTH,
  clearPin,
  isValidPinFormat,
  lockoutSecondsLeft,
  markSessionUnlocked,
  setPin,
  verifyPin,
} from "../lib/parentPin";
import { fetchMe, loginParent } from "../lib/serverAi";
import { clearAllData } from "../lib/localData";
import { useEscapeLayer } from "../lib/escapeMenu";

/**
 * Rodičovský PIN na sekci „Více" (1.18.0) — jedna obrazovka = jedno
 * téma: nastavení PINu, zadání PINu, změna PINu a zapomenutý PIN
 * jsou vlastní krátké kroky téhle obrazovky. Design přesně 1.18.0
 * (paleta, Nunito, zaoblení 22 px, Sam).
 *
 * - Nastavení: PIN 4 číslice, zadá se dvakrát. Uloží se jen hash
 *   se solí (lib/parentPin.ts), nikdy plaintext, jen na zařízení.
 * - Zadání: klidná hláška při špatném PINu, bez trestu. Po 5
 *   špatných pokusech pauza 30 s, pak jde zkoušet znovu.
 * - Zapomenutý PIN: reset přes přihlášení k rodičovskému účtu
 *   (server ověří identitu přes /api/auth/me), nebo smazání všech
 *   dat v tomto zařízení přímo v aplikaci (dvojí potvrzení; smaže
 *   profily, pokrok i PIN, nevratně). Obojí je tu napsané na rovinu.
 */

export type PinMode = "setup" | "unlock" | "change";

interface Props {
  mode: PinMode;
  /** Base URL backendu z nastavení AI (pro ověření účtu při resetu). */
  apiBase: string;
  /** PIN je nastavený / ověřený — pokračovat tam, kam rodič mířil. */
  onSuccess: () => void;
  /** Zpět (domů) — bez odemčení se do „Více" nejde. */
  onBack: () => void;
}

/** Číselná klávesnice 0–9 + mazání; PIN se ukazuje jen jako tečky. */
function PinPad({
  value,
  onChange,
  disabled,
  label,
  variant = "base",
}: {
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  label: string;
  /** Barevná fáze jednoho společného číselníku (1.18.19). */
  variant?: "base" | "first" | "confirm";
}) {
  const press = (d: string) => {
    if (disabled || value.length >= PIN_LENGTH) return;
    onChange(value + d);
  };
  return (
    <div className={`pin-pad-wrap pin-variant-${variant}`}>
      <div className="pin-dots" aria-label={label}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={i < value.length ? "pin-dot filled" : "pin-dot"} />
        ))}
      </div>
      <div className="pin-pad">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" className="pin-key" disabled={disabled} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        <span />
        <button type="button" className="pin-key" disabled={disabled} onClick={() => press("0")}>
          0
        </button>
        <button
          type="button"
          className="pin-key"
          disabled={disabled || value.length === 0}
          onClick={() => onChange(value.slice(0, -1))}
          aria-label="Smazat číslici"
        >
          ⌫
        </button>
      </div>
    </div>
  );
}

export default function ParentPinScreen({ mode, apiBase, onSuccess, onBack }: Props) {
  const [step, setStep] = useState<PinMode | "forgot" | "forgotLogin">(mode);
  const [pin, setPinInput] = useState("");
  const [firstPin, setFirstPin] = useState("");
  const [setupStep, setSetupStep] = useState<1 | 2>(1);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [lockedSeconds, setLockedSeconds] = useState(() => lockoutSecondsLeft());
  const [email, setEmail] = useState("");
  const [confirmWipe, setConfirmWipe] = useState(false);
  /* Escape menu (P3): Escape nejdřív zruší potvrzení smazání dat
     (vrstva nad PIN obrazovkou), teprve další Escape zavře PIN. */
  useEscapeLayer(confirmWipe, () => setConfirmWipe(false));
  const [password, setPassword] = useState("");

  /* Odpočet pauzy po 5 špatných pokusech — po vypršení jde zadávat znovu. */
  useEffect(() => {
    if (lockedSeconds <= 0) return;
    const t = window.setTimeout(() => setLockedSeconds(lockoutSecondsLeft()), 1000);
    return () => window.clearTimeout(t);
  }, [lockedSeconds]);

  const resetInputs = () => {
    setPinInput("");
    setFirstPin("");
    setSetupStep(1);
  };

  /** Nový PIN se zadává dvakrát (nastavení i změna po ověření starého). */
  const saveNewPin = async (first: string, second: string) => {
    if (!isValidPinFormat(first)) {
      setMessage("PIN musí mít právě 4 číslice.");
      return;
    }
    if (first !== second) {
      setMessage("PINy se neshodují. Zkus to znovu, v klidu.");
      resetInputs();
      return;
    }
    setBusy(true);
    try {
      await setPin(first);
      markSessionUnlocked();
      onSuccess();
    } catch {
      setMessage("PIN se nepodařilo uložit — zkus to prosím znovu.");
    } finally {
      setBusy(false);
    }
  };

  /** Ověření zadaného PINu (odemčení i změna). */
  const checkPin = async (entered: string) => {
    setBusy(true);
    try {
      const res = await verifyPin(entered);
      if (res.ok) {
        markSessionUnlocked();
        if (step === "change") {
          setStep("setup");
          setMessage("Starý PIN je správně. Teď nastav nový.");
          resetInputs();
        } else {
          onSuccess();
        }
        return;
      }
      if (res.locked) {
        setLockedSeconds(res.lockedSecondsLeft);
        setMessage(
          `Tohle není správný PIN. Chvilku počkej — po ${MAX_ATTEMPTS} špatných pokusech je pauza ${LOCKOUT_MS / 1000} sekund, aby tě nikdo neuhodl.`,
        );
      } else {
        setMessage(
          `Tohle není správný PIN, nic se neděje. Zbývají ${res.attemptsLeft} ${res.attemptsLeft === 1 ? "pokus" : res.attemptsLeft >= 2 && res.attemptsLeft <= 4 ? "pokusy" : "pokusů"} do krátké pauzy.`,
        );
      }
      resetInputs();
    } finally {
      setBusy(false);
    }
  };

  /* Po zadání 4. číslice se PIN hned ověří / uloží. */
  useEffect(() => {
    if (busy) return;
    if (step === "unlock" || step === "change") {
      if (pin.length === PIN_LENGTH) void checkPin(pin);
    } else if (step === "setup" && pin.length === PIN_LENGTH) {
      if (setupStep === 1) {
        setFirstPin(pin);
        setPinInput("");
        setSetupStep(2);
        setMessage("Teď zadej stejný PIN ještě jednou pro potvrzení.");
      } else {
        void saveNewPin(firstPin, pin);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin]);

  /** Reset přes účet: přihlášení ověří identitu na serveru, pak se PIN smaže a nastaví nový. */
  const resetViaAccount = async () => {
    if (!email.trim() || !password) {
      setMessage("Napiš e-mail a heslo k rodičovskému účtu.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await loginParent(apiBase, email.trim(), password);
      const me = await fetchMe(apiBase);
      if (!me) {
        setMessage("Přihlášení se nepodařilo ověřit. Zkus to prosím znovu.");
        return;
      }
      clearPin();
      setStep("setup");
      setMessage(`Přihlášeno jako ${me.email}. Teď nastav nový PIN.`);
      resetInputs();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Přihlášení se nezdařilo.");
    } finally {
      setBusy(false);
    }
  };

  const title =
    step === "setup"
      ? "Nastav rodičovský PIN"
      : step === "change"
        ? "Změna PINu"
        : step === "forgot" || step === "forgotLogin"
          ? "Zapomenutý PIN"
          : "Zadej rodičovský PIN";

  return (
    <div
      className={`card pin-card${step === "setup" ? ` pin-variant-${setupStep === 1 ? "first" : "confirm"}` : ""}`}
    >
      <div className="intro-hero">
        <SamMascot width={72} />
        <div>
          <span className="train-badge">PRO RODIČE</span>
          <h2>{title}</h2>
        </div>
      </div>

      {step === "forgot" || step === "forgotLogin" ? (
        <div>
          <p>
            PIN nejde zjistit ani poslat — nikde se neukládá v čitelné podobě.
            Jsou jen dvě cesty:
          </p>
          <h3>1. Přihlášení k rodičovskému účtu</h3>
          <p>
            Když máš účet rodiče (e-mail + heslo), přihlas se tady — server
            ověří, že jsi to ty, a PIN se smaže. Pak si nastavíš nový.
          </p>
          {step === "forgotLogin" ? (
            <div>
              <label htmlFor="pin-reset-email">E-mail k účtu</label>
              <input
                id="pin-reset-email"
                type="text"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
              />
              <label htmlFor="pin-reset-password">Heslo k účtu</label>
              <input
                id="pin-reset-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={busy}
              />
              <button type="button" className="btn" disabled={busy} onClick={() => void resetViaAccount()}>
                Ověřit účet a smazat PIN
              </button>
            </div>
          ) : (
            <button type="button" className="btn" onClick={() => setStep("forgotLogin")}>
              Přihlásit se k účtu
            </button>
          )}
          <h3>2. Bez účtu: smazání všech dat v tomto zařízení</h3>
          <p>
            Když účet nemáš, jde PIN smazat jen spolu se všemi daty
            aplikace v tomto zařízení. Smažou se profily dětí, pokrok,
            nastavení, krizová karta, PIN, souhlas s cookies, lokální
            statistiky i přihlášení k účtu. Účet a data na serveru se
            tímhle nemažou — ty se mažou zvlášť v nastavení Rodič a účet.
            Smazání je nevratné — data nejdou vrátit a aplikace pak bude
            jako po první instalaci.
          </p>
          {confirmWipe ? (
            <div className="hint bad">
              Opravdu smazat všechna data v tomto zařízení? Profily,
              pokrok, PIN i přihlášení zmizí a nejde to vrátit.
              Serverový účet zůstane.
              <div className="row">
                <button
                  type="button"
                  className="btn ghost small"
                  style={{ flex: 1, marginTop: 8 }}
                  onClick={() => {
                    void clearAllData().then(() => window.location.reload());
                  }}
                >
                  Ano, smazat všechna data
                </button>
                <button
                  type="button"
                  className="btn ghost small"
                  style={{ flex: 1, marginTop: 8 }}
                  onClick={() => setConfirmWipe(false)}
                >
                  Ne, zpět
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn ghost" onClick={() => setConfirmWipe(true)}>
              Smazat všechna data v tomto zařízení
            </button>
          )}
          <button type="button" className="btn ghost" onClick={() => setStep("unlock")}>
            ← Zpět k zadání PINu
          </button>
        </div>
      ) : step === "setup" ? (
        <div>
          <p className="sub">
            PIN má 4 číslice. Chrání nastavení, AI dispečera, adresu,
            profily a data před dítětem. Trénink ani tahák se nezamykají.
          </p>
          {message && <p className="hint" role="status">{message}</p>}
          <p
            className={`pin-step-title pin-variant-${setupStep === 1 ? "first" : "confirm"}`}
            aria-live="polite"
          >
            {setupStep === 1
              ? "Krok 1 ze 2: Zadej nový PIN"
              : "Krok 2 ze 2: Zadej PIN znovu pro potvrzení"}
          </p>
          <PinPad
            value={pin}
            onChange={setPinInput}
            disabled={busy}
            label={setupStep === 1 ? "Nový PIN" : "Nový PIN znovu pro potvrzení"}
            variant={setupStep === 1 ? "first" : "confirm"}
          />
          <p className="small-note">
            PIN se uloží jen jako hash se solí v tomto zařízení. Zapamatuj si
            ho — bez rodičovského účtu ho nejde obnovit.
          </p>
        </div>
      ) : (
        <div>
          <p className="sub">
            {step === "change"
              ? "Nejdřív zadej současný PIN."
              : "Tahle část je jen pro rodiče. Trénink ani tahák zamčené nejsou — dítě se k nim dostane bez PINu."}
          </p>
          {lockedSeconds > 0 ? (
            <p className="hint">
              Chvilku počkej — pauza po {MAX_ATTEMPTS} špatných pokusech ještě
              běží, zbývá {lockedSeconds} {lockedSeconds === 1 ? "sekunda" : lockedSeconds >= 2 && lockedSeconds <= 4 ? "sekundy" : "sekund"}.
              Pak to půjde zkusit znovu.
            </p>
          ) : (
            message && <p className="hint">{message}</p>
          )}
          <PinPad value={pin} onChange={setPinInput} disabled={busy || lockedSeconds > 0} label="Rodičovský PIN" />
          <button type="button" className="btn ghost" onClick={() => setStep("forgot")}>
            Zapomenutý PIN
          </button>
        </div>
      )}

      {step !== "forgot" && step !== "forgotLogin" && (
        <button type="button" className="btn ghost" onClick={onBack}>
          ← Zpět
        </button>
      )}
    </div>
  );
}
