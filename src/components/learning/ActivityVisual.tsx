/**
 * Přesný informační prvek aktivity kreslený kódem (Jiří
 * 14. 12. 2026): počet teček/jablek, tvar, vzor, číselná řada,
 * hodiny i bezpečnostní scény odpovídají otázce a správné
 * odpovědi přesně podle dat aktivity — generovaná ilustrace
 * se u těchto aktivit nezobrazuje, takže nemůže mást.
 * Funguje i při volbě ARASAAC / bez obrázků: není to obrázek,
 * ale součást otázky. Popisek pro čtečku odpověď neprozrazuje
 * (neříká počet ani název tvaru), jen co prvek ukazuje.
 */
import type { AppLanguage } from "../../types";
import type { LearningVisual } from "../../lib/learning";

const LABELS = {
  cs: {
    dots: "Obrázek k aktivitě: tečky k počítání",
    compare: "Obrázek k aktivitě: dvě misky s jablky k porovnání",
    shape: "Obrázek k aktivitě: jeden tvar",
    pattern: "Obrázek k aktivitě: opakující se vzor tvarů a otazník",
    sequence: "Obrázek k aktivitě: číselná řada a otazník",
    clock: "Obrázek k aktivitě: hodiny s ručičkami",
    bottle: "Obrázek k aktivitě: láhev s výstražným označením",
    candle: "Obrázek k aktivitě: zapálená svíčka těsně vedle záclony",
    gas: "Obrázek k aktivitě: sporák, zápach plynu a šipka ven ze dveří",
  },
  sk: {
    dots: "Obrázok k aktivite: bodky na počítanie",
    compare: "Obrázok k aktivite: dve misky s jablkami na porovnanie",
    shape: "Obrázok k aktivite: jeden tvar",
    pattern: "Obrázok k aktivite: opakujúci sa vzor tvarov a otáznik",
    sequence: "Obrázok k aktivite: číselná rada a otáznik",
    clock: "Obrázok k aktivite: hodiny s ručičkami",
    bottle: "Obrázok k aktivite: fľaša s výstražným označením",
    candle: "Obrázok k aktivite: zapálená sviečka tesne vedľa záclony",
    gas: "Obrázok k aktivite: sporák, zápach plynu a šípka von z dverí",
  },
} as const;

function Shape({ shape, size = 56 }: { shape: "circle" | "square"; size?: number }) {
  return shape === "circle" ? (
    <span
      className="visual-shape visual-circle"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  ) : (
    <span
      className="visual-shape visual-square"
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

function Apples({ count }: { count: number }) {
  return (
    <span className="visual-bowl" aria-hidden="true">
      <span className="visual-apples">
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className="visual-apple" />
        ))}
      </span>
      <span className="visual-bowl-base" />
    </span>
  );
}

