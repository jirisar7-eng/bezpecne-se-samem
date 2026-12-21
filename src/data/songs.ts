import { assetUrl } from "../lib/assetUrl";
/**
 * Písničky se Samem (1.18.8) — vlastní hudební identita programu,
 * vytvořená v Suno AI z textů připravených pro projekt (účet Jiřího).
 * Soubory jsou v public/audio/, názvy se nemění.
 *
 * Druhy se zpěvem: hymna (čísla 150/155/158/112), klidové
 * skladby, výuková Kdy volat a kdy ne a krátká znělka.
 * Klidný hlas a Kdy volat a kdy ne přibyly 13. 12. 2026;
 * účet Suno je bezplatný a licence čeká na ověření. K nim čtyři instrumentální (bez zpěvu):
 * pochod záchranářů a klidné místo ke snění, každé ve 2 verzích —
 * hodí se jako hudba na pozadí, protože neruší soustředění.
 * Hudba je podpůrný prvek, ne součást krizového protokolu — při
 * hovoru a předčítání vždy ztichne (lib/music).
 */

export type SongKind = "anthem" | "calm" | "jingle" | "march" | "dream" | "learn";

export interface Song {
  id: string;
  /** Soubor v public/audio/. */
  file: string;
  title: string;
  /** Délka pro zobrazení, např. „1:12". */
  duration: string;
  kind: SongKind;
  /** Bez zpěvu — na obrazovce písniček ve skupině „Bez zpěvu". */
  instrumental?: boolean;
  /** Krátký popis: co to je a k čemu se hodí. */
  description: string;
  /** Obrázek skladby v public/ (offline v precache, bez textu v obrázku). */
  image: string;
  /** Alt obrázku česky a slovensky. */
  imageAlt: { cs: string; sk: string };
  /**
   * Text písně (návrh z Notionu, sekce Hudební identita).
   * Jednotlivé verze se v nahrávce můžou mírně lišit.
   * Instrumentální skladby text nemají.
   */
  lyrics?: string;
}

/** Text hymny — návrh z Notionu; verze se můžou mírně lišit. */
const HYMNA_TEXT = `Hej, hej, už je čas,
malý hrdina je tu zas!
Nádech, výdech, klidně stůj,
pomoc zavoláš, tak se neboj!

Když se něco přihodí,
když se někdo necítí,
najdi dospělého, řekni, co se stalo,
a když je třeba, volej, aby se pomáhalo.

Řekni, kde jsi, co se děje,
každá správná zpráva pomůže.
Nemusíš se ničeho bát,
dispečer se bude ptát.

Jeden nádech, žádný spěch,
máš svůj hlas a odvahu v něm!

Hej! Hej! Malý záchranáři!
I tvůj hlas má velkou sílu!
Jedna-jedna-dva, pomoc zavoláš,
když je někdo v nebezpečí, správnou cestu znáš!

Hej! Hej! Neboj, nejsi sám!
Na druhém konci někdo pomáhá!
Zůstaň na lince, poslouchej,
a na otázky odpovídej!

Sto padesát, když oheň hoří,
sto padesát pět, když zdraví se zhorší.
Sto padesát osm, policie přijede,
jedna-jedna-dva, když nevíš, kdo pomůže.

Nemusíš být velký hrdina,
stačí říct, co se právě stalo.
I když se ti trochu třese hlas,
někdo na druhém konci poslouchá.

Malý záchranář,
odvahu v srdci má.
Malý záchranář,
už víš, co dělat máš!`;

/** Text klidové písničky — návrh z Notionu. */
const KLIDOVA_TEXT = `Zavři oči, nádech, výdech,
všechno zvládneš, krok za krokem.

Když je kolem trochu hluk,
když se bojíš, ztiš svůj zvuk.
Pomalu se nadechni,
na chvilku se zastav s ním.

Každá otázka má svůj čas,
každý příběh má svůj hlas.
Nemusíš vše umět hned,
pomalu poznáš celý svět.

Jsme tu s tebou, nejsi sám,
pomoc najdeš, když ji znáš.
Krok za krokem, pomalu,
zvládneš cestu za chvíli.

Jsme tu s tebou, věř si dál,
každý z nás se někdy bál.
Stačí zkusit, stačí chtít,
nové věci pochopit.

Někdy stačí říct pár slov,
někdy zavolat si o pomoc.
Když si nevíš rady sám,
vždycky můžeš říct: „Já se ptám."

Nádech, výdech, všechno znáš,
malý krok a sílu máš.
Jsme tu s tebou…
Nejsi sám.`;

/** Text znělky — návrh z Notionu. */
const ZNELKA_TEXT = `Hej! Hej!
Už jsme tu!

Když se něco přihodí,
víme, kdo nám poradí!

Malý záchranář!
Odvahu v srdci má!
Malý záchranář!
Už ví, co dělat má!`;

