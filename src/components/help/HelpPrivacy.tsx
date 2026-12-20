/**
 * Nápověda — Soukromí (1.15.5, dřív část jedné dlouhé nápovědy).
 * Co zůstává v zařízení a čtyři výjimky, o kterých mají rodiče vědět.
 */
export default function HelpPrivacy() {
  return (
    <div className="card help">
      <h2>Soukromí</h2>
      <p className="sub">Co zůstává v zařízení a co se odesílá.</p>

      <p>
        Pokrok, nastavení, profily a krizová karta zůstávají jen v tomto
        prohlížeči na tomto zařízení. Nejsou tu reklamy. Synchronizace
        mezi zařízeními je vypnutá, dokud ji rodič sám nezapne
        v nastavení Účet rodiče (Synthesis ID).
      </p>
      <p>Jsou výjimky, o kterých máte vědět:</p>
      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Anonymní statistiky</summary>
        <p>
          Souhrnné počty (návštěvy, zahájené
          a dokončené tréninky, stažení APK a anonymní zdroj návštěvy —
          jen doména odkazu a UTM parametry) se počítají u všech bez
          souhlasu, bez cookies a bez ukládání IP adresy — žádná jména,
          adresy ani údaje o dětech; události se na serveru uchovávají
          nejvýš 2 roky. Jen se souhlasem rodiče v cookies liště nebo
          v nastavení Soukromí a data se navíc z IP adresy spočítá
          jednosměrný otisk pro denní počet unikátních připojení; IP
          se neukládá a otisk se do 48 hodin smaže. Odmítnutí zastaví
          jen otisk, anonymní součty běží dál.
        </p>
      </details>
      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Podněty</summary>
        <p>
          Když nám rodič napíše podnět a souhlasí se
          zveřejněním, odešle se jeho text a případný kontakt — jen proto,
          abychom mohli odpovědět. Veřejně se ukáže jen text, až po
          schválení. Schválený podnět se na serveru uchovává nejvýš 1 rok,
          zamítnutý se maže do 30 dnů a kontakt se po vyřízení smaže.
        </p>
      </details>
      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>AI dispečer</summary>
        <p>
          Když ho rodič zapne, posílá se zredigovaná
          historie hovoru zvolenému poskytovateli AI (podle nastavení —
          např. Groq, Cloudflare, Gemini nebo jiný) — bez jména, telefonu
          a e-mailu. Adresa z krizové karty se poskytovateli předat může,
          ale jen když je AI zapnuté, aby dispečer vedl trénink věrněji.
          Když AI vypnete, adresa se nikam neodesílá.
        </p>
      </details>
      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Synchronizace (jen se souhlasem)</summary>
        <p>
          Když ji přihlášený
          rodič zapne, profily včetně krizové karty a adresy, pokrok,
          odznaky, vlastní situace a nastavení se uloží na server pod
          účet rodiče a sladí se mezi zařízeními. AI klíče, rodičovský
          PIN ani aktivní profil se nikdy nesynchronizují. Odvolání
          souhlasu synchronizovaná data ze serveru okamžitě vymaže;
          export dat jde stáhnout v nastavení účtu.
        </p>
      </details>
      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Klíč instalace (Synthesis Control)</summary>
        <p>
          Při prvním spojení se serverem si aplikace sama zdarma aktivuje
          pseudonymní klíč instalace edice COMMUNITY. Server dostane jen
          náhodné číslo instalace, název produktu, verzi aplikace a
          platformu — žádné údaje dítěte ani polohu. Země se posílá jen
          tehdy, když ji rodič výslovně zvolí v nastavení Licence, kde
          jde klíč i vypnout a smazat v zařízení i na serveru. Základní
          funkce klíč nikdy neblokuje.
        </p>
      </details>
      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Hlasový vstup</summary>
        <p>
          Používá Web Speech API prohlížeče, které
          může posílat audio externímu poskytovateli podle prohlížeče.
        </p>
      </details>
      <p>
        Klíč poskytovatele AI je uložený jen v tomto zařízení, ale není před jeho
        uživatelem tajný — kdokoli, kdo má telefon v ruce, ho může
        v nastavení přečíst.
      </p>
      <details className="song-lyrics" style={{ borderTop: "1px solid var(--border)" }}>
        <summary style={{ display: "list-item", padding: "14px 0" }}>Rodičovský PIN</summary>
      <p>
        PIN na sekci „Více" se ukládá jen v tomto zařízení jako hash se
        solí — nikdy jako čitelný text a nikam se neposílá. Zapomenutý PIN
        jde resetovat jen přes přihlášení k rodičovskému účtu (identitu
        ověří server). Bez účtu reset nejde — jediná cesta je vymazání
        dat aplikace, které smaže i všechna lokální data.
      </p>

      </details>
    </div>
  );
}
