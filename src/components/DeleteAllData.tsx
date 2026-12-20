import { useState } from "react";
import { clearAllData } from "../lib/localData";
import { useEscapeLayer } from "../lib/escapeMenu";

/**
 * Smazání všech lokálních dat aplikace (ROD-294/295/299/309):
 * centrální lib/localData smaže všechny mz_* klíče vč. PINu,
 * intra, cookie souhlasu, statistik a session účtu. Potvrzení je
 * druhá obrazovka v rámci stejného místa, ne vyskakovací okno
 * (podle pravidla „žádná vyskakovací okna"). Po smazání se
 * aplikace chová jako po první instalaci; serverový účet se
 * maže zvlášť.
 */
export default function DeleteAllData() {
  const [confirmDelete, setConfirmDelete] = useState(false);
  /* Escape menu (P3): Escape potvrzení jen zruší, nic nemaže. */
  useEscapeLayer(confirmDelete, () => setConfirmDelete(false));
  return (
    <>
      <h3 style={{ marginTop: 24 }}>Smazat všechna data</h3>
      <p className="sub">
        Smaže v tomto zařízení nastavení, pokrok, profily dětí, odznaky,
        vlastní situace, krizovou kartu, záznamy hovorů, rodičovský PIN, souhlas s cookies,
        lokální statistiky i přihlášení k účtu. Aplikace pak bude jako po
        první instalaci a PIN i přihlášení bude potřeba nastavit znovu.
        Účet a data na serveru se tímhle nemažou — ty smažete zvlášť
        v nastavení Účet rodiče (Synthesis ID). Smazání je nevratné.
      </p>
      {confirmDelete ? (
        <div className="hint bad">
          Opravdu smazat všechna data v tomto zařízení, včetně PINu
          a přihlášení? Serverový účet zůstane.
          <div className="row">
            <button
              type="button"
              className="btn ghost small"
              style={{ flex: 1, marginTop: 8 }}
              onClick={() => {
                void clearAllData().then(() => window.location.reload());
              }}
            >
              Ano, smazat vše
            </button>
            <button
              type="button"
              className="btn ghost small"
              style={{ flex: 1, marginTop: 8 }}
              onClick={() => setConfirmDelete(false)}
            >
              Ne, zpět
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn ghost small" onClick={() => setConfirmDelete(true)}>
          Smazat všechna data aplikace
        </button>
      )}
    </>
  );
}
