import { assetUrl } from "../lib/assetUrl";
import { useEffect, useRef, useState } from "react";
import { isAiReady, modelForProvider } from "../lib/ai";
import { appendCallLog, finishCallLog, startCallLog } from "../lib/callLog";
import type { ChatMessage } from "../lib/ai";
import { askAiSmart, checkSafetyGate, isServerAiReady } from "../lib/serverAi";
import { validateFreeCallReply } from "../lib/aiSafety";
import {
  buildFreeCallSystemPrompt,
  FREE_CALL_FALLBACK_REPLY,
  FREE_CALL_TRAINING_NOTE,
  instantAck,
  summarizeFreeCall,
} from "../lib/freeCall";
import { PERSONAS } from "../lib/personas";
import { redactForAI } from "../lib/privacyGuard";
import { listenOnce, sttSupported } from "../lib/stt";
import { speechLang } from "../lib/i18n";
import { shouldAutoSpeak } from "../lib/tts";
import { speakWithVoice, stopVoice } from "../lib/voice";
import { AVATARS } from "../types";
import VoiceToggle from "./VoiceToggle";
import { IconMic, IconPhone, IconSound } from "./MenuIcons";
import type { ChildProfile, Settings } from "../types";

interface Props {
  settings: Settings;
  /** Aktivní dětský profil — avatar a jméno v hovoru. */
  profile: ChildProfile;
  /** Návrat na domov (po souhrnu). */
  onEnd: () => void;
  /**
   * Změna nastavení z hovoru (1.18.2) — přepínač hlasu dispečera.
   * Uloží se hned a platí dál, bez odchodu z hovoru.
   */
  onSettingsChange: (settings: Settings) => void;
}

/** Stav hovoru jako u klasického telefonního hovoru (1.18.8). */
type CallState = "idle" | "listening" | "answering" | "speaking" | "ended";

/**
 * Volný hovor s AI dispečerem jako klasický telefonní hovor
 * (1.18.8, požadavek Jiřího): dítě mluví mikrofonem, AI dispečer
 * odpovídá hlasem. Žádné chatové bubliny — jen avatar dispečera,
 * stav hovoru a titulky poslední věty obou stran. Psaní je jen
 * záloha pod tlačítkem „Psát místo mluvení" (když prohlížeč
 * hlasový vstup neumí, mikrofon není povolený, nebo dítě nemluví).
 *
 * Pojistky beze změny: vlastní systémový prompt (lib/freeCall),
 * redakce celého payloadu (jméno, telefon a e-mail vždy; adresa
 * jen při zapnutém AI), validace každé AI odpovědi
 * (aiSafety.validateFreeCallReply) a při jakékoli chybě tichý
 * fallback na bezpečnou neutrální větu. Na začátku i na konci je
 * jasně: jen trénink — nikomu se doopravdy nevolá.
 */
