import { assetUrl } from "../lib/assetUrl";
import { useEffect, useRef, useState } from "react";
import { useEscapeLayer } from "../lib/escapeMenu";
import { currentScrollBehavior } from "../lib/motion";
import { buildSystemPrompt, isAiReady, modelForProvider } from "../lib/ai";
import { appendCallLog, finishCallLog, startCallLog } from "../lib/callLog";
import type { ChatMessage } from "../lib/ai";
import { aiRephraseAvailable, askAiSmart, checkSafetyGate, isServerAiReady } from "../lib/serverAi";
import { hasCriticalInstruction, validateAiReply } from "../lib/aiSafety";
import { personaForNumber } from "../lib/personas";
import { optionOrder } from "../lib/optionOrder";
import { redactForAI } from "../lib/privacyGuard";
import { fillAddress } from "../lib/storage";
import { matchSpokenToOption, sttSupported } from "../lib/stt";
import { shouldAutoSpeak } from "../lib/tts";
import { closingBubbleText } from "../lib/closingReply";
import { GRAPH_END, graphNode, isBranched } from "../lib/scenarioGraph";
import { speakWithVoice, stopVoice } from "../lib/voice";
import { AVATARS } from "../types";
import CrisisCardContent from "./CrisisCardContent";
import { PictogramIcon, pictogramForOption } from "./Pictograms";
import { IconPhone, IconSound } from "./MenuIcons";
import { LINE_COLORS } from "../lib/theme";
import RescueCard, { RESCUE_REPLY, RESCUE_SENTENCE } from "./RescueCard";
import FearCard, { FEAR_REPLY, FEAR_SENTENCE } from "./FearCard";
import VoiceToggle from "./VoiceToggle";
import VoiceAnswer from "./VoiceAnswer";
import type { ChildProfile, Scenario, Settings, StepResult } from "../types";

interface Props {
  scenario: Scenario;
  /** Číslo, které dítě vytočilo na číselníku (112 funguje vždy). */
  dialedNumber?: string;
  settings: Settings;
  /** Aktivní dětský profil (1.5.0) — avatar a jméno v hovoru. */
  profile: ChildProfile;
  /** Dokončení hovoru — druhý parametr říká, zda dítě použilo záchrannou brzdu (odznak „Klidná hlava", 1.8.0). */
  onFinish: (results: StepResult[], usedRescue: boolean) => void;
  /** Ukončení testu bez uložení pokroku a bez hodnocení. */
  onQuit: () => void;
  /**
   * Změna nastavení z hovoru (1.18.2) — přepínač hlasu dispečera.
   * Uloží se hned a platí dál, bez odchodu z hovoru.
   */
  onSettingsChange: (settings: Settings) => void;
}

/**
 * Tréninkový hovor scénáře — varianta B „Bublina" (1.18.24, Jiří
 * 13. 12. 2026): světlá klidná obrazovka jako skutečný hovor.
 * Avatar vlevo, jméno dispečera jen jednou, odznak linky v její
 * stálé barvě, doba hovoru, otázka v řečové bublině s tlačítkem
 * Přečíst otázku, odpovědi s piktogramem a předčítáním, brzdy
 * „Nevím, co říct" a „Bojím se", tahák a tečky pokroku dole.
 * Reakce dispečera na předchozí odpověď je v téže bublině nad
 * otázkou — žádná historie chatu, otázka se neopakuje. Odznak
 * Jen trénink a Ukončit trénink jsou nahoře; na mobilu 390×844
 * se hovor vejde bez posouvání. Štítek revize se dítěti
 * nezobrazuje (jen rodičům).
 */
