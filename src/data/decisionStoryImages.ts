/**
 * Obrázky rozhodovacích příběhů (R01–R30) — vlastní generovaná scéna
 * se Samem pro každý příběh, offline WebP 960×640 v
 * public/images/decision-stories/. Obrázek ukazuje situaci příběhu,
 * ale neprozrazuje správnou volbu; osoby jsou obecné, scény klidné,
 * bez textu v obrázku. Alt česky; slovenský překlad altu je přesná
 * fráze v PHRASES_SK (src/lib/i18n.ts), překládá DOM vrstva vč. alt.
 */

export interface DecisionStoryImage {
  /** Cesta relativní k public/ (pro assetUrl). */
  src: string;
  /** Český alt; slovensky přes PHRASES_SK. */
  alt: string;
  /** Slovenský alt (shodný s PHRASES_SK) — zdroj pro kontrolu parity. */
  altSk: string;
}

export const DECISION_STORY_IMAGES: Record<string, DecisionStoryImage> = {
  R01: { src: "images/decision-stories/r01.webp", alt: "Sam sleduje člověka u stolu, který se drží za krk a nemůže mluvit.", altSk: "Sam sleduje človeka pri stole, ktorý sa drží za krk a nemôže hovoriť." },
  R02: { src: "images/decision-stories/r02.webp", alt: "Sam na břehu rybníka, člověk ve vodě mává rukou a volá o pomoc.", altSk: "Sam na brehu rybníka, človek vo vode máva rukou a volá o pomoc." },
  R03: { src: "images/decision-stories/r03.webp", alt: "Sam v zahradě, člověk na lavičce se drží za ruku po bodnutí včelou.", altSk: "Sam v záhrade, človek na lavičke sa drží za ruku po bodnutí včelou." },
  R04: { src: "images/decision-stories/r04.webp", alt: "Sam u cesty v parku, dítě s helmou sedí u spadlého kola a drží se za ruku.", altSk: "Sam pri ceste v parku, dieťa s prilbou sedí pri spadnutom bicykli a drží sa za ruku." },
  R05: { src: "images/decision-stories/r05.webp", alt: "Sam v obýváku, dítě na pohovce se drží za břicho, na stole je otevřená krabička s léky.", altSk: "Sam v obývačke, dieťa na pohovke sa drží za brucho, na stole je otvorená škatuľka s liekmi." },
  R06: { src: "images/decision-stories/r06.webp", alt: "Sam v obýváku, člověk leží na boku na koberci a dítě u něj klečí.", altSk: "Sam v obývačke, človek leží na boku na koberci a dieťa pri ňom kľačí." },
  R07: { src: "images/decision-stories/r07.webp", alt: "Sam v kuchyni, člověk sedí a drží si na ruce složený čistý hadřík.", altSk: "Sam v kuchyni, človek sedí a drží si na ruke zloženú čistú handričku." },
  R08: { src: "images/decision-stories/r08.webp", alt: "Sam v kuchyni, z konvice stoupá pára a člověk si drží zápěstí.", altSk: "Sam v kuchyni, z kanvice stúpa para a človek si drží zápästie." },
  R09: { src: "images/decision-stories/r09.webp", alt: "Sam v obýváku, člověk leží bez pohybu na koberci a dítě se ho dotýká na rameni.", altSk: "Sam v obývačke, človek leží bez pohybu na koberci a dieťa sa ho dotýka na ramene." },
  R10: { src: "images/decision-stories/r10.webp", alt: "Sam v kuchyni, člověk si drží prst zabalený v hadříku, na lince je prkénko se zeleninou.", altSk: "Sam v kuchyni, človek si drží prst zabalený v handričke, na linke je doska so zeleninou." },
  R11: { src: "images/decision-stories/r11.webp", alt: "Sam v parku, dítě si drží ruku a opodál stojí pes na vodítku.", altSk: "Sam v parku, dieťa si drží ruku a neďaleko stojí pes na vôdzke." },
  R12: { src: "images/decision-stories/r12.webp", alt: "Sam ve stínu stromu, člověk na lavičce na slunci si otírá čelo.", altSk: "Sam v tieni stromu, človek na lavičke na slnku si utiera čelo." },
  R13: { src: "images/decision-stories/r13.webp", alt: "Sam v předsíni, za matným sklem dveří je stín neznámého člověka a dítě stojí opodál.", altSk: "Sam v predsieni, za matným sklom dverí je tieň neznámeho človeka a dieťa stojí neďaleko." },
  R14: { src: "images/decision-stories/r14.webp", alt: "Sam na chodníku, u obrubníku stojí auto a řidič gestem zve dítě dovnitř.", altSk: "Sam na chodníku, pri obrubníku stojí auto a vodič gestom pozýva dieťa dovnútra." },
  R15: { src: "images/decision-stories/r15.webp", alt: "Sam v parku, cizí člověk nabízí dítěti sáček se sladkostmi.", altSk: "Sam v parku, cudzí človek ponúka dieťaťu vrecko so sladkosťami." },
  R16: { src: "images/decision-stories/r16.webp", alt: "Sam na školní chodbě, dítě stojí samo se školní taškou a vypadá smutně.", altSk: "Sam na školskej chodbe, dieťa stojí samo so školskou taškou a vyzerá smutne." },
  R17: { src: "images/decision-stories/r17.webp", alt: "Sam venku na cestě, prší a v dálce se blýská, dítě se dívá na oblohu.", altSk: "Sam vonku na ceste, prší a v diaľke sa blýska, dieťa sa pozerá na oblohu." },
  R18: { src: "images/decision-stories/r18.webp", alt: "Sam na suchém místě, voda zaplavuje ulici a blíží se k domu.", altSk: "Sam na suchom mieste, voda zaplavuje ulicu a blíži sa k domu." },
  R19: { src: "images/decision-stories/r19.webp", alt: "Sam v potemnělém obýváku, svítí jen měsíční světlo z okna a dítě sedí na pohovce.", altSk: "Sam v potemnej obývačke, svieti len mesačné svetlo z okna a dieťa sedí na pohovke." },
  R20: { src: "images/decision-stories/r20.webp", alt: "Sam na rohu neznámé městské ulice, dítě se rozhlíží a neví, kam jít.", altSk: "Sam na rohu neznámej mestskej ulice, dieťa sa rozhliada a nevie, kam ísť." },
  R21: { src: "images/decision-stories/r21.webp", alt: "Sam na chodníku, u obrubníku leží kolo, člověk s helmou sedí na obrubníku a opodál stojí zastavené auto.", altSk: "Sam na chodníku, pri obrubníku leží bicykel, človek s prilbou sedí na obrubníku a neďaleko stojí zastavené auto." },
  R22: { src: "images/decision-stories/r22.webp", alt: "Sam ve dveřích kuchyně, na sporáku hoří pánev a stoupá kouř.", altSk: "Sam vo dverách kuchyne, na sporáku horí panvica a stúpa dym." },
  R23: { src: "images/decision-stories/r23.webp", alt: "Sam ve dveřích kuchyně čichá divný zápach od sporáku.", altSk: "Sam vo dverách kuchyne cíti divný zápach od sporáka." },
  R24: { src: "images/decision-stories/r24.webp", alt: "Sam u stolu, dítě se dívá na tablet s prázdnými zprávami od neznámého člověka.", altSk: "Sam pri stole, dieťa sa pozerá na tablet s prázdnymi správami od neznámeho človeka." },
  R25: { src: "images/decision-stories/r25.webp", alt: "Sam na hřišti, dítě sedí pod prolézačkou a drží se za nohu.", altSk: "Sam na ihrisku, dieťa sedí pod preliezačkou a drží sa za nohu." },
  R26: { src: "images/decision-stories/r26.webp", alt: "Sam v parku, velký pes bez vodítka běží k dítěti na cestě.", altSk: "Sam v parku, veľký pes bez vôdzky beží k dieťaťu na ceste." },
  R27: { src: "images/decision-stories/r27.webp", alt: "Sam na chodníku, na zemi leží otevřená peněženka a dítě se na ni dívá.", altSk: "Sam na chodníku, na zemi leží otvorená peňaženka a dieťa sa na ňu pozerá." },
  R28: { src: "images/decision-stories/r28.webp", alt: "Sam v pokoji, starší dítě drží zavřenou krabičku a prstem u úst naznačuje ticho.", altSk: "Sam v izbe, staršie dieťa drží zatvorenú škatuľku a prstom pri ústach naznačuje ticho." },
  R29: { src: "images/decision-stories/r29.webp", alt: "Sam na chodníku, dítě klečí u telefonu s prasklým displejem.", altSk: "Sam na chodníku, dieťa kľačí pri telefóne s prasknutým displejom." },
  R30: { src: "images/decision-stories/r30.webp", alt: "Sam v předsíni, za matným sklem dveří je stín návštěvníka u zvonku a dítě stojí opodál.", altSk: "Sam v predsieni, za matným sklom dverí je tieň návštevníka pri zvončeku a dieťa stojí neďaleko." },
};

/** Obrázek příběhu podle id (R01–R30); undefined jen pro neznámé id. */
export function decisionStoryImage(id: string): DecisionStoryImage | undefined {
  return DECISION_STORY_IMAGES[id];
}
