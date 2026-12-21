import { useEffect, useRef, useState } from "react";
import {
  COLORING_CATEGORIES, COLORING_CUSTOM_COLOR_NAME, COLORING_PAGES, COLORING_PALETTE,
  type ColoringPage,
} from "../data/coloring";
import { assetUrl } from "../lib/assetUrl";
import { isAndroidShell, printCurrentPage, saveBlobDownload } from "../lib/androidShell";
import { buildBarrierMask, findFillSeed, floodFillRegion, hexToRgb } from "../lib/coloringFill";
import { useEscapeLayer } from "../lib/escapeMenu";

/**
 * Omalovánky (1.18.22) — 39 linkových obrázků v kategoriích a
 * vlastní celostránkový editor přizpůsobený zařízení: mobil na
 * výšku má obrázek nahoře a paletu dole, na šířku/tablet/desktop
 * je paleta vedle obrázku. Vybarvuje se ťuknutím do plochy
 * (flood fill k černé lince), guma = bílá výplň, zpět/vpřed,
 * smazat vše s potvrzením, uložení PNG, tisk prázdné i vybarvené,
 * přiblížení tlačítky a posun tažením, vlastní barva.
 * Rozdělaná omalovánka se ukládá do zařízení jako seznam výplní
 * (bod + barva) — malý JSON, při otevření se přehraje znovu.
 * Tlačítka min. 56 px, text dítěte min. 17 px, žádné animace
 * (klidný režim je vypíná globálně, tady žádné nejsou).
 */
const STORAGE_KEY = "mz_coloring_ops";
const OLD_STORAGE_KEY = "mz_coloring_fills";
const MAX_OPS_PER_PAGE = 400;
const MAX_STORAGE_BYTES = 1_500_000;

interface FillOp { x: number; y: number; c: string }

function loadAllOps(): Record<string, FillOp[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, FillOp[]> = {};
    for (const [id, ops] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(ops)) {
        out[id] = ops.filter(
          (o): o is FillOp =>
            !!o && typeof o === "object" &&
            typeof (o as FillOp).x === "number" &&
            typeof (o as FillOp).y === "number" &&
            typeof (o as FillOp).c === "string",
        );
      }
    }
    return out;
  } catch {
    return {};
  }
}

function saveOps(pageId: string, ops: FillOp[]): void {
  try {
    const all = loadAllOps();
    if (ops.length > 0) all[pageId] = ops.slice(-MAX_OPS_PER_PAGE);
    else delete all[pageId];
    let json = JSON.stringify(all);
    // Hlídání velikosti: když je záznam moc velký, zahodí se
    // nejstarší jiné omalovánky (aktuální zůstává vždy).
    while (json.length > MAX_STORAGE_BYTES) {
      const other = Object.keys(all).find((id) => id !== pageId);
      if (!other) break;
      delete all[other];
      json = JSON.stringify(all);
    }
    localStorage.setItem(STORAGE_KEY, json);
  } catch {
    /* úložiště nedostupné/plné — vybarvování funguje dál bez ukládání */
  }
}