export default function ActivityVisual({
  visual,
  language,
}: {
  visual: LearningVisual;
  language: AppLanguage;
}) {
  const t = LABELS[language];
  let label: string = t.dots;
  let body: React.ReactNode = null;
  const data: Record<string, string | number> = { "data-visual-kind": visual.kind };

  switch (visual.kind) {
    case "dots":
      label = t.dots;
      data["data-count"] = visual.count;
      body = (
        <span className="visual-dots" aria-hidden="true">
          {Array.from({ length: visual.count }, (_, i) => (
            <span key={i} className="visual-dot" />
          ))}
        </span>
      );
      break;
    case "compare":
      label = t.compare;
      data["data-left"] = visual.left;
      data["data-right"] = visual.right;
      body = (
        <span className="visual-compare">
          <Apples count={visual.left} />
          <Apples count={visual.right} />
        </span>
      );
      break;
    case "shape":
      label = t.shape;
      data["data-shape"] = visual.shape;
      body = <Shape shape={visual.shape} size={120} />;
      break;
    case "pattern":
      label = t.pattern;
      data["data-sequence"] = visual.sequence.join(",");
      body = (
        <span className="visual-row" aria-hidden="true">
          {visual.sequence.map((shape, i) => (
            <Shape key={i} shape={shape} size={52} />
          ))}
          <span className="visual-question">?</span>
        </span>
      );
      break;
    case "number-sequence":
      label = t.sequence;
      data["data-numbers"] = visual.numbers.join(",");
      body = (
        <span className="visual-row" aria-hidden="true">
          {visual.numbers.map((n) => (
            <span key={n} className="visual-number">
              {n}
            </span>
          ))}
          <span className="visual-question">?</span>
        </span>
      );
      break;
    case "clock": {
      label = t.clock;
      data["data-hour"] = visual.hour;
      data["data-minute"] = visual.minute;
      const hourAngle = ((visual.hour % 12) + visual.minute / 60) * 30;
      const minuteAngle = visual.minute * 6;
      body = (
        <svg className="visual-clock" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="92" className="visual-clock-face" />
          {[12, 3, 6, 9].map((n) => {
            const a = (n % 12) * 30 * (Math.PI / 180);
            return (
              <text
                key={n}
                x={100 + 74 * Math.sin(a)}
                y={100 - 74 * Math.cos(a)}
                textAnchor="middle"
                dominantBaseline="middle"
                className="visual-clock-number"
              >
                {n}
              </text>
            );
          })}
          <line
            x1="100" y1="100"
            x2={100 + 48 * Math.sin(hourAngle * (Math.PI / 180))}
            y2={100 - 48 * Math.cos(hourAngle * (Math.PI / 180))}
            className="visual-clock-hour"
          />
          <line
            x1="100" y1="100"
            x2={100 + 58 * Math.sin(minuteAngle * (Math.PI / 180))}
            y2={100 - 58 * Math.cos(minuteAngle * (Math.PI / 180))}
            className="visual-clock-minute"
          />
          <circle cx="100" cy="100" r="7" className="visual-clock-center" />
        </svg>
      );
      break;
    }
    case "warning-bottle":
      label = t.bottle;
      body = (
        <svg className="visual-scene" viewBox="0 0 200 200" aria-hidden="true">
          <rect x="82" y="18" width="36" height="22" rx="4" className="visual-bottle-cap" />
          <path d="M86 40 h28 v18 l14 20 v96 a14 14 0 0 1 -14 14 h-28 a14 14 0 0 1 -14 -14 v-96 l14 -20 z" className="visual-bottle" />
          <rect x="72" y="104" width="56" height="56" rx="8" className="visual-bottle-label" />
          <path d="M100 112 l20 36 h-40 z" className="visual-warning" />
          <text x="100" y="142" textAnchor="middle" className="visual-warning-mark">!</text>
        </svg>
      );
      break;
    case "candle-curtain":
      label = t.candle;
      body = (
        <svg className="visual-scene" viewBox="0 0 240 200" aria-hidden="true">
          <path d="M150 8 q14 48 0 92 q-12 44 2 92 h58 V8 z" className="visual-curtain" />
          <rect x="42" y="168" width="110" height="12" rx="4" className="visual-table" />
          <rect x="78" y="96" width="34" height="74" rx="5" className="visual-candle" />
          <path d="M95 58 q16 20 0 38 q-16 -18 0 -38" className="visual-flame" />
          <line x1="95" y1="92" x2="95" y2="100" className="visual-wick" />
        </svg>
      );
      break;
    case "gas-leave":
      label = t.gas;
      body = (
        <svg className="visual-scene" viewBox="0 0 260 200" aria-hidden="true">
          <rect x="18" y="86" width="92" height="92" rx="8" className="visual-stove" />
          <circle cx="44" cy="112" r="14" className="visual-burner" />
          <circle cx="84" cy="112" r="14" className="visual-burner" />
          <path d="M40 74 q8 -12 0 -24 q-8 -12 0 -24 M64 74 q8 -12 0 -24 q-8 -12 0 -24 M88 74 q8 -12 0 -24 q-8 -12 0 -24" className="visual-smell" />
          <rect x="196" y="34" width="52" height="144" rx="6" className="visual-door" />
          <circle cx="236" cy="108" r="5" className="visual-door-knob" />
          <path d="M126 106 h52 M162 88 l18 18 l-18 18" className="visual-arrow" />
        </svg>
      );
      break;
  }

  return (
    <figure className="activity-visual" role="img" aria-label={label} {...data}>
      {body}
    </figure>
  );
}