export default function CallScreen({ scenario, dialedNumber, settings, profile, onFinish, onQuit, onSettingsChange }: Props) {
  /* Dispečer se hlásí podle čísla, které dítě vytočilo (1.18.9,
     P1 z auditu): vytočená 112 se hlásí jako 112, ne jako linka
     scénáře. Bez vytočeného čísla platí číslo scénáře. */
  const lineNumber = dialedNumber || scenario.number;
  const lineName =
    lineNumber === "112" ? "tísňová linka" : scenario.numberName;
  const persona = personaForNumber(lineNumber);
  const [stepIndex, setStepIndex] = useState(0);
  /** Aktuální uzel větveného grafu scénáře (1.18.24); vlastní situace graf nemají a jedou lineárně přes steps. */
  const [nodeId, setNodeId] = useState<string | null>(scenario.startNode ?? null);
  const [results, setResults] = useState<StepResult[]>([]);
  const [answering, setAnswering] = useState(false);
  /** Zamčený hovor po S3/S4 (P1-GPT-03): deterministická odpověď se zobrazí, další odpovědi nejdou, jde jen ukončit trénink. */
  const [safetyLocked, setSafetyLocked] = useState(false);
  const [done, setDone] = useState(false);
  /**
   * Poslední věta dispečera v bublině (1.18.2): uvítání, odpověď
   * na volbu dítěte, uklidnění z brzdy, nebo závěr hovoru. Historie
   * chatu se neukazuje — vidět je jen tahle jedna věta a aktuální
   * otázka jako nadpis.
   */
  const [lastDisp, setLastDisp] = useState<string | null>(null);
  /** Aktuální otázka jako velký nadpis (1.18.2, mockup 2). */
  const [currentQuestion, setCurrentQuestion] = useState("");
  /** Záchranná brzda: klidná karta místo odpovědí (hovor se nepřeruší). */
  const [showRescue, setShowRescue] = useState(false);
  /** Brzda „Bojím se" (1.18.2): klidná karta, stejný vzor jako „Nevím, co říct". */
  const [showFear, setShowFear] = useState(false);
  /** Zda dítě v tomto hovoru použilo záchrannou brzdu (odznak „Klidná hlava", 1.8.0). */
  const rescueUsedRef = useRef(false);
  /** Tahák otevřený v hovoru (hovor se nepřeruší, vrátí se na stejný krok). */
  const [showCard, setShowCard] = useState(false);
  /* Escape menu (P3): v hovoru Escape zavře jen otevřený overlay
     (tahák / záchrannou brzdu) a vrátí focus na jeho tlačítko;
     hovor ani trénink nikdy neukončí. Bez overlaye nic nedělá. */
  const rescueBtnRef = useRef<HTMLButtonElement>(null);
  const fearBtnRef = useRef<HTMLButtonElement>(null);
  const cardBtnRef = useRef<HTMLButtonElement>(null);
  useEscapeLayer(showCard, () => setShowCard(false), () => cardBtnRef.current);
  useEscapeLayer(showRescue, () => setShowRescue(false), () => rescueBtnRef.current);
  useEscapeLayer(showFear, () => setShowFear(false), () => fearBtnRef.current);
  /** Hlasové odpovídání zaneprázdněné (poslech/potvrzení) — klikací odpovědi se skryjí. */
  const [voiceBusy, setVoiceBusy] = useState(false);
  /** Doba hovoru v sekundách (varianta B „Bublina", 1.18.24):
      jen informace jako na skutečném hovoru, žádný limit ani
      odpočet — po skončení hovoru se zastaví. */
  const [elapsed, setElapsed] = useState(0);
  const contentRef = useRef<HTMLDivElement>(null);

  const step = graphNode(scenario, nodeId) ?? scenario.steps[stepIndex];
  const askedRef = useRef(-1);
  /** Historie pro AI: jen ZREDIGOVANÉ texty dispečera a odpovědi dítěte
      v tomto hovoru (privacyGuard.redactForAI). Jméno, telefon a e-mail
      se redigují VŽDY. Adresa smí do AI jen když je AI zapnuté
      (rozhodnutí Jiřího 10. 12. 2026, 1.15.4) — pak se použije
      `aiPrivacy` s allowAddress. Zobrazení dál používá plný text. */
  const historyRef = useRef<ChatMessage[]>([]);
  // P1-2: conversationId serverového zámku Safety Core,
  // drží se po dobu hovoru (nový hovor = nová konverzace).
  const conversationIdRef = useRef<string | undefined>(undefined);
  /** Redakce pro AI cestu: adresa smí k AI jen když je AI
      prokazatelně zapnuté (přímá cesta s klíčem, nebo serverová
      cesta s účtem a souhlasem); jinak se rediguje jako dřív. */
  const aiPrivacy = isAiReady(settings.ai) || isServerAiReady(settings.ai)
    ? { ...settings, allowAddress: true }
    : settings;
  /** Pořadové číslo odpovědi — zastaralé asynchronní AI odpovědi se zahodí. */
  const callSeqRef = useRef(0);
  /** Záznam hovoru jen v zařízení pro rodiče (1.18.22). */
  const logIdRef = useRef<string | null>(null);
  const aliveRef = useRef(true);

  /** Hlasový vstup je k dispozici jen když ho rodič zapnul a prohlížeč ho umí. */
  const voiceEnabled = settings.sttEnabled === true && sttSupported();

  /** Proužek kroků (1.18.2, od 1.18.6 sedm otázek): vytočení + otázky dialogu. U vestavěných
      scénářů 8 dílků (1 + 7 otázek), u vlastních podle počtu kroků. */
  const totalSteps = scenario.steps.length + 1;
  /* Větvený scénář: proužek podle fáze uzlu (odbočka necouvá);
     lineární vlastní situace podle indexu kroku jako dřív. */
  const currentStep = done
    ? totalSteps
    : Math.min((isBranched(scenario) ? (step?.stage ?? stepIndex + 1) : stepIndex + 1) + 1, totalSteps);

  /** Přepínač hlasu dispečera (1.18.2): mění nastavení a platí dál.
      Při vypnutí se hned zastaví i právě mluvená věta. */
  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [done]);

  const toggleVoice = () => {
    const next = !settings.tts;
    if (!next) stopVoice();
    onSettingsChange({ ...settings, tts: next });
  };

  useEffect(() => {
    aliveRef.current = true;
    if (!logIdRef.current) {
      const ai = settings.ai;
      const server = isServerAiReady(ai);
      const direct = isAiReady(ai);
      logIdRef.current = startCallLog({
        kind: "scenario",
        scenarioId: scenario.id,
        scenarioTitle: scenario.title,
        line: lineNumber,
        personaName: persona.name,
        profileId: profile.id,
        profileName: profile.name,
        provider: server ? (ai.serverProvider ?? "groq") : direct ? ai.provider : undefined,
        model: direct && !server ? modelForProvider(ai) : undefined,
        route: server ? "server" : direct ? "direct" : "prepared",
      });
    }
    return () => {
      aliveRef.current = false;
      if (logIdRef.current) finishCallLog(logIdRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!step || askedRef.current === stepIndex) return;
    askedRef.current = stepIndex;
    /* Bublina a nadpis ukazují každá právě jednu věc (2. průchod
       auditu 1.18.6, bod 2f): nadpis je aktuální otázka — jediná
       formulace otázky na obrazovce. Bublina je poslední věta
       dispečera, která otázkou není: v kroku 0 jen představení
       („Tady Hasič Tom…"), u dalších kroků odpověď na předchozí
       volbu dítěte — ta v bublině zůstane i po posunu na další
       otázku. Dřív bublina ukazovala otázku taky (u kroků 1+
       doslova tutéž větu co nadpis, v kroku 0 uvítací otázku
       „co se stalo?" vedle otázky v nadpisu).
       Přečte se představení + otázka (krok 0), jinak otázka.
       Odpovědi prvního kroku odpovídají na „co se stalo?",
       takže sedí i na představení. */
    const rawQuestion =
      stepIndex === 0 && /^Dobrý den, tísňová linka/.test(step.question)
        ? `Dobrý den, tísňová linka ${lineNumber}${lineNumber === "112" ? "" : `, ${lineName}`}. Co se stalo?`
        : step.question;
    const question = fillAddress(rawQuestion, settings);
    if (logIdRef.current) {
      appendCallLog(
        logIdRef.current,
        "dispatcher",
        stepIndex === 0 ? `${persona.intro} ${question}` : question,
        "prepared",
      );
    }
    setCurrentQuestion(question);
    const spoken = stepIndex === 0 ? `${persona.intro} ${question}` : question;
    if (stepIndex === 0) setLastDisp(persona.intro);
    historyRef.current.push({ role: "model", text: redactForAI(spoken, aiPrivacy) });
    shouldAutoSpeak(settings.tts, settings.calmMode) && speakWithVoice(spoken, settings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepIndex]);

  /* Posuneme poslední část hovoru do záběru, aby byly odpovědi hned
     vidět — ale ne při startu hovoru (1.18.18, P1 VIEW-036/108):
     hovor začíná nahoře, aby bylo vidět „Ukončit trénink", a scroll
     na začátek při změně obrazovky řeší App. Horní řádek je navíc
     sticky (styles.css). */
  useEffect(() => {
    /* Při startu hovoru (krok 0, před první odpovědí) se nescrolluje
       vůbec — efekty nastavení otázky/reakce by jinak hned po startu
       posunuly odpovědi do záběru a Ukončit trénink zmizí nahoru
       (retest 1.18.18 VIEW-036/108). */
    if (stepIndex === 0 && !answering && !done) return;
    contentRef.current?.lastElementChild?.scrollIntoView({ behavior: currentScrollBehavior(settings.calmMode), block: "nearest" });
  }, [lastDisp, currentQuestion, answering]);

  const postReplyAndAdvance = (
    replyText: string,
    nextResults: StepResult[],
    source: "ai" | "fallback" | "prepared" = "prepared",
    nextNode?: string,
  ) => {
    if (!aliveRef.current) return;
    if (logIdRef.current) appendCallLog(logIdRef.current, "dispatcher", replyText, source);
    setLastDisp(replyText);
    shouldAutoSpeak(settings.tts, settings.calmMode) && speakWithVoice(replyText, settings);
    window.setTimeout(() => {
      if (!aliveRef.current) return;
      setAnswering(false);
      /* Větvení (1.18.24): další uzel určuje odpověď dítěte;
         „konec" uzavírá hovor závěrem. Bez grafu lineárně. */
      const branched = isBranched(scenario);
      if (branched ? !nextNode || nextNode === GRAPH_END : stepIndex + 1 >= scenario.steps.length) {
        const closing = fillAddress(scenario.closing, settings);
        /* Reakce na poslední odpověď se zobrazí před závěrem
           (1.18.18, P2 z auditu 1.18.17): dřív ji závěr přepsal
           dřív, než ji dítě stihlo vidět — bublina ukázala jen
           „píše…" a rovnou závěr. */
        if (logIdRef.current) appendCallLog(logIdRef.current, "dispatcher", closing, "prepared");
        setLastDisp(closingBubbleText(replyText, closing, scenario.safetyAfter));
        shouldAutoSpeak(settings.tts, settings.calmMode) && speakWithVoice(closing, settings);
        setDone(true);
        setResults(nextResults);
      } else {
        if (branched && nextNode) setNodeId(nextNode);
        setStepIndex((i) => i + 1);
      }
    }, 900);
  };

  const answer = (optionIndex: number) => {
    if (!step || answering || safetyLocked) return;
    const option = step.options[optionIndex];
    const optionText = fillAddress(option.text, settings);
    const seq = ++callSeqRef.current;
    setAnswering(true);
    setShowRescue(false);
    setShowFear(false);
    if (logIdRef.current) appendCallLog(logIdRef.current, "child", optionText);
    historyRef.current.push({ role: "user", text: redactForAI(optionText, aiPrivacy) });

    const ai = settings.ai;
    // P1-1: AI smí přeformulovat jen vestavěný český scénář se
    // schválenou odpovědí. Slovenština a vlastní scénáře jedou
    // deterministicky s připraveným textem (vysvětlení níže
    // v hovoru i v nastavení AI), bez generativní odpovědi.
    const aiContext = {
      personaId: persona.id,
      line: lineNumber,
      language: settings.language,
      ...(scenario.custom || !step.id
        ? {}
        : { scenarioId: scenario.id, stepId: step.id, optionIndex }),
      conversationId: conversationIdRef.current,
      onConversationId: (id: string) => {
        conversationIdRef.current = id;
      },
      // Autorovaná odpověď scénáře (P1-GPT-03): S2 učební
      // text serverový stav nezakládá, S3/S4 se hlásí vždy.
      safetyEventSource: "authored_option" as const,
    };
    /* Sdílená brána Safety Core (P1-GPT-03): autorovaná
       odpověď, která by byla S3/S4, dostane okamžitě pevnou
       deterministickou odpověď bez čekání na síť, událost
       se hlásí serveru fire-and-forget (cooldown 24 h) a
       hovor se zamkne (safetyLocked, jde jen ukončit
       trénink) — krok se nepočítá ani neposouvá. S1/S2
       autorovaný text běží dál jako dřív: askAiSmart brána
       vrátí pevný text, validace ho odmítne a použije se
       připravená odpověď scénáře. */
    const safetyVerdict = checkSafetyGate(
      ai, aiContext, [...historyRef.current], aiPrivacy,
    );
    if (safetyVerdict?.locked && safetyVerdict.reply) {
      if (logIdRef.current) {
        appendCallLog(logIdRef.current, "dispatcher", safetyVerdict.reply, "fallback");
      }
      setLastDisp(safetyVerdict.reply);
      setSafetyLocked(true);
      setAnswering(false);
      shouldAutoSpeak(settings.tts, settings.calmMode) &&
        speakWithVoice(safetyVerdict.reply, settings);
      return;
    }
    const nextResults = [...results, { ok: option.ok, tip: option.tip, skill: step.skill }];
    setResults(nextResults);
    // P1-GPT-01: schválená odpověď s kritickou/zápornou
    // instrukcí („Ty dovnitř nechoď“, „nikdy“, „nesmíš“ …)
    // se generativně neparafrázuje — AI se vůbec nevolá
    // (ani serverová, ani přímá cesta) a níže se deterministicky
    // použije přesné předpřipravené znění. Validátor je druhá
    // vrstva pro případ, že by parafráze přesto vznikla.
    if (
      (isAiReady(ai) || isServerAiReady(ai)) &&
      aiRephraseAvailable(aiContext) &&
      !hasCriticalInstruction(option.reply)
    ) {
      /* AI dispečer: odpověď generuje AI (1.16.0: serverová cesta,
         jinak přímá cesta podle poskytovatele — Gemini/Groq/
         OpenRouter). AI smí jen přeformulovat schválenou
         předpřipravenou odpověď (approvedReply v system promptu)
         a její odpověď se před zobrazením zvaliduje. Při jakékoli chybě
         (síť, timeout, limit 429, neplatný klíč) i při neplatné odpovědi
         AI TIŠE spadneme na předpřipravený text — dítě nic nepozná,
         žádná chybová hláška. Celý payload se rediguje (1.15.4, P0):
         system prompt i historie; jméno, telefon a e-mail vždy,
         adresa jen když je AI zapnuté (aiPrivacy). */
      const systemPrompt = buildSystemPrompt(
        scenario.title,
        scenario.description,
        lineName,
        lineNumber,
        persona,
        fillAddress(option.reply, settings),
        aiPrivacy,
      );
      const history = [...historyRef.current];
      // P1-03: server si schválenou odpověď najde v katalogu
      // podle ID a zvaliduje význam.
      askAiSmart(ai, systemPrompt, history, aiPrivacy, aiContext)
        .then((replyText) => {
          if (seq !== callSeqRef.current || !aliveRef.current) return;
          const check = validateAiReply(replyText, option.reply);
          const safeReply = check.ok ? replyText : fillAddress(option.reply, settings);
          historyRef.current.push({ role: "model", text: redactForAI(safeReply, aiPrivacy) });
          postReplyAndAdvance(safeReply, nextResults, check.ok ? "ai" : "fallback", option.next);
        })
        .catch(() => {
          if (seq !== callSeqRef.current || !aliveRef.current) return;
          const fallback = fillAddress(option.reply, settings);
          historyRef.current.push({ role: "model", text: redactForAI(fallback, aiPrivacy) });
          postReplyAndAdvance(fallback, nextResults, "fallback", option.next);
        });
      return;
    }

    /* Předpřipravený dispečer (AI vypnuté, bez klíče, nebo
       kritická instrukce podle P1-GPT-01 — přesné znění). */
    window.setTimeout(() => {
      if (seq !== callSeqRef.current || !aliveRef.current) return;
      const reply = fillAddress(option.reply, settings);
      historyRef.current.push({ role: "model", text: redactForAI(reply, aiPrivacy) });
      postReplyAndAdvance(reply, nextResults, "prepared", option.next);
    }, 600);
  };

  /** Záchranná brzda: dítě odešle větu „Nevím, co se stalo…", dispečer ho
      klidně uklidní. Nepočítá se jako chyba, neubírá hvězdičku, krok se
      neposouvá — dítě pak odpoví samo. */
  const sayRescueSentence = () => {
    if (answering) return;
    rescueUsedRef.current = true;
    setAnswering(true);
    if (logIdRef.current) appendCallLog(logIdRef.current, "child", RESCUE_SENTENCE);
    historyRef.current.push({ role: "user", text: redactForAI(RESCUE_SENTENCE, aiPrivacy) });
    window.setTimeout(() => {
      if (!aliveRef.current) return;
      if (logIdRef.current) appendCallLog(logIdRef.current, "dispatcher", RESCUE_REPLY, "rescue");
      setLastDisp(RESCUE_REPLY);
      shouldAutoSpeak(settings.tts, settings.calmMode) && speakWithVoice(RESCUE_REPLY, settings);
      setAnswering(false);
      setShowRescue(false);
    }, 600);
  };

  /**
   * Brzda „Bojím se" (1.18.2): stejný vzor jako „Nevím, co říct" —
   * dítě odešle větu dispečerovi, dispečer ho klidně uklidní.
   * Nepočítá se jako chyba, neubírá hvězdičku, krok se neposouvá.
   * I tahle brzda je záchranná brzda — počítá se do odznaku
   * „Klidná hlava" stejně jako „Nevím, co říct".
   */
  const sayFearSentence = () => {
    if (answering) return;
    rescueUsedRef.current = true;
    setAnswering(true);
    if (logIdRef.current) appendCallLog(logIdRef.current, "child", FEAR_SENTENCE);
    historyRef.current.push({ role: "user", text: redactForAI(FEAR_SENTENCE, aiPrivacy) });
    window.setTimeout(() => {
      if (!aliveRef.current) return;
      if (logIdRef.current) appendCallLog(logIdRef.current, "dispatcher", FEAR_REPLY, "rescue");
      setLastDisp(FEAR_REPLY);
      shouldAutoSpeak(settings.tts, settings.calmMode) && speakWithVoice(FEAR_REPLY, settings);
      setAnswering(false);
      setShowFear(false);
    }, 600);
  };

  /** Potvrzený přepis z hlasového vstupu (1.5.0): porovná se s texty
      odpovědí daného kroku. Když se neshoduje s žádnou, dispečer klidně
      požádá o zopakování — není to chyba, neubírá hvězdičku. */
  const handleVoiceConfirm = (transcript: string) => {
    if (!step || answering) return;
    const index = matchSpokenToOption(
      transcript,
      step.options.map((o) => fillAddress(o.text, settings)),
    );
    if (index !== null) {
      answer(index);
      return;
    }
    setLastDisp(persona.notUnderstood);
  };

  /**
   * Ruční přečtení (1.18.2): čte se to, na co dítě právě odpovídá —
   * aktuální otázka; po skončení hovoru závěrečná věta dispečera.
   * Funguje i při vypnutém hlasu a v klidném režimu.
   */
  const readText = done ? lastDisp : currentQuestion;

  /* Varianta B „Bublina" (Jiří 13. 12. 2026 18:46, 1.18.24):
     světlá klidná obrazovka jako skutečný hovor — avatar vlevo,
     jméno dispečera jen jednou, odznak linky v její stálé barvě,
     otázka v řečové bublině s tlačítkem Přečíst otázku, odpovědi
     s piktogramem a předčítáním, brzdy a tečky pokroku dole.
     Reakce dispečera na předchozí odpověď je v téže bublině nad
     otázkou, takže bublina je vždy jedna a otázka se neopakuje. */
  const showReply =
    !answering && !done && lastDisp !== null && lastDisp !== persona.intro;
  const elapsedLabel = `${String(Math.floor(elapsed / 60)).padStart(2, "0")}:${String(elapsed % 60).padStart(2, "0")}`;

  return (
    <div className="card call-card">
      <div className="call-top">
        <span className="train-badge">Jen trénink</span>
        <button className="quit" onClick={onQuit}>
          ✕ Ukončit trénink
        </button>
      </div>
      {(isAiReady(settings.ai) || isServerAiReady(settings.ai)) &&
        (settings.language === "sk" || scenario.custom) && (
          <p className="hint-text" role="status">
            {settings.language === "sk"
              ? "AI preformulovanie je pre slovenčinu a vlastné scenáre dočasne vypnuté — dispečer používa pripravený text."
              : "AI přeformulování je pro slovenštinu a vlastní scénáře dočasně vypnuté — dispečer používá připravený text."}
          </p>
        )}
      <div className="call-persona">
        <img className="avatar-img" src={assetUrl(AVATARS[persona.avatar].file)} alt={`${persona.name}, ${persona.title}`} width="76" height="76" />
        <div className="call-persona-main">
          <div className="name">{persona.name}</div>
          <div className="call-persona-meta">
            <span
              className="call-line-badge"
              style={{ background: LINE_COLORS[lineNumber as keyof typeof LINE_COLORS] ?? LINE_COLORS["112"] }}
            >
              <IconPhone size={18} /> {lineNumber}
            </span>
            <span className="call-timer" aria-hidden="true">
              <span className="call-timer-label">Hovor běží</span> · {elapsedLabel}
            </span>
          </div>
        </div>
        <VoiceToggle enabled={settings.tts} onToggle={toggleVoice} compact />
      </div>

      {showCard ? (
        <div>
          <h2>Můj tahák — co říct dispečerovi</h2>
          <CrisisCardContent settings={settings} />
          <button className="btn" onClick={() => setShowCard(false)}>
            Zpátky k hovoru
          </button>
        </div>
      ) : (
        <div ref={contentRef}>
          <div className={`bubble disp call-bubble${showReply ? " has-reply" : ""}`} aria-label="Dispečer říká">
            <div aria-live="polite">
              {answering ? (
                <span className="typing">Dispečer píše…</span>
              ) : done || safetyLocked ? (
                <span className="call-reply" style={{ whiteSpace: "pre-line" }}>{lastDisp}</span>
              ) : (
                <>
                  {showReply && <p className="call-reply">{lastDisp}</p>}
                  <p className={`q-title${currentQuestion.length > 90 ? " q-long" : ""}`}>{currentQuestion}</p>
                </>
              )}
            </div>
            {!done && !safetyLocked && !answering && readText && (
              <button type="button" className="call-read-btn" onClick={() => speakWithVoice(readText, settings)}>
                <IconSound size={22} /> Přečíst otázku
              </button>
            )}
          </div>
          {!done && !safetyLocked && step && !answering && !showRescue && !showFear && (
            <>
              {!voiceBusy && (
                <div className="answers">
                  {optionOrder(scenario.id, stepIndex, step.options.length).map((origIndex, i) => {
                    const o = step.options[origIndex];
                    const text = fillAddress(o.text, settings);
                    const pictogram = settings.pictograms !== false ? pictogramForOption(o, text) : null;
                    return (
                      <span key={i} className="opt-row">
                        <button className="opt" onClick={() => answer(origIndex)}>
                          {pictogram && (
                            <span className={`opt-pic opt-pic-${i % 3}`} aria-hidden="true">
                              <PictogramIcon kind={pictogram} />
                            </span>
                          )}
                          <span className="opt-text">{text}</span>
                        </button>
                        <button
                          type="button"
                          className="opt-speaker"
                          aria-label={`Přečíst odpověď: ${text}`}
                          onClick={() => speakWithVoice(text, settings)}
                        >
                          <IconSound size={26} />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
              {voiceEnabled && (
                <VoiceAnswer onConfirm={handleVoiceConfirm} onBusyChange={setVoiceBusy} audience={profile.audience} language={settings.language} />
              )}
              {!voiceBusy && (
                <div className="brake-row">
                  {settings.rescueButton !== false && (
                    <>
                      <button ref={rescueBtnRef} className="brake-btn" onClick={() => setShowRescue(true)}>
                        Nevím, co říct
                      </button>
                      <button ref={fearBtnRef} className="brake-btn" onClick={() => setShowFear(true)}>
                        Bojím se
                      </button>
                    </>
                  )}
                  <button ref={cardBtnRef} className="brake-btn tahak-btn" onClick={() => setShowCard(true)}>
                    Můj tahák
                  </button>
                </div>
              )}
            </>
          )}
          {!done && !safetyLocked && showRescue && !answering && (
            <RescueCard onSaySentence={sayRescueSentence} onBack={() => setShowRescue(false)} />
          )}
          {!done && !safetyLocked && showFear && !answering && (
            <FearCard onSaySentence={sayFearSentence} onBack={() => setShowFear(false)} />
          )}
          {!done && !safetyLocked && <p className="call-note">Odpověz v klidu. Nezavěšuj první.</p>}
          {done && readText && (
            <button className="read-btn" onClick={() => speakWithVoice(readText, settings)}>
              <IconSound size={18} /> Přečíst
            </button>
          )}
          {done && (
            <button className="btn" onClick={() => onFinish(results, rescueUsedRef.current)}>
              Ukončit hovor a zobrazit hodnocení
            </button>
          )}
          <div className="call-dots-row">
            <span className="call-step-label">Krok {currentStep} z {totalSteps}</span>
            <div className="call-progress" aria-label={`Krok ${currentStep} z ${totalSteps}`}>
              {Array.from({ length: totalSteps }, (_, i) => (
                <i key={i} className={i < currentStep ? "on" : ""} />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
