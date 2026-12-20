/**
 * Nápověda — Začínáme (1.15.5, dřív část jedné dlouhé nápovědy).
 * Co je Bezpečně se Samem, jak hrát, tísňová čísla, menu a tři cesty.
 */
interface Props {
  /** Znovu ukáže úvodní obrazovku při prvním spuštění (1.18.0). */
  onShowIntro: () => void;
  /** Otevře průvodce pro rodiče (1.18.3) — od uloženého kroku. */
  onShowGuide: () => void;
}

export default function HelpStart({ onShowIntro, onShowGuide }: Props) {
  return (
    <div className="card help">
      <h2>Začínáme</h2>
      <p className="sub">Co je Bezpečně se Samem a jak s ním začít.</p>

      <p>
        Nastavení krok za krokem — profily dětí, adresa a tahák, AI
        dispečer, zvuk a hovor, vzhled, rodičovský PIN a soukromí.
        Postup se ukládá, takže můžete pokračovat tam, kde jste
        skončili:
      </p>
      <button type="button" className="menu-row" onClick={onShowGuide}>
        <span className="menu-text">
          Průvodce pro rodiče
          <small className="menu-sub">Nastavení krok za krokem, 7 krátkých kroků</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>

      <p>
        Při prvním spuštění se ukázala úvodní obrazovka pro rodiče — co je
        beta verze, na co si dát pozor a co funguje a co zatím ne. Kdykoliv
        si ji můžete přečíst znovu:
      </p>
      <button type="button" className="menu-row" onClick={onShowIntro}>
        <span className="menu-text">
          Úvodní informace
          <small className="menu-sub">Beta verze, rizika a co funguje / nefunguje</small>
        </span>
        <span className="chev" aria-hidden="true">›</span>
      </button>


      <details className="song-lyrics" open style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Co je Bezpečně se Samem</summary>
      <p>
        Bezpečně se Samem učí děti, jak zavolat pomoc, když se něco stane. Dítě si
        vybere situaci, vytočí číslo a popovídá si s cvičným dispečerem.
      </p>
      <p>
        <b>Důležité: tohle je JEN trénink a hra.</b> Z aplikace se nikdy
        doopravdy nikam nevolá. Když se něco stane doopravdy, volej{" "}
        <b>112</b>.
      </p>

      </details>

      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Jak hrát</summary>
      <ol>
        <li>Vyber, co se stalo.</li>
        <li>Vytoč číslo — 112 funguje vždy.</li>
        <li>Dispečerovi řekni, co se stalo a kde jsi.</li>
        <li>Poslouchej dispečera a odpovídej na jeho otázky.</li>
        <li>Na konci uvidíš hodnocení hvězdičkami.</li>
      </ol>
      <p>
        Za 3 hvězdičky musí být všechno bez chyby. Jedna chyba znamená 2
        hvězdičky, víc chyb 1 hvězdičku. Hvězdičky a počet pokusů se ukládají —
        můžeš se k situaci vrátit a zkusit ji lépe.
      </p>

      </details>

      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Tísňová čísla</summary>
      <ul>
        <li>
          <b>112</b> — tísňová linka, funguje vždy a na všechno
        </li>
        <li>
          <b>150</b> — hasiči
        </li>
        <li>
          <b>155</b> — záchranka
        </li>
        <li>
          <b>158</b> — policie
        </li>
      </ul>

      </details>

      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Menu dole</summary>
      <p>
        Dole na obrazovce je pořád stejné menu se čtyřmi záložkami:
      </p>
      <ul>
        <li>
          <b>Domov</b> — pokračování učení, bezpečí a pomoc, naučné moduly a světy, moje věci a režim podle potřeb
          a náhodná situace
        </li>
        <li>
          <b>Můj tahák</b> — krizová karta s adresou a čísly
        </li>
        <li>
          <b>Profily</b> — profily dětí a přehled pokroku pro rodiče
        </li>
        <li>
          <b>Více</b> — rozcestník s vyhledáváním: skupiny Zábava, Moje
          věci, Pro rodiče, Pomoc a informace a Komunita. Běžné věci
          (nastavení zvuku, vzhledu a jazyka, nápověda, aktualizace)
          jsou bez PINu; za PINem jsou jen citlivé věci pro rodiče —
          Účet rodiče (Synthesis ID), záznamy hovorů, správa profilů,
          přehled pokroku a vlastní situace
        </li>
      </ul>
      <p>
        Během číselníku a hovoru menu zmizí, aby nic neodvádělo pozornost —
        z hovoru se odchází přes „Ukončit trénink". Zpět z podstránky vede
        vždy na Domov.
      </p>

      </details>

      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Tři cesty, jak trénovat</summary>
      <p>
        Když web poprvé otevřete, ukáže se úvodní stránka: co je Bezpečně se Samem, pro koho je a jak trénink funguje. Na ní si vyberete
        jednu ze dvou cest:
      </p>
      <ul>
        <li>
          <b>Učit se přímo na webu</b> — trénink hned teď, nic se
          neinstaluje
        </li>
        <li>
          <b>Nainstalovat jako aplikaci (PWA)</b> — ikona na ploše,
          aplikace funguje i offline
        </li>
      </ul>
      <p>
        Android aplikace (APK) 1.20.8 je připravená jako beta/testovací verze — stejná aplikace jako web a PWA. Stará APK 1.18.7 je kvůli známým vážným vadám stažená a nepoužívejte ji.
      </p>
      <p>
        Volba se zapamatuje: když jste si vybrali učení na webu, při
        další návštěvě se trénink otevře rovnou. Z menu Více jde kdykoliv
        „Zpět na úvod".
      </p>

      </details>

      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Instalace jako aplikace</summary>
      <p>
        Aplikaci si můžete v prohlížeči na telefonu nainstalovat: v menu
        prohlížeče zvolte „Přidat na plochu" nebo „Instalovat aplikaci".
        Nainstalovaná aplikace funguje i offline a otevře se jako běžná
        aplikace bez adresního řádku. Když to prohlížeč nabídne, je na
        stránce instalace i tlačítko „Nainstalovat aplikaci".
      </p>
      </details>
    </div>
  );
}
