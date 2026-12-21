import { USAGE_TYPES } from "../../../lib/usageTypes";
import type { UsageType } from "../../../lib/usageTypes";

/**
 * Výběr způsobu užívání při registraci a v nastavení účtu.
 * Víc voleb najednou (rodič může být i učitel). Domácí licence
 * okamžitě, škola/kroužek/organizace po schválení, vše zdarma.
 */
export default function UsageTypesPicker({
  value,
  onChange,
  language,
}: {
  value: UsageType[];
  onChange: (next: UsageType[]) => void;
  language?: "cs" | "sk";
}) {
  const toggle = (key: UsageType, checked: boolean) => {
    onChange(checked ? [...value, key] : value.filter((k) => k !== key));
  };
  return (
    <fieldset style={{ border: "none", margin: "12px 0", padding: 0 }}>
      <legend style={{ fontWeight: 700, marginBottom: 6 }}>
        Jak budete aplikaci užívat? (můžete vybrat víc možností)
      </legend>
      {USAGE_TYPES.map((t) => (
        <label
          key={t.key}
          htmlFor={`usage-${t.key}`}
          style={{
            display: "flex", alignItems: "center", gap: 12,
            minHeight: "var(--ui-btn)", fontSize: "var(--ui-font)", cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            id={`usage-${t.key}`}
            checked={value.includes(t.key)}
            onChange={(e) => toggle(t.key, e.target.checked)}
            style={{ width: 24, height: 24, flexShrink: 0 }}
          />
          <span>
            {language === "sk" ? t.labelSk : t.labelCs}
            {" — "}
            {t.approvalRequired
              ? `po schválení, zdarma do ${t.defaultProfileLimit} profilů`
              : `hned, zdarma do ${t.defaultProfileLimit} profilů`}
          </span>
        </label>
      ))}
      <p className="hint-text">
        Licence je zdarma pro všechny způsoby užívání, žádný poplatek se
        neplatí. Domácí licence je dostupná okamžitě při registraci
        (5 dětských profilů, o víc lze zdarma požádat). Škola, kroužek
        a jiná organizace až po schválení administrátorem — škola se
        registruje školním e-mailem na doméně školy a do schválení platí
        domácí limit 5 profilů. Školní licence je pro celou třídu
        (30 profilů na učitele, více učitelů pod jednou školou).
        Každá škola může mít vlastní vnitřní pravidla pro práci s AI
        (AI pro třídu zapnout/vypnout, jen pod dohledem učitele) a
        aplikace to respektuje; podmínky poskytovatele AI pro školy
        a kroužky mají přednost.
      </p>
    </fieldset>
  );
}
