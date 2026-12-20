/**
 * „Kdy volat které číslo" (1.18.7) — piktogramové dlaždice situací
 * podle linek. Situace jsou odvozené přesně z 23 scénářů a jejich
 * linek (scenarioId odkazuje na scénář), nic navíc. Barvy linek jsou
 * stálé: 112 #18332E, 150 #B94A2E, 155 #C23B4E, 158 #356FA3.
 * 116 111 sem nepatří — není to tísňové číslo (viz Linka bezpečí).
 */

export interface NumberTile {
  /** Krátký popisek situace (pro dítě, min. 17 px). */
  label: string;
  /** Ilustrace dlaždice (public/illustrations/). */
  illustration: string;
  /** Scénář, ze kterého situace vychází; null = obecná rada 112. */
  scenarioId: string | null;
}

export interface NumberSection {
  number: string;
  name: string;
  color: string;
  tiles: NumberTile[];
}

export const NUMBER_SECTIONS: NumberSection[] = [
  {
    number: "150",
    name: "Hasiči",
    color: "#B94A2E",
    tiles: [
      { label: "Hoří", illustration: "images/scenar-pozar.webp", scenarioId: "pozar" },
      { label: "Zápach plynu", illustration: "images/spot/scenar-plyn.webp", scenarioId: "plyn" },
      { label: "Bouřka a povodeň", illustration: "images/spot/scenar-bourka.webp", scenarioId: "bourka" },
    ],
  },
  {
    number: "155",
    name: "Záchranka",
    color: "#C23B4E",
    tiles: [
      { label: "Někdo se zranil", illustration: "images/scenar-zraneni.webp", scenarioId: "uraz" },
      { label: "Někdo nereaguje", illustration: "images/scenar-nereaguje.webp", scenarioId: "bezvedomi" },
      { label: "Dopravní nehoda", illustration: "images/spot/scenar-nehoda.webp", scenarioId: "nehoda" },
      { label: "Popálenina", illustration: "images/spot/scenar-popalenina.webp", scenarioId: "popalenina" },
      { label: "Silné krvácení", illustration: "images/scenar-krvaceni.webp", scenarioId: "krvaceni" },
      { label: "Dusí se", illustration: "images/scenar-duseni.webp", scenarioId: "dusi-se" },
      { label: "Topí se", illustration: "images/spot/scenar-tonuti.webp", scenarioId: "topi-se" },
      { label: "Alergická reakce", illustration: "images/spot/scenar-alergie.webp", scenarioId: "alergie" },
      { label: "Zlomenina / pád z výšky", illustration: "images/spot/scenar-zlomenina.webp", scenarioId: "zlomenina" },
      { label: "Epileptický záchvat", illustration: "images/spot/scenar-krece.webp", scenarioId: "zachvat" },
      { label: "Otrava", illustration: "images/spot/scenar-otraava.webp", scenarioId: "otrava" },
      { label: "Kousnutí zvířetem", illustration: "images/spot/scenar-kousnuti.webp", scenarioId: "kousnuti" },
      { label: "Pořezání", illustration: "images/spot/scenar-rez.webp", scenarioId: "porezani" },
    ],
  },
  {
    number: "158",
    name: "Policie",
    color: "#356FA3",
    tiles: [
      { label: "Ztratil jsem se", illustration: "images/spot/scenar-ztraceny.webp", scenarioId: "ztraceny" },
      { label: "Cizí člověk", illustration: "images/spot/scenar-cizinec.webp", scenarioId: "cizinec" },
      { label: "Vloupání", illustration: "images/scenar-vloupani.webp", scenarioId: "vloupani" },
      { label: "Cizí člověk nabízí odvoz", illustration: "images/spot/scenar-cizinec-odvoz.webp", scenarioId: "cizinec-odvoz" },
      { label: "Šikana — ubližují právě teď", illustration: "images/spot/scenar-sikana.webp", scenarioId: "sikana" },
    ],
  },
  {
    number: "112",
    name: "Tísňová linka",
    color: "#18332E",
    tiles: [
      { label: "Rodič není doma a něco se rozbilo", illustration: "images/spot/scenar-rodic-neni-doma.webp", scenarioId: "rodic-nedoma" },
      { label: "Dítě samo doma", illustration: "images/spot/scenar-samo-doma.webp", scenarioId: "dite-samo-doma" },
      { label: "Nevím, co se stalo", illustration: "illustrations/linka-bezpeci.svg", scenarioId: null },
      { label: "Víc věcí najednou", illustration: "images/spot/scenar-nehoda.webp", scenarioId: null },
      { label: "Když si nejsi jistý/á", illustration: "images/spot/scenar-cizinec.webp", scenarioId: null },
    ],
  },
];
