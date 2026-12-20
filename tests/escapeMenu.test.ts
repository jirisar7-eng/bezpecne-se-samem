import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  escapeLayerCount,
  handleEscapeKey,
  registerEscapeLayer,
} from "../src/lib/escapeMenu";

/**
 * Escape menu (checklist P3, 16. 12. 2026): Escape zavírá jen
 * nejvyšší otevřené menu/dialog/overlay, jedno stisknutí = jedna
 * vrstva, nikdy nevypíná trénink ani nemaže data. Focus se vrací
 * na vyvolávající prvek. Cookie lišta a intro prvního spuštění
 * se Escapem nezavírají.
 */
const candidates = [process.cwd(), join(dirname(fileURLToPath(import.meta.url)), "..")];
const root = candidates.find((c) => existsSync(join(c, "src", "lib", "escapeMenu.ts")));
assert.ok(root, "kořen projektu s src/lib/escapeMenu.ts nenalezen");
const read = (p: string) => readFileSync(join(root as string, p), "utf8");

const esc = (extra: Record<string, unknown> = {}) => ({
  key: "Escape",
  preventDefault() { (this as { prevented?: boolean }).prevented = true; },
  stopPropagation() {},
  ...extra,
});

// ---------- chování zásobníku ----------

test("Escape bez otevřené vrstvy nic nedělá (trénink bez overlaye je v klidu)", () => {
  assert.equal(escapeLayerCount(), 0);
  const e = esc();
  assert.equal(handleEscapeKey(e), false);
  assert.equal((e as { prevented?: boolean }).prevented, undefined, "bez vrstvy se nesmí preventDefault");
});

test("Escape zavře jen nejvyšší vrstvu, další stisknutí další", () => {
  const closed: string[] = [];
  const offMenu = registerEscapeLayer(() => closed.push("menu"));
  const offCard = registerEscapeLayer(() => closed.push("tahak"));
  try {
    assert.equal(escapeLayerCount(), 2);
    assert.equal(handleEscapeKey(esc()), true);
    assert.deepEqual(closed, ["tahak"], "první Escape zavírá tahák nad menu, menu zůstává");
    assert.equal(handleEscapeKey(esc()), true);
    assert.deepEqual(closed, ["tahak", "menu"]);
  } finally {
    offMenu();
    offCard();
  }
  assert.equal(escapeLayerCount(), 0);
});

test("jiná klávesa, repeat, IME a ošetřená událost vrstvu nezavírají", () => {
  let closed = 0;
  const off = registerEscapeLayer(() => { closed += 1; });
  try {
    assert.equal(handleEscapeKey(esc({ key: "Enter" })), false);
    assert.equal(handleEscapeKey(esc({ repeat: true })), false, "držení Escape nesmí zavírat vrstvu za vrstvou");
    assert.equal(handleEscapeKey(esc({ isComposing: true })), false);
    assert.equal(handleEscapeKey(esc({ defaultPrevented: true })), false);
    assert.equal(closed, 0);
    assert.equal(handleEscapeKey(esc()), true);
    assert.equal(closed, 1);
  } finally {
    off();
  }
});

test("po zavření se volá návrat focusu; odregistrace vrstvu vyjme", () => {
  const order: string[] = [];
  const off = registerEscapeLayer(
    () => order.push("close"),
    () => order.push("focus"),
  );
  assert.equal(handleEscapeKey(esc()), true);
  assert.deepEqual(order, ["close", "focus"]);
  off();
  assert.equal(escapeLayerCount(), 0);
  assert.equal(handleEscapeKey(esc()), false);
});

// ---------- zapojení v aplikaci (staticky) ----------

