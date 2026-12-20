import SamMascot from "./SamMascot";
import { APP_VERSION, APP_VERSION_LABEL } from "../data/version";

/**
 * Úvodní obrazovka při prvním spuštění (1.18.0) — jen pro rodiče.
 *
 * Ukáže se jen při prvním spuštění; bez potvrzení „Přečetl jsem,
 * rozumím" se dál nejde a nejde ji přeskočit. Potvrzení se uloží
 * lokálně (lib/intro.ts) a při dalším spuštění se už neukazuje.
 * Znovu k nalezení v nápovědě (Začínáme → „Úvodní informace").
 *
 * Obsah je poctivý a jen v bodech: fáze vývoje, rizika a dva
 * seznamy — co stoprocentně funguje (jen to, co je opravdu ověřené
 * testy/buildem v 1.17.0) a co nefunguje / není hotové / není
 * ověřené. Nic se nepřehání, nic se nevymýšlí. Design přesně
 * 1.18.0: stejná paleta, Nunito, zaoblení 22 px, Sam.
 */

interface Props {
  /** firstRun = před prvním vstupem do aplikace (blokuje); revisit = z nápovědy (jen ke čtení). */
  mode: "firstRun" | "revisit";
  /** firstRun: uloží potvrzení a zavře; revisit: jen zavře. */
  onDone: () => void;
}

/** Co je ověřené testy/buildem aktuální verze — smí do seznamu „funguje". */
export const INTRO_WORKS: string[] = [
  "Trénink volání: 23 větvených scénářů, číselník a hovor s dispečerem v řečové bublině",
  "Výuka: Najdi nebezpečí, větvené rozhodovací a sociální příběhy, Kdy volat které číslo, Linka bezpečí",
  "15 písniček se Samem, 39 omalovánek s editorem, tahák (krizová karta), kvíz na adresu, hvězdičky, odznaky a Cesta pokroku",
  "Profily dětí a nastavení — data zůstávají v zařízení, synchronizace mezi zařízeními je volitelná se souhlasem rodiče",
  "AI dispečer ve scénářích s vlastním klíčem rodiče (výchozí Groq a Cloudflare, netrénují) nebo serverovou cestou s účtem a souhlasem; záznamy hovorů pro rodiče jen v zařízení",
];

/** Co nefunguje / není hotové / není ověřené — poctivě sem, ne do „funguje". */
export const INTRO_NOT_WORKING: string[] = [
  "Volný hovor je v této verzi dočasně vypnutý pro všechny; scénáře a trénink dál fungují. Safety Core je posílené, ale odborná revize a živý retest stále čekají.",
  "Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji.",
  "Obsah (zdraví, požární bezpečnost, výuková karta) čeká na odbornou revizi — není odborně schválený",
  "Skutečné volání z aplikace (Je to skutečné) je připravené, ale zatím vůbec neaktivní — dítě ho neuvidí a aplikace žádné skutečné číslo nevytočí",
  "Režim učení „Školní“ v profilech existuje; školní správa tříd a žáků zatím neexistuje — bezplatná partnerská licence ji jen připravuje a opravňuje",
  "Reset hesla e-mailem funguje, jen když je na serveru nastavené odesílání e-mailů — aplikace po požadavku řekne, jestli odkaz odešel",
];

export default function IntroScreen({ mode, onDone }: Props) {
  return (
    <div className="card intro-card">
      <div className="intro-hero">
        <SamMascot width={96} />
        <div>
          <span className="train-badge">BETA · {APP_VERSION}</span>
          <h2>Než začnete trénovat</h2>
          <p className="sub">
            Tohle je zkušební verze, ne hotový produkt. Přečtěte si prosím,
            co aplikace umí — a co zatím neumí.
          </p>
        </div>
      </div>

      <h3>Verze {APP_VERSION_LABEL}</h3>
      <p>
        Bezpečně se Samem je pořád ve vývoji a testuje se s prvními rodinami.
        Některé věci už fungují spolehlivě, jiné se teprve dokončují
        a ověřují. Nic tu není hotové „napořád" — aplikace se bude měnit.
      </p>

      <h3>Na co si dát pozor</h3>
      <ul className="intro-list">
        <li>Zdravotnické scénáře a tipy čekají na odbornou revizi — neberte je jako schválené návody.</li>
        <li>AI dispečer je jen trénink a nikdy netvrdí, že pomoc je na cestě.</li>
        <li>Aplikace nenahrazuje skutečné volání ani první pomoc — v krizi volejte 112.</li>
        <li>Synchronizace mezi zařízeními je vypnutá, dokud ji rodič nezapne v nastavení účtu — do té doby jsou data jen v tomto zařízení.</li>
        <li>Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji.</li>
      </ul>

      <h3>Co funguje</h3>
      <ul className="intro-list intro-works">
        {INTRO_WORKS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <h3>Co zatím nefunguje nebo není hotové</h3>
      <ul className="intro-list intro-not-working">
        {INTRO_NOT_WORKING.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <p className="hint-text">
        Bezpečně se Samem je práce studia Synthesis, součást projektu Táta má
        právo. Podrobnosti jsou v podmínkách užití a v nápovědě.
      </p>

      {/* UX 1.18.23: potvrzení bylo na 1,63 obrazovky. Obsah
          (rizika, co funguje/nefunguje) se nekrátí, akce je sticky
          dole a viditelná hned. */}
      <div
        style={{
          position: "sticky",
          bottom: 8,
          background: "var(--surface)",
          padding: "8px 0 4px",
          marginTop: 12,
        }}
      >
        <button type="button" className="btn" onClick={onDone} style={{ marginTop: 0, minHeight: 56, fontSize: 17 }}>
          {mode === "firstRun" ? "Rozumím, pokračovat" : "Zavřít"}
        </button>
        {mode === "firstRun" && (
          <p className="small-note" style={{ marginBottom: 0 }}>Pokračováním souhlasíte se stavem aplikace popsaným výše. Upozornění se pro tuto verzi znovu nezobrazí; znovu ho najdete v nápovědě a v Co je nového.</p>
        )}
      </div>
    </div>
  );
}
