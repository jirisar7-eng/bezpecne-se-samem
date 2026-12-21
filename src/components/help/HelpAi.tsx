import { IconRobot } from "../MenuIcons";

interface Props {
  /** Otevře Nastavení rovnou na sekci AI dispečera (1.15.1). */
  onAiSettings: () => void;
}

/**
 * Nápověda — AI dispečer (1.17.0, dřív 1.15.5).
 * Zapnutí, klíč zdarma a návody krok za krokem. Od 1.18.22 (audit UX
 * 13. 12. 2026) jsou témata rozbalovací sekce a tabulka poskytovatelů
 * tu není podruhé — je jen v nastavení AI, sem vede odkaz.
 */
export default function HelpAi({ onAiSettings }: Props) {
  return (
    <div className="card help">
      <h2><IconRobot size={24} /> AI dispečer</h2>
      <p className="sub">Živé odpovědi dispečera — výchozí zdarma Groq a Cloudflare (netrénují), ostatní volitelně.</p>

      <p>
        V Nastavení pro rodiče jde zapnout živý AI dispečer — odpovídá
        dítěti volněji než předpřipravené texty. Výchozí zdarma jsou
        Groq a Cloudflare — oba netrénují na datech z hovoru. Ostatní
        poskytovatele zapínáte sami svým klíčem; klíč zůstává jen
        v tomto zařízení. Témata níže se rozbalují ťuknutím.
      </p>
      <button type="button" className="btn" onClick={onAiSettings}>
        Otevřít Nastavení pro rodiče → AI dispečer
      </button>

            <details className="song-lyrics" id="providers-table" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Přehled poskytovatelů a modelů</summary>

      <p>
        Srovnání poskytovatelů — jestli můžou trénovat na datech
        z hovoru, jestli jsou vhodní pro běžné používání a jaké mají
        limity zdarma — je v nastavení AI dispečera, aby nebylo
        na dvou místech. Stejná tabulka je i v podmínkách užití.
      </p>
      <button type="button" className="btn ghost" onClick={onAiSettings}>
        Otevřít přehled poskytovatelů v nastavení
      </button>

            </details>
      <details className="song-lyrics" id="ai-dispecer-help" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>AI dispečer (Groq, Cloudflare a další)</summary>

      <p>
        V nastavení pro rodiče jde zapnout živý AI dispečer — odpovídá dítěti
        volněji a reaguje na to, co opravdu řekne. Používá váš vlastní klíč
        (free tier) vybraného poskytovatele, který zůstává jen v tomto
        zařízení. Bez zapnuté AI jede pořád předpřipravený dispečer podle
        scénáře, a když AI neodpoví, hovor se k němu tiše vrátí.
      </p>
      <p>
        Všichni poskytovatelé mají stejné pojistky: do AI se nikdy
        neposílá jméno, telefon ani e-mail dítěte, adresa jen když je AI
        zapnuté, odpověď se před zobrazením kontroluje a při nejistotě
        jede předpřipravený dispečer. Liší se jen tím, jestli poskytovatel
        může texty hovoru použít k učení svých modelů — viz přehled poskytovatelů v nastavení AI.
      </p>
            </details>
      <details className="song-lyrics" id="volny-hovor" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Volný hovor s AI dispečerem</summary>

      <p><strong>Volný hovor je v této verzi dočasně vypnutý pro všechny; scénáře a trénink dál fungují. Safety Core je posílené, ale odborná revize a živý retest stále čekají.</strong></p>
      <p>
        Když bude volný hovor znovu povolený a AI dispečer zapnutý a klíč vložený, dítě si může z domova
        pustit volný hovor — povídá si s dispečerem volně, bez scénáře,
        a dispečer se ptá podle toho, co dítě řekne. Hovor je jasně
        označený jako volný AI hovor, ne jako scénářový trénink, a
        nehodnotí se hvězdičkami. AI může chybovat: její odpovědi nejsou
        odborným doporučením, nikdy netvrdí, že pomoc je na cestě, nikdy
        nedává zdravotnické pokyny a neptá se na jméno, telefon ani
        e-mail. Jde pořád jen o trénink — nikomu se doopravdy nevolá.
        Bez zapnuté AI a vloženého klíče domov místo volného hovoru
        nabídne zapnutí v nastavení.
      </p>
            </details>
      <details className="song-lyrics" id="gemini-key-guide" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Jak získat Gemini API klíč zdarma</summary>

      <p>
        Google Gemini je jeden z volitelných poskytovatelů. Klíč je zdarma a karta není
        potřeba:
      </p>
      <ol>
        <li>
          Otevři Google AI Studio na{" "}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            aistudio.google.com/apikey
          </a>{" "}
          a přihlas se účtem Google.
        </li>
        <li>Při první návštěvě odsouhlas podmínky — musí ti být 18+.</li>
        <li>Klikni na „Get API key" a pak „Create API key".</li>
        <li>Vyber projekt, nebo nech Google vytvořit nový.</li>
        <li>
          Klíč zkopíruj — chovej se k němu jako k heslu, nikomu ho neposílej
          a nedávej ho do screenshotu.
        </li>
        <li>
          V programu Bezpečně se Samem jdi do Nastavení pro rodiče → AI dispečer, vlož
          klíč a dej „Otestovat připojení".
        </li>
        <li>
          Když test projde, zapni AI dispečera. Když ne, jede dál
          předpřipravený dispečer.
        </li>
      </ol>
      <p>
        Free tier pro model Gemini Flash stačí na cvičné hovory — zhruba 15
        dotazů za minutu a 1 500 za den, limity se můžou měnit. Klíč kdykoliv
        smažeš nebo vytvoříš nový v AI Studio.
      </p>
      <p>
        Ve free tieru může Google použít odeslané texty ke zlepšování svých
        služeb — aplikace proto posílá jen text cvičného hovoru, nikdy jméno,
        telefon ani e-mail. Adresa z krizové karty se Gemini předat může,
        ale jen když je AI zapnuté. Když klíč unikne, smaž ho v AI
        Studio a vytvoř nový.
      </p>
            </details>
      <details className="song-lyrics" id="groq-key-guide" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Jak získat Groq API klíč zdarma</summary>

      <p>
        Groq je výchozí poskytovatel zdarma. Klíč je zdarma, platební
        metoda není potřeba:
      </p>
      <ol>
        <li>
          Otevři Groq konzoli na{" "}
          <a href="https://console.groq.com/keys" target="_blank" rel="noreferrer">
            console.groq.com/keys
          </a>{" "}
          a přihlas se (nebo si založ účet — stačí e-mail).
        </li>
        <li>Klikni na „Create API Key" a klíč si pojmenuj, třeba „Bezpečně se Samem".</li>
        <li>
          Klíč zkopíruj — začíná na „gsk_", chovej se k němu jako k heslu,
          nikomu ho neposílej a nedávej ho do screenshotu.
        </li>
        <li>
          V programu Bezpečně se Samem jdi do Nastavení pro rodiče → AI dispečer,
          vyber poskytovatele Groq, vlož klíč a dej „Otestovat připojení".
        </li>
        <li>
          Když test projde, zapni AI dispečera. Když ne, jede dál
          předpřipravený dispečer.
        </li>
      </ol>
      <p>
        Aplikace používá model openai/gpt-oss-20b, při nedostupnosti
        openai/gpt-oss-120b. Free limity podle dokumentace Groq dnes:
        30 dotazů za minutu a 1 000 za den na model — pro cvičné hovory
        to stačí. Podle zpráv se od 14. 12. 2026 limity mění; tohle
        číslo není z oficiálního zdroje potvrzené, ověřte aktuální
        limity na groq.com. Když klíč unikne, smaž ho v konzoli
        a vytvoř nový.
      </p>
            </details>
      <details className="song-lyrics" id="openrouter-key-guide" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Jak získat OpenRouter API klíč zdarma</summary>

      <p>
        OpenRouter je třetí podporovaný poskytovatel — přes jeden klíč
        zpřístupní free modely různých tvůrců:
      </p>
      <ol>
        <li>
          Otevři OpenRouter na{" "}
          <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
            openrouter.ai/keys
          </a>{" "}
          a přihlas se (nebo si založ účet).
        </li>
        <li>Klikni na „Create API Key" a klíč si pojmenuj.</li>
        <li>
          Klíč zkopíruj — začíná na „sk-or-", chovej se k němu jako
          k heslu, nikomu ho neposílej a nedávej ho do screenshotu.
        </li>
        <li>
          V programu Bezpečně se Samem jdi do Nastavení pro rodiče → AI dispečer,
          vyber poskytovatele OpenRouter, vlož klíč a dej „Otestovat
          připojení".
        </li>
        <li>
          Když test projde, zapni AI dispečera. Když ne, jede dál
          předpřipravený dispečer.
        </li>
      </ol>
      <p>
        Aplikace používá model openrouter/free — router automaticky
        vybere free model, protože katalog free modelů se mění. Free
        limity podle dokumentace OpenRouter: bez dobití 20 dotazů za
        minutu a 50 za den; po dobití alespoň 10 $ pak 20 za minutu
        a 1 000 za den. Počítá se na dotazy, den je podle UTC
        a neúspěšné dotazy se počítají taky. Když klíč unikne, smaž
        ho na openrouter.ai/keys a vytvoř nový.
      </p>
      <p>
        Pozor na trénování: OpenRouter sám texty k učení nepoužívá,
        ale free modely běží u různých tvůrců — a někteří z nich
        trénovat můžou. Proto je OpenRouter jen volitelný a před
        zapnutím v nastavení potvrdíte, že s tím počítáte.
      </p>
            </details>
      <details className="song-lyrics" id="cloudflare-key-guide" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Jak získat Cloudflare přístup zdarma</summary>

      <p>
        Cloudflare Workers AI je druhý výchozí poskytovatel zdarma —
        netrénuje na datech z hovoru. Místo jednoho klíče potřebuje
        ID účtu a API token:
      </p>
      <ol>
        <li>
          Otevři Cloudflare dashboard na{" "}
          <a href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer">
            dash.cloudflare.com
          </a>{" "}
          a přihlas se (nebo si založ účet — stačí e-mail, karta není potřeba).
        </li>
        <li>
          ID účtu (Account ID) najdeš vpravo dole na hlavní stránce
          dashboardu — zkopíruj ho do pole „ID účtu Cloudflare" v nastavení.
        </li>
        <li>
          API token vytvoříš vpravo nahoře přes profil → „API Tokens" →
          „Create Token" (stačí token s oprávněním pro Workers AI).
        </li>
        <li>
          Token zkopíruj — chovej se k němu jako k heslu, nikomu ho
          neposílej a nedávej ho do screenshotu.
        </li>
        <li>
          V programu Bezpečně se Samem jdi do Nastavení pro rodiče → AI dispečer,
          vyber poskytovatele Cloudflare, vlož ID účtu i token a dej
          „Otestovat připojení".
        </li>
        <li>
          Když test projde, zapni AI dispečera. Když ne, jede dál
          předpřipravený dispečer.
        </li>
      </ol>
      <p>
        Aplikace používá model @cf/openai/gpt-oss-20b, při nedostupnosti
        @cf/qwen/qwen3.8-27b. Free limity: 10 000 Neuronů
        za den a 300 dotazů za minutu — na malé modely to pro cvičné
        hovory stačí. Když token unikne, smaž ho v dashboardu a vytvoř nový.
      </p>
            </details>
      <details className="song-lyrics" id="custom-endpoint-guide" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Vlastní endpoint (libovolný poskytovatel)</summary>

      <p>
        Když máte API klíč u poskytovatele, který v seznamu není, nebo
        svůj vlastní placený klíč (třeba OpenAI, Claude přes kompatibilní
        bránu, DeepSeek nebo Mistral), můžete ho zapojit jako vlastní
        endpoint:
      </p>
      <ol>
        <li>
          V Nastavení pro rodiče → AI dispečer vyberte poskytovatele
          „Vlastní endpoint".
        </li>
        <li>
          Vyplňte adresu API (base URL) — například
          https://api.vas-poskytovatel.cz/v1. Aplikace k ní přidá
          /chat/completions.
        </li>
        <li>Vyplňte klíč (když endpoint klíč nevyžaduje, nechte prázdné) a model.</li>
        <li>Dejte „Otestovat připojení" — když test projde, zapněte AI dispečera.</li>
      </ol>
      <p>
        Zda váš poskytovatel trénuje na datech, záleží na něm — ověřte
        si to v jeho podmínkách, než ho zapnete pro dítě. Klíč zůstává
        jen v tomto zařízení a posílá se jen na adresu, kterou jste
        zadali. OpenAI, Claude, Grok, DeepSeek a Mistral nemají free
        tier — přes vlastní endpoint je můžete použít jen s vlastním
        placeným klíčem.
      </p>
      <p>
        Ostatní volitelní poskytovatelé (Z.ai, SambaNova, NVIDIA,
        Cohere, OVHcloud) se zapínají stejně: vyberete je v nastavení,
        vložíte klíč a model a dáte „Otestovat připojení". Jejich
        trénování, limity a vhodnost jsou v přehledu poskytovatelů
        v nastavení AI. OVHcloud jde
        i bez klíče (anonymně, 2 dotazy za minutu na model). NVIDIA
        trénuje a je jen na prototypování; Cohere je jen zkušební klíč
        (1 000 volání měsíčně); SambaNova jen 20 dotazů denně a jen
        náhledové modely.
      </p>
            </details>
      <details className="song-lyrics" id="server-ai-guide" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Serverový AI dispečer</summary>

      <p>
        Místo přímého volání z telefonu může hovor jít přes server — ten pak volá poskytovatele svým klíčem. Potřebujete účet rodiče
        s ověřeným e-mailem (zakládá ho jen dospělý) a souhlas zákonného
        zástupce se serverovým hovorem. Bez účtu a souhlasu serverová
        cesta neběží a nic se na server neukládá. Aplikace funguje
        plně i bez účtu, jen lokálně.
      </p>
      <p>
        Na serveru běží primárně Groq a Cloudflare (netrénují).
        Gemini, NVIDIA a OpenRouter na serveru jen se souhlasem rodiče
        a s varováním v nastavení — můžou trénovat na datech z hovoru,
        nebo to není ověřené — a jejich užití je na zvážení rodiče.
      </p>
      <p>
        <strong>ChatGPT účet:</strong> připojení zatím není dostupné —
        čeká na zpřístupnění od OpenAI, tlačítko v nastavení je proto
        zakázané s vysvětlením a žádný ChatGPT účet se nepřipojuje.
        Přihlášení přes Google rovněž zatím není zapnuté; účet
        e-mailem s ověřením a passkey fungují.
        <strong> Claude přes účet nejde</strong> (předplatné Claude Pro
        nezahrnuje API a OAuth pro třetí strany je podmínkami zakázaný)
        — jen přes API klíč z Claude Console, který v této verzi
        nepřidáváme. <strong>Gemini přes účet taky nejde</strong> bez
        vlastního Cloud projektu vývojáře — Gemini zůstává jen přes
        API klíč.
      </p>
      <p>
        <strong>Reset hesla e-mailem</strong> funguje, jen když je
        na serveru nastavené odesílání e-mailů: po požadavku
        v Účtu rodiče přijde odkaz pro nastavení nového hesla
        (platí 1 hodinu) a aplikace po odeslání požadavku řekne,
        jestli odkaz odešel. Bez nastaveného odesílání se požadavek
        jen uloží na server a odkaz nepřijde — pak jde účet smazat
        (i s daty) a založit znovu.
      </p>
      </details>
    </div>
  );
}