/** Text písničky Klidný hlas — návrh 13. 12. 2026. */
const KLIDNY_HLAS_TEXT = `Nádech, výdech, pomalu,
klidný hlas mám.
Jednu větu řeknu,
pak poslouchám.

Když se mi třese hlas,
to vůbec nevadí.
Nadechnu se pomalu,
slova se srovnají.

Dispečer se zeptá,
já odpovím.
Když něčemu nerozumím,
řeknu: zopakujte, prosím.`;

/** Text písničky Kdy volat a kdy ne — návrh 13. 12. 2026. */
const KDY_VOLAT_TEXT = `Když je někdo v nebezpečí,
volám, to je správné.
Když si jenom hraju,
nevolám, to je jasné.

Když hoří nebo někdo leží,
když někdo ubližuje,
to je chvíle pro volání,
to každý pozná.

Když jsem ztratil hračku,
když se nudím doma,
řeknu to dospělému,
linka není hračka.`;

export const SONGS: Song[] = [
  { id: "hymna-1", file: "hymna-1-112.mp3", title: "Hymna — Neboj, víš co dělat (verze 1)", duration: "1:12", kind: "anthem", description: "Hlavní písnička programu. Zpívá se v ní, kdy volat hasiče, záchranku, policii a kdy číslo 112.", image: "images/songs/hymna.webp", imageAlt: { cs: "Sam zpívá hymnu, za ním hasičské auto, sanitka a policejní auto", sk: "Sam spieva hymnu, za ním hasičské auto, sanitka a policajné auto" }, lyrics: HYMNA_TEXT },
  { id: "hymna-2", file: "hymna-2-115.mp3", title: "Hymna — Neboj, víš co dělat (verze 2)", duration: "1:16", kind: "anthem", description: "Druhá verze hymny s čísly 150, 155, 158 a 112.", image: "images/songs/hymna.webp", imageAlt: { cs: "Sam zpívá hymnu, za ním hasičské auto, sanitka a policejní auto", sk: "Sam spieva hymnu, za ním hasičské auto, sanitka a policajné auto" }, lyrics: HYMNA_TEXT },
  { id: "hymna-3", file: "hymna-3-242.mp3", title: "Hymna — Neboj, víš co dělat (verze 3)", duration: "2:42", kind: "anthem", description: "Delší verze hymny — o odvaze zavolat pomoc a zůstat na lince.", image: "images/songs/hymna.webp", imageAlt: { cs: "Sam zpívá hymnu, za ním hasičské auto, sanitka a policejní auto", sk: "Sam spieva hymnu, za ním hasičské auto, sanitka a policajné auto" }, lyrics: HYMNA_TEXT },
  { id: "hymna-4", file: "hymna-4-312.mp3", title: "Hymna — Neboj, víš co dělat (verze 4)", duration: "3:12", kind: "anthem", description: "Nejdelší verze hymny pro společný poslech a zpívání.", image: "images/songs/hymna.webp", imageAlt: { cs: "Sam zpívá hymnu, za ním hasičské auto, sanitka a policejní auto", sk: "Sam spieva hymnu, za ním hasičské auto, sanitka a policajné auto" }, lyrics: HYMNA_TEXT },
  { id: "klidova-1", file: "jsme-tu-s-tebou-1-247.mp3", title: "Jsme tu s tebou (verze 1)", duration: "2:47", kind: "calm", description: "Klidná písnička o tom, že dítě v těžké chvíli není samo a může si říct o pomoc.", image: "learning-images/pv-strach.webp", imageAlt: { cs: "Sam odpočívá u polštáře ve tvaru srdce", sk: "Sam odpočíva pri vankúši v tvare srdca" }, lyrics: KLIDOVA_TEXT },
  { id: "klidova-2", file: "jsme-tu-s-tebou-2-259.mp3", title: "Jsme tu s tebou (verze 2)", duration: "2:59", kind: "calm", description: "Druhá verze klidné písničky, vhodná i jako tichý podkres.", image: "learning-images/pv-strach.webp", imageAlt: { cs: "Sam odpočívá u polštáře ve tvaru srdce", sk: "Sam odpočíva pri vankúši v tvare srdca" }, lyrics: KLIDOVA_TEXT },
  { id: "klidny-hlas-1", file: "klidny-hlas-1-158.mp3", title: "Klidný hlas, pomalá slova (verze 1)", duration: "1:58", kind: "calm", description: "Klidná písnička o dýchání a pomalé řeči při hovoru: nádech, výdech, jedna věta a pak poslouchám.", image: "learning-images/eh-zklidneni.webp", imageAlt: { cs: "Sam klidně dýchá se zavřenýma očima", sk: "Sam pokojne dýcha so zatvorenými očami" }, lyrics: KLIDNY_HLAS_TEXT },
  { id: "klidny-hlas-2", file: "klidny-hlas-2-210.mp3", title: "Klidný hlas, pomalá slova (verze 2)", duration: "2:10", kind: "calm", description: "Druhá verze písničky o klidném hlasu a pomalých slovech při hovoru s dispečerem.", image: "learning-images/eh-zklidneni.webp", imageAlt: { cs: "Sam klidně dýchá se zavřenýma očima", sk: "Sam pokojne dýcha so zatvorenými očami" }, lyrics: KLIDNY_HLAS_TEXT },
  { id: "kdy-volat-1", file: "kdy-volat-kdy-ne-1-052.mp3", title: "Kdy volat a kdy ne (verze 1)", duration: "0:52", kind: "learn", description: "Krátká písnička o tom, kdy volat pomoc a kdy říct dospělému — linka není hračka.", image: "learning-images/pv-pozdrav.webp", imageAlt: { cs: "Sam mává vedle velkého telefonu", sk: "Sam máva vedľa veľkého telefónu" }, lyrics: KDY_VOLAT_TEXT },
  { id: "kdy-volat-2", file: "kdy-volat-kdy-ne-2-054.mp3", title: "Kdy volat a kdy ne (verze 2)", duration: "0:54", kind: "learn", description: "Druhá verze písničky o tom, kdy volat a kdy nevolat z legrace.", image: "learning-images/pv-pozdrav.webp", imageAlt: { cs: "Sam mává vedle velkého telefonu", sk: "Sam máva vedľa veľkého telefónu" }, lyrics: KDY_VOLAT_TEXT },
  { id: "znelka", file: "znelka-027.mp3", title: "Znělka — Jsme připraveni", duration: "0:27", kind: "jingle", description: "Krátká znělka programu — Samův hudební podpis.", image: "images/sam-cely.webp", imageAlt: { cs: "Sam mává na uvítanou", sk: "Sam máva na privítanie" }, lyrics: ZNELKA_TEXT },
  { id: "pochod-1", file: "pochod-1-118.mp3", title: "Pochod záchranářů (bez zpěvu, verze 1)", duration: "1:18", kind: "march", instrumental: true, description: "Instrumentální pochod bez zpěvu — melodie vhodná jako podkres i k pochodování.", image: "images/songs/pochod.webp", imageAlt: { cs: "Sam pochoduje a bubnuje na bubínek", sk: "Sam pochoduje a bubnuje na bubienok" } },
  { id: "pochod-2", file: "pochod-2-118.mp3", title: "Pochod záchranářů (bez zpěvu, verze 2)", duration: "1:18", kind: "march", instrumental: true, description: "Druhá verze instrumentálního pochodu bez zpěvu.", image: "images/songs/pochod.webp", imageAlt: { cs: "Sam pochoduje a bubnuje na bubínek", sk: "Sam pochoduje a bubnuje na bubienok" } },
  { id: "klidne-misto-1", file: "klidne-misto-1-304.mp3", title: "Klidné místo ke snění (bez zpěvu, verze 1)", duration: "3:04", kind: "dream", instrumental: true, description: "Klidná instrumentální skladba bez zpěvu — doporučená jako hudba na pozadí, neruší soustředění.", image: "images/songs/klidne-misto.webp", imageAlt: { cs: "Sam spí pod stromem pod hvězdami", sk: "Sam spí pod stromom pod hviezdami" } },
  { id: "klidne-misto-2", file: "klidne-misto-2-304.mp3", title: "Klidné místo ke snění (bez zpěvu, verze 2)", duration: "3:04", kind: "dream", instrumental: true, description: "Druhá verze klidné instrumentální skladby bez zpěvu.", image: "images/songs/klidne-misto.webp", imageAlt: { cs: "Sam spí pod stromem pod hvězdami", sk: "Sam spí pod stromom pod hviezdami" } },
];

/** Cesta k souboru skladby (relativní ke kořenu aplikace). */
export function songUrl(song: Song): string {
  return assetUrl(`audio/${song.file}`);
}

/**
 * Výběr skladby pro hudbu na pozadí v nastavení.
 * „dream" = Klidné místo ke snění (bez zpěvu) — doporučená
 * výchozí, neruší soustředění. „march" = Pochod záchranářů
 * (bez zpěvu), „calm" = Jsme tu s tebou, „anthem" = hymna.
 */
export type MusicTrackChoice = "dream" | "march" | "calm" | "anthem";

/** Skladba, která hraje na pozadí pro danou volbu (ve smyčce). */
export function backgroundSong(choice: MusicTrackChoice | undefined): Song {
  switch (choice) {
    case "anthem":
      return SONGS.find((s) => s.id === "hymna-1") ?? SONGS[0];
    case "calm":
      return SONGS.find((s) => s.id === "klidova-1") ?? SONGS[0];
    case "march":
      return SONGS.find((s) => s.id === "pochod-1") ?? SONGS[0];
    case "dream":
    default:
      return SONGS.find((s) => s.id === "klidne-misto-1") ?? SONGS[0];
  }
}