export default function FreeCallScreen({ settings, profile, onEnd, onSettingsChange }: Props) {
  /** Volný hovor vede univerzální Operátor Sam (112). */
  const persona = PERSONAS.operator112;
  const [state, setState] = useState<CallState>("idle");
  const [dispatcherLine, setDispatcherLine] = useState("");
  const [childLine, setChildLine] = useState("");
  const [input, setInput] = useState("");
  const [showTyping, setShowTyping] = useState(false);
  const [micError, setMicError] = useState("");
  const [summary, setSummary] = useState<string[]>([]);
  /** Safety Core S3/S4: hovor zamčený, AI už nikdy, jen ukončit. */
  const [safetyLocked, setSafetyLocked] = useState(false);

  /** Přepínač hlasu dispečera (1.18.2): mění nastavení a platí dál. */
  const toggleVoice = () => {
    const next = !settings.tts;
    if (!next) stopVoice();
    onSettingsChange({ ...settings, tts: next });
  };

  /** Historie pro AI: jen ZREDIGOVANÉ texty (privacyGuard.redactForAI).
      Jméno, telefon a e-mail se redigují VŽDY; adresa smí k AI jen
      když je AI zapnuté (rozhodnutí Jiřího 10. 12. 2026). */
  const historyRef = useRef<ChatMessage[]>([]);
  // P1-2: conversationId serverového zámku Safety Core,
  // drží se po dobu hovoru (nový hovor = nová konverzace).
  const conversationIdRef = useRef<string | undefined>(undefined);
  const userTextsRef = useRef<string[]>([]);
  const aiPrivacy = isAiReady(settings.ai) || isServerAiReady(settings.ai)
    ? { ...settings, allowAddress: true }
    : settings;
  const callSeqRef = useRef(0);
  /** Záznam hovoru jen v zařízení pro rodiče (1.18.22). */
  const logIdRef = useRef<string | null>(null);
  const aliveRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const stateRef = useRef<CallState>("idle");
  stateRef.current = state;

  /** Hlasový vstup: rodič ho zapnul a prohlížeč ho umí. */
  const sttAvailable = sttSupported();
  const voiceEnabled = settings.sttEnabled === true && sttAvailable;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      abortRef.current?.abort();
      stopVoice();
      if (logIdRef.current) finishCallLog(logIdRef.current);
    };
  }, []);

  /** Dispečer řekne větu nahlas (když je hlas zapnutý) a ukáže ji jako titulek. */
  const speakLine = (text: string) => {
    setDispatcherLine(text);
    if (shouldAutoSpeak(settings.tts, settings.calmMode)) {
      setState("speaking");
      speakWithVoice(text, settings, {
        cache: false,
        onEnd: () => {
          if (aliveRef.current && stateRef.current === "speaking") setState("idle");
        },
      });
    } else {
      setState("idle");
    }
  };

  /* Uvítání: dispečer se představí a pozve dítě k povídání. */
  useEffect(() => {
    const greeting = persona.greeting;
    if (!logIdRef.current) {
      const ai = settings.ai;
      const server = isServerAiReady(ai);
      logIdRef.current = startCallLog({
        kind: "free",
        line: persona.number,
        personaName: persona.name,
        profileId: profile.id,
        profileName: profile.name,
        provider: server ? (ai.serverProvider ?? "groq") : ai.provider,
        model: server ? undefined : modelForProvider(ai),
        route: server ? "server" : "direct",
      });
      appendCallLog(logIdRef.current, "dispatcher", greeting, "prepared");
    }
    historyRef.current.push({ role: "model", text: redactForAI(greeting, aiPrivacy) });
    speakLine(greeting);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Zavěšení: souhrn toho, co se dítěti povedlo říct — bez hvězdiček. */
  const endCall = () => {
    if (stateRef.current === "ended") return;
    abortRef.current?.abort();
    stopVoice();
    callSeqRef.current += 1;
    setState("ended");
    if (logIdRef.current) finishCallLog(logIdRef.current);
    setSummary(summarizeFreeCall(userTextsRef.current));
  };

  const send = (rawText: string) => {
    const text = rawText.trim();
    if (!text || stateRef.current === "answering" || stateRef.current === "ended") return;
    const seq = ++callSeqRef.current;
    setState("answering");
    setInput("");
    setChildLine(text);
    if (logIdRef.current) appendCallLog(logIdRef.current, "child", text);
    userTextsRef.current.push(text);
    /* Safety Core sdílená brána PŘED AI (P1-GPT-03). S1–S4
       odpovídá pevný text okamžitě bez čekání na síť a AI se
       vůbec nevolá (ani přímou, ani serverovou cestou);
       S3/S4 hovor zamkne. Citlivá věta (S2+) se do AI
       historie vůbec nedostane. Událost se zároveň hlásí
       serveru fire-and-forget s retry, aby S3/S4 založilo
       serverový cooldown 24 h; odpověď dítěti na hlášení
       nečeká. Fail closed: chyba vyhodnocení = pevná
       bezpečná věta, nikdy AI. */
    const verdict = checkSafetyGate(
      settings.ai,
      {
        language: settings.language,
        conversationId: conversationIdRef.current,
        onConversationId: (id: string) => {
          conversationIdRef.current = id;
        },
        safetyEventSource: "free_call",
      },
      userTextsRef.current.map((text) => ({ role: "user" as const, text })),
      aiPrivacy,
    );
    if (verdict) {
      const reply = verdict.reply ?? "";
      if (verdict.locked) setSafetyLocked(true);
      if (logIdRef.current) appendCallLog(logIdRef.current, "dispatcher", reply, "fallback");
      speakLine(reply);
      return;
    }
    /* Okamžitá reakce jako u skutečného dispečera (1.19.1):
       potvrzení se ukáže hned, ještě než AI odpoví. */
    setDispatcherLine(instantAck(settings.language));
    historyRef.current.push({ role: "user", text: redactForAI(text, aiPrivacy) });

    const deliver = (replyText: string, source: "ai" | "fallback" = "ai") => {
      if (seq !== callSeqRef.current || !aliveRef.current) return;
      if (logIdRef.current) appendCallLog(logIdRef.current, "dispatcher", replyText, source);
      historyRef.current.push({ role: "model", text: redactForAI(replyText, aiPrivacy) });
      speakLine(replyText);
    };

    const ai = settings.ai;
    if (isAiReady(ai) || isServerAiReady(ai)) {
      /* AI dispečer: odpověď podle volného promptu a celé historie;
         před zobrazením validace, při chybě tichý fallback. */
      const systemPrompt = buildFreeCallSystemPrompt(persona, aiPrivacy);
      const history = [...historyRef.current];
      const ask = (prompt: string) =>
        askAiSmart(ai, prompt, history, aiPrivacy, {
          personaId: persona.id,
          line: persona.number,
          language: settings.language,
          conversationId: conversationIdRef.current,
          onConversationId: (id: string) => {
            conversationIdRef.current = id;
          },
        });
      ask(systemPrompt)
        .then(async (replyText) => {
          if (validateFreeCallReply(replyText).ok) {
            deliver(replyText);
            return;
          }
          /* Neplatná odpověď (např. vymyšlená babička nebo
             zlehčení): jeden opravný pokus s výslovnou korekcí,
             teprve pak tichý fallback (13. 12. 2026). */
          const retry = await ask(
            systemPrompt +
              " OPRAVA: předchozí odpověď porušila pravidla. Odpověz znovu a reaguj přesně na poslední větu dítěte a na téma hovoru. Nevymýšlej žádné osoby ani vztahy, mluv obecně. Nic nezlehčuj větou „to je v pořádku“.",
          ).catch(() => "");
          if (retry && validateFreeCallReply(retry).ok) deliver(retry);
          else deliver(FREE_CALL_FALLBACK_REPLY, "fallback");
        })
        .catch(() => {
          deliver(FREE_CALL_FALLBACK_REPLY, "fallback");
        });
      return;
    }

    /* Bez AI by se sem nemělo dát dostat (vstup je jen s AI a klíčem). */
    window.setTimeout(() => deliver(FREE_CALL_FALLBACK_REPLY, "fallback"), 600);
  };

  /** Mikrofon: dítě mluví, přepis se rovnou odešle jako v hovoru. */
  const startListening = async () => {
    if (stateRef.current !== "idle") return;
    stopVoice();
    setMicError("");
    const controller = new AbortController();
    abortRef.current = controller;
    setState("listening");
    try {
      const text = await listenOnce(controller.signal, speechLang(settings.language));
      if (!aliveRef.current) return;
      setState("idle");
      send(text);
    } catch (e) {
      if (!aliveRef.current) return;
      const message = e instanceof Error ? e.message : "Nerozuměl jsem.";
      setState("idle");
      if (message !== "Zrušeno.") {
        setMicError(
          message === "Mikrofon není povolený."
            ? "Mikrofon není povolený. Můžeš psát místo mluvení."
            : "Neslyšel jsem tě. Zkus to znovu, nebo piš místo mluvení.",
        );
        setShowTyping(true);
      }
    }
  };

  const cancelListening = () => {
    abortRef.current?.abort();
    setState("idle");
  };

  const stateText =
    state === "listening"
      ? "Poslouchám… mluv nahlas."
      : state === "answering"
        ? "Poslouchám tě…"
        : state === "speaking"
          ? "Mluvím…"
          : "Stiskni mikrofon a mluv.";

  if (state === "ended") {
    return (
      <div className="card">
        <h2>Konec hovoru</h2>
        <p className="notice">Tréninkový hovor — nikomu se doopravdy nevolalo. {FREE_CALL_TRAINING_NOTE}</p>
        <p>Co se ti povedlo říct:</p>
        <ul>
          {summary.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
        <p className="hint-text">
          Volný hovor se nehodnotí hvězdičkami — jde o to, že sis to zkusil/a a povídal/a sis s dispečerem.
        </p>
        <button className="btn" onClick={onEnd}>
          Zpátky na trénink
        </button>
      </div>
    );
  }

  return (
    <div className="card phone-call">
      {/* UX 1.18.23: mikrofon byl na 0,94 a Zavěsit na 1,07
          obrazovky. Hlavička je vodorovná, označení tréninku
          v řádku s ukončením a přepínač hlasu až pod ovládáním —
          hlavní akce (mluvit / zavěsit) jsou vidět bez scrollu. */}
      <div className="quit-row" style={{ justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <span className="train-badge" style={{ fontSize: 17, padding: "8px 14px" }}>
          Jen trénink
        </span>
        <button className="quit" onClick={endCall} style={{ minHeight: 56, whiteSpace: "nowrap" }}>
          ✕ Ukončit trénink
        </button>
      </div>

      <div className="phone-head" style={{ display: "flex", alignItems: "center", gap: 12, textAlign: "left", marginBottom: 10 }}>
        <img
          className="phone-avatar"
          src={assetUrl(AVATARS[persona.avatar].file)}
          alt={`${persona.name}, ${persona.title}`}
          width="72"
          height="72"
          style={{ width: 72, height: 72, flexShrink: 0 }}
        />
        <div>
          <div className="phone-name" style={{ marginTop: 0 }}>
            Sam · {persona.number}
          </div>
          <div className="phone-state" aria-live="polite">
            {stateText}
          </div>
        </div>
      </div>

      {/* Titulky hovoru: poslední věta dispečera a dítěte. */}
      <div className="phone-captions" aria-live="polite" aria-label="Titulky hovoru">
        {dispatcherLine && (
          <p className="caption disp">
            {dispatcherLine}{" "}
            <button
              type="button"
              className="read-btn"
              aria-label={`Přečíst znovu: ${dispatcherLine}`}
              onClick={() => speakLine(dispatcherLine)}
            >
              <IconSound size={18} /> Přečíst
            </button>
          </p>
        )}
        {childLine && (
          <p className="caption me">
            <b>Ty:</b> {childLine}
          </p>
        )}
      </div>

      {micError && <p className="hint">{micError}</p>}

      <div className="phone-controls">
        {voiceEnabled ? (
          state === "listening" ? (
            <button type="button" className="mic-btn listening" onClick={cancelListening} aria-label="Zrušit poslech" style={{ flex: "1 1 0", minWidth: 0 }}>
              <IconMic size={40} />
              <span>Poslouchám… ťukni pro zrušení</span>
            </button>
          ) : (
            <button
              type="button"
              className="mic-btn"
              onClick={startListening}
              disabled={state === "answering" || safetyLocked}
              aria-label="Mluvit s dispečerem"
              style={{ flex: "1 1 0", minWidth: 0 }}
            >
              <IconMic size={40} />
              <span>{state === "speaking" ? "Mluvit" : "Stiskni a mluv"}</span>
            </button>
          )
        ) : sttAvailable ? (
          <button
            type="button"
            className="mic-btn"
            onClick={() => {
              onSettingsChange({ ...settings, sttEnabled: true });
              void startListening();
            }}
            disabled={state === "answering" || safetyLocked}
            aria-label="Zapnout mikrofon a mluvit s dispečerem" style={{ flex: "1 1 0", minWidth: 0 }}
          >
            <IconMic size={40} />
            <span>Zapnout mikrofon a mluvit</span>
          </button>
        ) : (
          <p className="hint-text">
            Tenhle prohlížeč hlasový vstup neumí, takže mikrofon tu není. Můžeš psát místo mluvení.
          </p>
        )}

        <button type="button" className="hangup-btn" onClick={endCall} aria-label="Zavěsit a ukončit hovor" style={{ flex: "1 1 0", minWidth: 0 }}>
          <IconPhone size={40} />
          <span>Zavěsit</span>
        </button>
      </div>

      {!showTyping && voiceEnabled ? (
        <button type="button" className="btn ghost" onClick={() => setShowTyping(true)}>
          Psát místo mluvení
        </button>
      ) : (
        <div className="row">
          <input
            type="text"
            id="free-call-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") send(input);
            }}
            placeholder="Napiš dispečerovi, co se stalo…"
            aria-label="Zpráva dispečerovi"
            autoComplete="off"
            disabled={state === "answering" || state === "listening" || safetyLocked}
            style={{ flex: 1, minHeight: 56, fontSize: 17 }}
          />
          <button
            type="button"
            className="btn blue"
            style={{ width: "auto", minHeight: 56, marginTop: 0, padding: "8px 16px" }}
            onClick={() => send(input)}
            disabled={state === "answering" || safetyLocked || input.trim().length === 0}
          >
            Odeslat
          </button>
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <VoiceToggle enabled={settings.tts} onToggle={toggleVoice} compact />
      </div>
      <p className="hint-text" style={{ marginTop: 4, fontSize: 17 }}>
        Tréninkový hovor — nikomu se doopravdy nevolá. Když se něco stane doopravdy, volej 112.
      </p>
    </div>
  );
}