export default function ColoringScreen({ onBack }: { onBack: () => void }) {
  const [category, setCategory] = useState<string>("Vše");
  const [page, setPage] = useState<ColoringPage | null>(null);
  const [color, setColor] = useState(COLORING_PALETTE[4]);
  const [customColor, setCustomColor] = useState("#ff7ab6");
  const [tool, setTool] = useState<"fill" | "eraser">("fill");
  const [ops, setOps] = useState<FillOp[]>([]);
  const [past, setPast] = useState<FillOp[][]>([]);
  const [future, setFuture] = useState<FillOp[][]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  /* Escape menu (P3): Escape nejdřív zruší potvrzení smazání,
     jinak zavře panel Další; obrázek nikdy nemaže. */
  const moreBtnRef = useRef<HTMLButtonElement>(null);
  const clearBtnRef = useRef<HTMLButtonElement>(null);
  useEscapeLayer(moreOpen, () => setMoreOpen(false), () => moreBtnRef.current);
  useEscapeLayer(confirmClear, () => setConfirmClear(false), () => clearBtnRef.current);
  const [status, setStatus] = useState("");
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // Klávesnicový kurzor (WCAG 2.1.1): šipky pohybují, Enter/mezerník vybarví.
  const [kbCursor, setKbCursor] = useState<{ x: number; y: number } | null>(null);
  const [startedIds, setStartedIds] = useState<string[]>(() =>
    Object.entries(loadAllOps()).filter(([, o]) => o.length > 0).map(([id]) => id));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lineImgRef = useRef<HTMLImageElement | null>(null);
  const barrierRef = useRef<Uint8Array | null>(null);
  const dragRef = useRef<{ id: number; startX: number; startY: number; panX: number; panY: number; moved: boolean; time: number } | null>(null);

  // Staré SVG výplně (do 1.18.21) na nové obrázky nejdou převést.
  useEffect(() => {
    try { localStorage.removeItem(OLD_STORAGE_KEY); } catch { /* nic */ }
  }, []);

  const drawComposite = () => {
    const canvas = canvasRef.current;
    const colorCanvas = colorCanvasRef.current;
    const img = lineImgRef.current;
    if (!canvas || !colorCanvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(colorCanvas, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
  };

  const replay = (nextOps: FillOp[]) => {
    const colorCanvas = colorCanvasRef.current;
    const barrier = barrierRef.current;
    if (!colorCanvas || !barrier) return;
    const ctx = colorCanvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, colorCanvas.width, colorCanvas.height);
    if (nextOps.length > 0) {
      const imageData = ctx.getImageData(0, 0, colorCanvas.width, colorCanvas.height);
      for (const op of nextOps) {
        floodFillRegion(imageData.data, barrier, colorCanvas.width, colorCanvas.height, op.x, op.y, hexToRgb(op.c));
      }
      ctx.putImageData(imageData, 0, 0);
    }
    drawComposite();
  };

  // Načtení linkového obrázku po výběru omalovánky.
  useEffect(() => {
    if (!page) return;
    let cancelled = false;
    setReady(false);
    setLoadError(false);
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      lineImgRef.current = img;
      const colorCanvas = document.createElement("canvas");
      colorCanvas.width = page.width;
      colorCanvas.height = page.height;
      colorCanvasRef.current = colorCanvas;
      const tmp = document.createElement("canvas");
      tmp.width = page.width;
      tmp.height = page.height;
      const tctx = tmp.getContext("2d");
      if (tctx) {
        tctx.fillStyle = "#ffffff";
        tctx.fillRect(0, 0, page.width, page.height);
        tctx.drawImage(img, 0, 0, page.width, page.height);
        barrierRef.current = buildBarrierMask(
          tctx.getImageData(0, 0, page.width, page.height).data, page.width, page.height);
      }
      setReady(true);
    };
    img.onerror = () => { if (!cancelled) setLoadError(true); };
    img.src = assetUrl(page.src);
    return () => { cancelled = true; };
  }, [page]);

  // Po načtení obrázku přehrát uložené výplně.
  useEffect(() => {
    if (ready && page) replay(ops);
    // ops se mění i při vybarvování — tam kreslí applyOps přímo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const openPage = (p: ColoringPage) => {
    setPage(p);
    setOps(loadAllOps()[p.id] ?? []);
    setPast([]);
    setFuture([]);
    setConfirmClear(false);
    setStatus("");
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setTool("fill");
  };

  const closePage = () => {
    setPage(null);
    setStartedIds(Object.entries(loadAllOps()).filter(([, o]) => o.length > 0).map(([id]) => id));
  };

  const applyOps = (next: FillOp[]) => {
    setPast((h) => [...h.slice(-59), ops]);
    setFuture([]);
    setOps(next);
    setConfirmClear(false);
    if (page) saveOps(page.id, next);
    replay(next);
  };

  const paintAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const colorCanvas = colorCanvasRef.current;
    const barrier = barrierRef.current;
    if (!canvas || !colorCanvas || !barrier || !page || !ready) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const rawX = Math.floor(((clientX - rect.left) / rect.width) * page.width);
    const rawY = Math.floor(((clientY - rect.top) / rect.height) * page.height);
    const seed = findFillSeed(barrier, page.width, page.height, rawX, rawY);
    if (!seed) { setStatus("Ťukni do plochy uvnitř obrázku."); return; }
    const { x, y } = seed;
    const value = tool === "eraser" ? "#ffffff" : color.value;
    // Nejdřív ověřit na kopii dat, jestli ťuknutí něco změní
    // (ťuknutí na černou linku nemá přidat krok do historie).
    const ctx = colorCanvas.getContext("2d");
    if (!ctx) return;
    const imageData = ctx.getImageData(0, 0, colorCanvas.width, colorCanvas.height);
    const changed = floodFillRegion(imageData.data, barrier, colorCanvas.width, colorCanvas.height, x, y, hexToRgb(value));
    if (changed === 0) {
      setStatus("Tahle plocha už tuhle barvu má — vyber jinou barvu nebo jinou plochu.");
      return;
    }
    ctx.putImageData(imageData, 0, 0);
    drawComposite();
    const next = [...ops, { x, y, c: value }];
    setPast((h) => [...h.slice(-59), ops]);
    setFuture([]);
    setOps(next);
    setConfirmClear(false);
    saveOps(page.id, next);
    setStatus(tool === "eraser" ? "Plocha je vygumovaná." : `Plocha je vybarvená: ${color.name}.`);
  };

  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev || !page) return;
    setFuture((f) => [ops, ...f]);
    setPast(past.slice(0, -1));
    setOps(prev);
    saveOps(page.id, prev);
    replay(prev);
    setStatus("Vráceno zpět.");
  };
  const redo = () => {
    const next = future[0];
    if (!next || !page) return;
    setPast((h) => [...h, ops]);
    setFuture(future.slice(1));
    setOps(next);
    saveOps(page.id, next);
    replay(next);
    setStatus("Znovu provedeno.");
  };

  const changeZoom = (next: number) => {
    const z = Math.min(4, Math.max(1, Math.round(next * 100) / 100));
    setZoom(z);
    if (z === 1) setPan({ x: 0, y: 0 });
  };

  const printImage = (src: string, label: string) => {
    if (!page) return;
    if (isAndroidShell()) {
      // WebView neumí window.open; tiskne se aktuální obrazovka
      // přes Android PrintManager (vybarvená omalovánka je na ní vidět).
      if (!printCurrentPage()) setStatus("Tisk se nepodařilo otevřít.");
      return;
    }
    const w = window.open("", "_blank");
    if (!w) { setStatus("Tisk se nepodařilo otevřít — prohlížeč zablokoval nové okno."); return; }
    w.document.write(
      `<!doctype html><html lang="cs"><head><title>${page.title} — Bezpečně se Samem</title></head>` +
      `<body style="text-align:center;font-family:sans-serif"><h1>${page.title}</h1>` +
      `<img src="${src}" alt="${label}" style="max-width:100%;max-height:85vh">` +
      `<p>Bezpečně se Samem</p><script>window.onload=()=>window.print()<\/script></body></html>`);
    w.document.close();
  };
  const printColored = () => {
    const canvas = canvasRef.current;
    if (canvas) printImage(canvas.toDataURL("image/png"), `Vybarvená omalovánka ${page?.title ?? ""}`);
  };
  const printBlank = () => {
    if (page) printImage(assetUrl(page.src), `Prázdná omalovánka ${page.title}`);
  };
  const savePng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !page) return;
    canvas.toBlob((blob) => {
      if (blob) void saveBlobDownload(blob, `omalovanka-${page.id}.png`);
    }, "image/png");
    setStatus("Obrázek je uložený jako PNG. Rozdělaná omalovánka se ukládá i do tohoto zařízení.");
  };

  if (!page) {
    const pages = category === "Vše" ? COLORING_PAGES : COLORING_PAGES.filter((p) => p.category === category);
    return (
      <main className="screen">
        <button type="button" className="btn ghost" style={{ minHeight: 56 }} onClick={onBack}>← Zpět</button>
        <h1>Vybarvování se Samem</h1>
        <p>Vyber si obrázek a vybarvi ho ťuknutím do ploch. Obrázků je {COLORING_PAGES.length}.</p>
        <div className="coloring-cats" role="group" aria-label="Kategorie omalovánek">
          {["Vše", ...COLORING_CATEGORIES].map((cat) => (
            <button key={cat} type="button" className={`coloring-cat${category === cat ? " on" : ""}`}
              aria-pressed={category === cat} onClick={() => setCategory(cat)}>
              {cat}
            </button>
          ))}
        </div>
        <div className="coloring-grid">
          {pages.map((p) => (
            <button key={p.id} type="button" className="coloring-thumb" onClick={() => openPage(p)}
              aria-label={`Omalovánka ${p.title}`}>
              <img src={assetUrl(p.src)} alt="" width={p.width} height={p.height} loading="lazy" />
              {p.title}
              {startedIds.includes(p.id) && <span className="coloring-started">Rozdělaná</span>}
            </button>
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="coloring-editor" aria-label={`Editor omalovánky ${page.title}`}>
      <div className="coloring-editor-head">
        <button type="button" className="btn ghost coloring-back" onClick={closePage}>← Obrázky</button>
        <h1>{page.title}</h1>
        <p className="coloring-current" role="status">
          <b>{tool === "eraser" ? "Guma" : color.name}</b>
        </p>
      </div>

      <div className="coloring-editor-main">
        <div
          className="coloring-stage"
          tabIndex={0}
          role="group"
          aria-label={`Plocha omalovánky ${page.title}. Šipkami pohybuj kurzorem, Enter nebo mezerník vybarví plochu barvou ${tool === "eraser" ? "guma" : color.name}.`}
          onFocus={() => setKbCursor((c) => c ?? { x: 0.5, y: 0.5 })}
          onKeyDown={(ev) => {
            const step = ev.shiftKey ? 0.02 : 0.08;
            const cur = kbCursor ?? { x: 0.5, y: 0.5 };
            if (ev.key.startsWith("Arrow")) {
              ev.preventDefault();
              setKbCursor({
                x: Math.min(0.99, Math.max(0.01, cur.x + (ev.key === "ArrowRight" ? step : ev.key === "ArrowLeft" ? -step : 0))),
                y: Math.min(0.99, Math.max(0.01, cur.y + (ev.key === "ArrowDown" ? step : ev.key === "ArrowUp" ? -step : 0))),
              });
            } else if (ev.key === "Enter" || ev.key === " ") {
              ev.preventDefault();
              const canvas = canvasRef.current;
              if (canvas) {
                const rect = canvas.getBoundingClientRect();
                paintAt(rect.left + cur.x * rect.width, rect.top + cur.y * rect.height);
              }
            }
          }}
          onPointerDown={(ev) => {
            dragRef.current = {
              id: ev.pointerId, startX: ev.clientX, startY: ev.clientY,
              panX: pan.x, panY: pan.y, moved: false, time: Date.now(),
            };
          }}
          onPointerMove={(ev) => {
            const drag = dragRef.current;
            if (!drag || drag.id !== ev.pointerId) return;
            const dx = ev.clientX - drag.startX;
            const dy = ev.clientY - drag.startY;
            if (Math.abs(dx) + Math.abs(dy) > 8) drag.moved = true;
            if (drag.moved && zoom > 1) {
              setPan({
                x: Math.max(-600, Math.min(600, drag.panX + dx)),
                y: Math.max(-600, Math.min(600, drag.panY + dy)),
              });
            }
          }}
          onPointerUp={(ev) => {
            const drag = dragRef.current;
            dragRef.current = null;
            if (!drag || drag.id !== ev.pointerId) return;
            if (!drag.moved && Date.now() - drag.time < 800) paintAt(ev.clientX, ev.clientY);
          }}
          onPointerCancel={() => { dragRef.current = null; }}
        >
          {loadError ? (
            <p className="coloring-note">Obrázek se nepodařilo načíst. Zkus jiný obrázek, nebo se vrať později.</p>
          ) : (
            <div
              className="coloring-stage-inner"
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            >
              {kbCursor && (
                <span className="coloring-cursor" aria-hidden="true"
                  style={{ left: `${kbCursor.x * 100}%`, top: `${kbCursor.y * 100}%` }} />
              )}
              <canvas
                ref={canvasRef}
                className="coloring-canvas"
                width={page.width}
                height={page.height}
                role="img"
                aria-label={`Omalovánka ${page.title}. Ťukni do plochy obrázku, nebo použij klávesnici: šipky a Enter.`}
              />
            </div>
          )}
        </div>

        <div className="coloring-panel">
          <div className="coloring-palette" role="group" aria-label="Barvy">
            {COLORING_PALETTE.map((c) => (
              <button key={c.value} type="button"
                className={`coloring-swatch${tool === "fill" && color.value === c.value && color.name === c.name ? " on" : ""}`}
                aria-label={`Barva ${c.name}`} title={c.name}
                aria-pressed={tool === "fill" && color.value === c.value && color.name === c.name}
                onClick={() => { setColor(c); setTool("fill"); }}>
                <span className="coloring-dot" style={{ background: c.value }} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="coloring-tools" role="group" aria-label="Nástroje">
            <button type="button" className={`coloring-tool${tool === "fill" ? " on" : ""}`} aria-pressed={tool === "fill"} onClick={() => setTool("fill")}><span aria-hidden="true">◐</span>Výplň</button>
            <button type="button" className={`coloring-tool${tool === "eraser" ? " on" : ""}`} aria-pressed={tool === "eraser"} onClick={() => setTool("eraser")}><span aria-hidden="true">⌫</span>Guma</button>
            <button type="button" className="coloring-tool" onClick={undo} disabled={past.length === 0}><span aria-hidden="true">↩</span>Zpět</button>
            <button type="button" className="coloring-tool" onClick={redo} disabled={future.length === 0}><span aria-hidden="true">↪</span>Vpřed</button>
            <button type="button" className="coloring-tool" aria-label="Přiblížit obrázek" onClick={() => changeZoom(zoom * 1.5)} disabled={zoom >= 4}><span aria-hidden="true">＋</span>Blíž</button>
            <button type="button" className="coloring-tool" aria-label="Oddálit obrázek" onClick={() => changeZoom(zoom / 1.5)} disabled={zoom <= 1}><span aria-hidden="true">−</span>Dál</button>
            <button type="button" className="coloring-tool" onClick={() => changeZoom(1)} disabled={zoom === 1}><span aria-hidden="true">⛶</span>Celý</button>
            <button ref={moreBtnRef} type="button" className={`coloring-tool${moreOpen ? " on" : ""}`} aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}><span aria-hidden="true">⋯</span>Další</button>
          </div>
          {moreOpen && (
            <div className="coloring-more">
              <label className={`coloring-custom-row${tool === "fill" && color.name === COLORING_CUSTOM_COLOR_NAME ? " on" : ""}`}>
                <span className="coloring-dot" style={{ background: customColor }} aria-hidden="true" />
                {COLORING_CUSTOM_COLOR_NAME}
                <input type="color" value={customColor} aria-label={COLORING_CUSTOM_COLOR_NAME}
                  onChange={(ev) => { setCustomColor(ev.target.value); setColor({ value: ev.target.value, name: COLORING_CUSTOM_COLOR_NAME }); setTool("fill"); }} />
              </label>
              {confirmClear ? (
                <>
                  <button type="button" className="btn red" onClick={() => applyOps([])}>Opravdu smazat vše?</button>
                  <button type="button" className="btn ghost" onClick={() => setConfirmClear(false)}>Ne, nechat</button>
                </>
              ) : (
                <button ref={clearBtnRef} type="button" className="btn ghost" onClick={() => setConfirmClear(true)} disabled={ops.length === 0}>Smazat vše</button>
              )}
              <button type="button" className="btn ghost" onClick={savePng} disabled={!ready}>Uložit jako obrázek</button>
              <button type="button" className="btn primary" onClick={printColored} disabled={!ready}>Vytisknout vybarvenou</button>
              <button type="button" className="btn ghost" onClick={printBlank}>Vytisknout prázdnou</button>
              <p className="coloring-note">Ťukni na barvu a pak do plochy obrázku. Klávesnicí: šipky pohybují kurzorem, Enter vybarví. Při přiblížení obrázek posuneš tažením. Rozdělaná omalovánka se ukládá do tohoto zařízení.</p>
            </div>
          )}
          {status && <p className="coloring-note coloring-status" role="status">{status}</p>}
        </div>
      </div>
    </main>
  );
}