test("App: hamburger, průvodce, PIN, token, věková kategorie a bannery jsou Escape vrstvy", () => {
  const app = read("src/App.tsx");
  assert.ok(app.includes('useEscapeLayer(trainingNavOpen, () => setTrainingNavOpen(false), () => trainingNavToggleRef.current)'));
  assert.ok(app.includes("useEscapeLayer(guideOpen, () => setGuideOpen(false), focusMain)"));
  assert.ok(app.includes("useEscapeLayer(introRevisit, () => setIntroRevisit(false), focusMain)"));
  assert.ok(app.includes("useEscapeLayer(Boolean(pinScreen)"), "PIN obrazovka jde Escapem zrušit (ne odemknout)");
  assert.ok(app.includes("useEscapeLayer(Boolean(tokenAction)"));
  assert.ok(app.includes("useEscapeLayer(showUpdateBanner, dismissUpdateBanner)"));
  assert.ok(app.includes("ref={trainingNavToggleRef}"), "focus se vrací na hamburger tlačítko");
});

test("App: intro prvního spuštění ani cookie lišta se Escapem nezavírají", () => {
  const app = read("src/App.tsx");
  assert.ok(!/useEscapeLayer\(introOpen[,)]/.test(app), "introOpen nesmí být Escape vrstva");
  const cookie = read("src/components/CookieBanner.tsx");
  assert.ok(!cookie.includes("useEscapeLayer"), "Escape nesmí rozhodnout o souhlasu s cookies");
});

test("hovor: Escape zavře tahák/brzdy a vrátí focus, hovor neukončí", () => {
  const call = read("src/components/CallScreen.tsx");
  assert.ok(call.includes("useEscapeLayer(showCard, () => setShowCard(false), () => cardBtnRef.current)"));
  assert.ok(call.includes("useEscapeLayer(showRescue, () => setShowRescue(false), () => rescueBtnRef.current)"));
  assert.ok(call.includes("useEscapeLayer(showFear, () => setShowFear(false), () => fearBtnRef.current)"));
  assert.ok(!call.includes("useEscapeLayer(true"), "žádná trvalá vrstva, která by Escape v hovoru něčím trestala");
});

test("potvrzení mazání: Escape je jen ruší, nikdy nemaže", () => {
  const cases: Array<[string, string]> = [
    ["src/components/DeleteAllData.tsx", "useEscapeLayer(confirmDelete, () => setConfirmDelete(false))"],
    ["src/components/CustomList.tsx", "useEscapeLayer(confirmDeleteId !== null, () => setConfirmDeleteId(null))"],
    ["src/components/ProfilesScreen.tsx", "useEscapeLayer(confirmDeleteId !== null, () => setConfirmDeleteId(null))"],
    ["src/components/CallLogsScreen.tsx", "useEscapeLayer(confirmClear, () => setConfirmClear(false))"],
    ["src/components/ParentPinScreen.tsx", "useEscapeLayer(confirmWipe, () => setConfirmWipe(false))"],
    ["src/components/ColoringScreen.tsx", "useEscapeLayer(confirmClear, () => setConfirmClear(false), () => clearBtnRef.current)"],
    ["src/components/ColoringScreen.tsx", "useEscapeLayer(moreOpen, () => setMoreOpen(false), () => moreBtnRef.current)"],
  ];
  for (const [file, needle] of cases) {
    assert.ok(read(file).includes(needle), `${file}: chybí ${needle}`);
  }
});

test("SafetyExit: Escape ruší výběr čísla, pak dialog; nevolá ani neukončuje", () => {
  const src = read("src/components/SafetyExit.tsx");
  assert.ok(src.includes("useEscapeLayer(SAFETY_EXIT_ACTIVE && open && selected !== null, () => setSelected(null))"));
  assert.ok(src.includes("useEscapeLayer(SAFETY_EXIT_ACTIVE && open, () => setOpen(false), () => triggerRef.current)"));
});

test("lib: jeden globální posluchač, focus až po překreslení, select si Escape řeší sám", () => {
  const lib = read("src/lib/escapeMenu.ts");
  assert.ok(lib.includes('window.addEventListener("keydown", onKeyDown, true)'));
  assert.ok(lib.includes("window.setTimeout"), "návrat focusu se odkládá po překreslení");
  assert.ok(lib.includes("HTMLSelectElement"), "nativní select se nepřepisuje");
  assert.ok(lib.includes("target.isConnected"), "focus jen na prvek, který v DOM pořád je");
});
