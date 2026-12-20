import { useState } from "react";
import { IconHealth } from "./MenuIcons";

/**
 * Stránka Podpora (1.11.0) — jak rodiče můžou podpořit další vývoj
 * Bezpečně se Samem a dalších aplikací pro děti. Klidný tón, žádný
 * nátlak, podpora je dobrovolná a žádná částka není „správná".
 *
 * Platební údaje (1.18.8, požadavek Jiřího): QR kód pro platbu
 * (SPAYD) je viditelný rovnou — textové skenery ho nepřečtou.
 * Textové údaje (IBAN, BIC, banka, příjemce) se ukážou až po
 * jednoduché kontrole robota (zaškrtávátko + početní otázka, bez
 * externí captcha služby a sledování, funguje i offline), aby je
 * automatické skenery nenašly v čitelném textu stránky. Údaje se
 * do stránky vloží až po splnění kontroly a v kódu jsou uložené
 * po částech; cílem je odradit skenery, ne dokonalá ochrana.
 * Měna je česká koruna (CZK), částku si dárce volí v bance.
 */

/** Části platebních údajů — skládají se až po kontrole robota. */
const ACCOUNT_PARTS = {
  recipient: ["Jiří", " Šár"],
  iban: ["LT20", " 3250", " 0279", " 5466", " 6874"],
  bic: ["REVO", "LT21"],
  bank: ["Revolut Bank UAB, Konstitucijos ave. 21B, ", "08130 Vilnius, Lithuania"],
  currency: "CZK",
};

function revealAccount() {
  return {
    recipient: ACCOUNT_PARTS.recipient.join(""),
    iban: ACCOUNT_PARTS.iban.join(""),
    bic: ACCOUNT_PARTS.bic.join(""),
    bank: ACCOUNT_PARTS.bank.join(""),
    currency: ACCOUNT_PARTS.currency,
  };
}

function randomQuestion() {
  const a = 2 + Math.floor(Math.random() * 8);
  const b = 2 + Math.floor(Math.random() * 8);
  return { a, b, answer: a + b };
}

interface Props {
  onBack: () => void;
}

export default function SupportScreen({ onBack }: Props) {
  const [stage, setStage] = useState<"hidden" | "check" | "shown">("hidden");
  const [question, setQuestion] = useState(randomQuestion);
  const [notRobot, setNotRobot] = useState(false);
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState(false);

  const confirm = () => {
    if (notRobot && Number(answer.trim()) === question.answer) {
      setStage("shown");
      setError(false);
    } else {
      setError(true);
      setQuestion(randomQuestion());
      setAnswer("");
    }
  };

  const account = stage === "shown" ? revealAccount() : null;

  return (
    <div className="card help">
      <h2><IconHealth size={24} /> Podpora</h2>
      <p className="sub">
        Bezpečně se Samem je zdarma a bez reklam. Když
        vám pomáhá, můžete podpořit jeho další vývoj — nebo vznik
        dalších aplikací pro děti.
      </p>

      <h3>Podpora bankovním převodem</h3>
      <p>
        <img
          src={"/qr-platba.svg"}
          alt="QR kód pro platbu bankovním převodem"
          width="220"
          height="220"
        />
      </p>
      <p>Naskenuj v bankovní aplikaci a zvol částku.</p>
      <p>
        Stačí poslat libovolnou částku. Do zprávy pro příjemce
        můžete napsat „Bezpečně se Samem" — nepovinné, jen aby bylo
        poznat, že podpora jde na Bezpečně se Samem.
      </p>

      {stage === "hidden" && (
        <button
          type="button"
          className="btn blue"
          onClick={() => setStage("check")}
        >
          Zobrazit platební údaje
        </button>
      )}

      {stage === "check" && (
        <div>
          <p>
            Pro ty, kdo QR kód nemůžou naskenovat: textové údaje
            ukážeme po jednoduché kontrole, aby je nenašly
            automatické skenery.
          </p>
          <label className="radio-row">
            <input
              type="checkbox"
              checked={notRobot}
              onChange={(e) => setNotRobot(e.target.checked)}
            />
            <span>Nejsem robot</span>
          </label>
          <p>
            <label>
              Kolik je {question.a} + {question.b}?{" "}
              <input
                type="number"
                inputMode="numeric"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                aria-label={`Kolik je ${question.a} + ${question.b}?`}
              />
            </label>
          </p>
          {error && (
            <p role="alert">
              To nesedí — zkuste to prosím znovu. Zaškrtněte
              „Nejsem robot" a spočítejte příklad.
            </p>
          )}
          <button type="button" className="btn blue" onClick={confirm}>
            Potvrdit a zobrazit údaje
          </button>
        </div>
      )}

      {account && (
        <p>
          Příjemce: <b>{account.recipient}</b>
          <br />
          IBAN: <b>{account.iban}</b>
          <br />
          BIC / SWIFT: <b>{account.bic}</b>
          <br />
          Banka: {account.bank}
          <br />
          Měna: česká koruna ({account.currency})
        </p>
      )}

      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)", marginTop: 16 }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Proč podpořit</summary>
      <p>
        Vaše podpora jde na další vývoj programu Bezpečně se Samem — nové situace k
        nácviku, nové hlasy a jazyky — a na další aplikace pro děti,
        třeba nácvik volání pro další věkové skupiny nebo další
        pomůcky pro děti s PAS a ADHD.
      </p>
      <p>
        Podpora je dobrovolná. Aplikace zůstane zdarma pro všechny,
        ať už podpoříte, nebo ne. Žádná částka není „správná" —
        pomůže každá.
      </p>

      </details>

      <h3>Jiná podpora než peníze</h3>
      <ul>
        <li>
          <b>Zpětná vazba</b> — napište, co vašemu dítěti pomohlo
          a co mu v aplikaci chybí. Pomůže to víc než peníze.
        </li>
        <li>
          <b>Sdílení</b> — řekněte o aplikaci dalším rodičům, třeba
          ve skupině, kde jste se o ní dozvěděli.
        </li>
        <li>
          <b>Nápad na další aplikaci</b> — co by vašemu dítěti
          pomohlo nacvičit nebo se naučit? Napište nám.
        </li>
      </ul>

      <button className="btn ghost" onClick={onBack}>
        ← Zpět na domov
      </button>
    </div>
  );
}
