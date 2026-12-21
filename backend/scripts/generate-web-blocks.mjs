/**
 * Generátor registru editovatelných bloků webu (15. 12. 2026).
 *
 * Čte statické HTML prezentace (CZ v kořeni, SK v sk/, vč.
 * tiskových stránek tisk/) a vygeneruje server/webBlocksRegistry.mjs:
 * pro každou stránku a jazyk seznam bloků — nadpisy, odstavce,
 * seznamy, tabulky, tlačítka/odkazy, obrázky (src+alt), navigaci,
 * patičku a meta title/description. Každý blok má stabilní klíč
 * page:lang:selector:occurrence (occurrence je 1-based; selektory
 * jsou na stránce jedinečné, takže occurrence je vždy 1) a CSS
 * selektor použitelný v prohlížeči (querySelector) pro overlay
 * editor / aplikaci publikovaných hodnot na statickou stránku.
 *
 * Tvary hodnot (shape odvozuje backend z výchozí hodnoty):
 * prostý řetězec = text, {text, href?} = link, {src, alt} = image,
 * {attr, value} = attr (placeholder, aria-label, title atribut,
 * meta content, href ikony/manifestu/canonical/alternate, src
 * audia/videa, poster, href odkazu jen s obrázkem),
 * {text, scope:"own"} = ownText (vlastní textový uzel kontejneru,
 * např. volný text přímo ve footeru). Doplňkové (supplemental)
 * bloky se přidávají až za původní kandidáty a s odlišným
 * selektorem (často s [atribut] příponou), aby se existující
 * klíče ani occurrence neposunuly.
 *
 * Bez závislostí (vlastní malý HTML parser). Nikdy nekopíruje
 * data-* atributy (adresa provozovatele je chráněná před boty
 * v data-a a do registru ani databáze nepatří); script/style
 * (vč. JSON-LD), funkční skryté hodnoty (value radio/checkbox/
 * option, viewport/charset, stylesheet, class/id/style, rozměry
 * obrázků) a skryté prvky (hidden, aria-hidden dekorace) se
 * přeskakují. Z svg se bere jen aria-label a <title>.
 *
 * Použití:
 *   node scripts/generate-web-blocks.mjs [--src <adresar-prezentace>]
 * Výchozí zdroj: ../../maly-zachranar-prezentace, jinak
 * ../prezentace (zrcadlo v maly-zachranar-pwa).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const LEGAL_PAGES = [
  "podminky",
  "ochrana-osobnich-udaju",
  "cookies",
  "provozovatel",
  "e-smlouva-dobrovolnika",
];

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr",
]);
const SKIP_SUBTREE = new Set([
  "script", "style", "svg", "noscript", "template", "iframe",
  "canvas", "video", "audio", "select", "textarea", "object",
]);
/** Prvky, které se stávají blokem, když mají text. */
const TEXT_TAGS = new Set([
  "h1", "h2", "h3", "h4", "h5", "h6", "p", "li", "blockquote",
  "figcaption", "summary", "td", "th", "dt", "dd", "label",
  "caption", "legend",
]);
/** Obecné prvky: blok jen s vlastním textem a bez kandidáta uvnitř. */
const GENERIC_TAGS = new Set(["span", "div", "strong", "em", "small", "b", "i"]);
/** Meta, jejichž content je editovatelný (viewport/charset ne). */
const META_ATTR_NAMES = new Set([
  "robots", "theme-color", "twitter:card", "twitter:title",
  "twitter:description", "twitter:image",
]);
const META_ATTR_PROPERTIES = new Set([
  "og:type", "og:locale", "og:site_name", "og:title",
  "og:description", "og:url", "og:image", "og:image:width",
  "og:image:height",
]);
/** Head odkazy s editovatelným href (stylesheet nikdy). */
const LINK_ATTR_RELS = new Set([
  "icon", "apple-touch-icon", "manifest", "canonical", "alternate",
]);
/** Kontejnery, jejichž vlastní text (mimo potomky) je blok ownText. */
const OWN_TEXT_TAGS = new Set([
  "div", "article", "section", "aside", "main", "header", "footer",
  "nav", "details", "fieldset", "form", "figure", "ul", "ol", "dl",
  "table", "thead", "tbody", "tr", "span", "strong", "em", "small",
  "b", "i",
]);
/** Do těchto podstromů doplňkový průchod nevstupuje. */
const SUPPLEMENTAL_NO_DESCEND = new Set([
  "script", "style", "noscript", "template", "iframe", "canvas",
  "object", "textarea", "input", "img", "br", "hr",
]);

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  copy: "©", reg: "®", hellip: "…", ndash: "–", mdash: "—",
  laquo: "«", raquo: "»", middot: "·", bull: "•", check: "✓",
};
export function decodeEntities(text) {
  return String(text).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (whole, body) => {
    if (body.startsWith("#x") || body.startsWith("#X")) {
      const n = parseInt(body.slice(2), 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    if (body.startsWith("#")) {
      const n = parseInt(body.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[body] ?? whole;
  });
}

function parseAttrs(raw) {
  const attrs = {};
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const name = m[1].toLowerCase();
    if (name.startsWith("data-")) continue; // nikdy nekopírovat (ochrana adresy)
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

/** Minimální HTML parser do stromu {tag, attrs, children, parent}. */
export function parseHtml(html) {
  const root = { tag: "#root", attrs: {}, children: [], parent: null };
  let current = root;
  const tokenRe = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/?[a-zA-Z][^>]*>|[^<]+|</gi;
  let m;
  while ((m = tokenRe.exec(html)) !== null) {
    const token = m[0];
    if (token.startsWith("<!--") || /^<!DOCTYPE/i.test(token)) continue;
    if (!token.startsWith("<") || token === "<") {
      current.children.push({ tag: "#text", text: decodeEntities(token), parent: current });
      continue;
    }
    const closing = token.startsWith("</");
    const inner = token.slice(closing ? 2 : 1, -1).trim();
    const selfClosing = inner.endsWith("/");
    const body = selfClosing ? inner.slice(0, -1).trim() : inner;
    const spaceAt = body.search(/\s/);
    const tag = (spaceAt === -1 ? body : body.slice(0, spaceAt)).toLowerCase();
    if (!tag) continue;
    if (closing) {
      let node = current;
      while (node !== root && node.tag !== tag) node = node.parent;
      if (node !== root) current = node.parent;
      continue;
    }
    const node = {
      tag,
      attrs: parseAttrs(spaceAt === -1 ? "" : body.slice(spaceAt + 1)),
      children: [],
      parent: current,
    };
    current.children.push(node);
    if (VOID_TAGS.has(tag) || selfClosing) continue;
    if (tag === "script" || tag === "style") {
      // Raw text: přeskočit obsah až po uzavírací tag.
      const close = new RegExp(`</${tag}\\s*>`, "i");
      const rest = html.slice(tokenRe.lastIndex);
      const hit = close.exec(rest);
      tokenRe.lastIndex = hit ? tokenRe.lastIndex + hit.index + hit[0].length : html.length;
      continue;
    }
    current = node;
  }
  return root;
}

function isHidden(node) {
  return node.attrs.hidden !== undefined || node.attrs["aria-hidden"] === "true";
}

function innerText(node) {
  if (node.tag === "#text") return node.text;
  if (SKIP_SUBTREE.has(node.tag) || isHidden(node)) return "";
  if (node.tag === "br") return " ";
  return node.children.map(innerText).join(" ");
}
export function normalizeText(text) {
  return String(text).replace(/\s+/g, " ").trim();
}
function ownText(node) {
  return normalizeText(
    node.children.filter((c) => c.tag === "#text").map((c) => c.text).join(" "),
  );
}
/** Text prvku mimo potomky-kandidáty (odkazy, vnořené odstavce…). */
function textOutsideCandidates(node) {
  let out = "";
  const visit = (n, insideCandidate) => {
    for (const child of n.children ?? []) {
      if (child.tag === "#text") {
        if (!insideCandidate) out += ` ${child.text}`;
        continue;
      }
      if (SKIP_SUBTREE.has(child.tag) || isHidden(child)) continue;
      const isCandidate = TEXT_TAGS.has(child.tag) || child.tag === "a" ||
        child.tag === "button" || child.tag === "img";
      visit(child, insideCandidate || isCandidate);
    }
  };
  visit(node, false);
  return normalizeText(out);
}

function* walk(node) {
  for (const child of node.children ?? []) {
    if (child.tag === "#text") continue;
    if (SKIP_SUBTREE.has(child.tag) || isHidden(child)) continue;
    yield child;
    yield* walk(child);
  }
}
function findFirst(node, tag) {
  for (const el of walk(node)) if (el.tag === tag) return el;
  return null;
}
function ancestors(node) {
  const out = [];
  let n = node.parent;
  while (n && n.tag !== "#root") {
    out.push(n);
    n = n.parent;
  }
  return out;
}

const cssIdent = (s) => s.replace(/[^a-zA-Z0-9_-]/g, (c) => `\\${c}`);

/**
 * Jedinečný selektor od body: tag + #id / třídy +
 * :nth-of-type, když má rodič víc sourozenců stejného tagu.
 * V prohlížeči: document.querySelector(selector).
 */
export function selectorFor(node) {
  const parts = [];
  let n = node;
  while (n && n.tag !== "#root" && n.tag !== "html") {
    let segment = n.tag;
    if (n.attrs.id) {
      segment += `#${cssIdent(n.attrs.id)}`;
    } else if (n.attrs.class) {
      const classes = n.attrs.class.split(/\s+/).filter(Boolean).slice(0, 2);
      if (classes.length) segment += classes.map((c) => `.${cssIdent(c)}`).join("");
    }
    const parent = n.parent;
    if (parent) {
      const sameTag = parent.children.filter((c) => c.tag === n.tag);
      if (sameTag.length > 1) {
        segment += `:nth-of-type(${sameTag.indexOf(n) + 1})`;
      }
    }
    parts.unshift(segment);
    if (n.tag === "body") break;
    n = n.parent;
  }
  return parts.join(" > ");
}

/** Syrový text (pre): zachová zalomení řádků, ořízne okraje. */
function rawText(node) {
  if (node.tag === "#text") return node.text;
  if (SKIP_SUBTREE.has(node.tag) || isHidden(node)) return "";
  return (node.children ?? []).map(rawText).join("");
}

const cssAttrValue = (s) => String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"');

function sectionFor(node) {
  for (const anc of ancestors(node)) {
    if (anc.tag === "footer") return "paticka";
    if (anc.tag === "nav") return "navigace";
    if (anc.tag === "header") return "hlavicka";
    if (["section", "article", "aside", "main"].includes(anc.tag)) {
      if (anc.attrs.id) return anc.attrs.id;
      const cls = (anc.attrs.class ?? "").split(/\s+/).filter(Boolean)[0];
      if (cls) return cls;
      if (anc.tag !== "main") return anc.tag;
    }
  }
  return "obsah";
}

function contextKind(node, legal) {
  const anc = ancestors(node);
  if (anc.some((a) => a.tag === "footer")) return "footer";
  if (anc.some((a) => a.tag === "nav" || a.tag === "header")) return "nav";
  return legal ? "legal" : "text";
}

const LABEL_MAX = 80;
function labelFor(kind, tag, value) {
  const text = typeof value === "string" ? value : (value.text ?? value.alt ?? value.src ?? "");
  const short = normalizeText(text).slice(0, LABEL_MAX);
  return short ? `${tag}: ${short}` : tag;
}

/** Bloky jedné stránky (bez klíčů — occurrence/klíč doplní volající). */
export function extractBlocks(html, page, lang) {
  const legal = LEGAL_PAGES.includes(page);
  const root = parseHtml(html);
  const blocks = [];
  const head = findFirst(root, "head");
  const body = findFirst(root, "body") ?? root;

  // Meta: title + description (kind text/legal, sekce meta).
  if (head) {
    const title = findFirst(head, "title");
    const titleText = title ? normalizeText(innerText(title)) : "";
    if (titleText) {
      blocks.push({
        page, lang, section: "meta", kind: legal ? "legal" : "text",
        label: labelFor("text", "title", titleText), selector: "title",
        defaultValue: titleText, legal,
      });
    }
    for (const el of walk(head)) {
      if (el.tag === "meta" && (el.attrs.name ?? "").toLowerCase() === "description") {
        const content = normalizeText(el.attrs.content ?? "");
        if (content) {
          blocks.push({
            page, lang, section: "meta", kind: legal ? "legal" : "text",
            label: labelFor("text", "meta description", content),
            selector: 'meta[name="description"]',
            defaultValue: content, legal,
          });
        }
        break;
      }
    }
  }

  // Kandidáti v dokumentu v pořadí.
  const candidates = [];
  for (const el of walk(body)) {
    if (el.tag === "img") {
      candidates.push({ el, type: "image" });
    } else if (el.tag === "a" || el.tag === "button") {
      if (normalizeText(innerText(el)) || el.attrs["aria-label"]) {
        candidates.push({ el, type: "link" });
      }
    } else if (TEXT_TAGS.has(el.tag)) {
      if (!normalizeText(innerText(el))) continue;
      // Odstavec/položka složená jen z odkazů či vnořených bloků
      // (cta-row, patička s odkazy) není samostatný textový blok —
      // vlastní text mimo kandidáty musí obsahovat písmeno/číslici,
      // samotné oddělovače (·, |) nestačí.
      const hasCandidateDescendant = [...walk(el)].some(
        (d) => TEXT_TAGS.has(d.tag) || d.tag === "a" || d.tag === "button",
      );
      if (hasCandidateDescendant && !/[\p{L}\p{N}]/u.test(textOutsideCandidates(el))) {
        continue;
      }
      candidates.push({ el, type: "text" });
    } else if (GENERIC_TAGS.has(el.tag)) {
      // Obecný prvek jen s vlastním textem, bez kandidáta uvnitř
      // a mimo jiný textový/odkazový prvek (jinak duplicity).
      const insideCandidate = ancestors(el).some(
        (a) => TEXT_TAGS.has(a.tag) || a.tag === "a" || a.tag === "button",
      );
      if (insideCandidate) continue;
      const hasCandidateDescendant = [...walk(el)].some(
        (d) => TEXT_TAGS.has(d.tag) || d.tag === "a" || d.tag === "button" || d.tag === "img",
      );
      if (!hasCandidateDescendant && ownText(el)) {
        candidates.push({ el, type: "text" });
      }
    }
  }

  // Dedup: předek se stejným textem jako potomek-kandidát se
  // vynechá (li > a, p > a.btn) — zůstane vnitřní prvek,
  // u odkazu vč. href.
  const textOf = new Map(candidates.map((c) => [c.el, normalizeText(innerText(c.el))]));
  const kept = candidates.filter((c) => {
    if (c.type === "image") return true;
    const text = textOf.get(c.el);
    return !candidates.some(
      (other) => other !== c && other.type !== "image" &&
        textOf.get(other.el) === text &&
        ancestors(other.el).includes(c.el),
    );
  });

  for (const { el, type } of kept) {
    const section = sectionFor(el);
    if (type === "image") {
      const value = { src: el.attrs.src ?? "", alt: el.attrs.alt ?? "" };
      if (!value.src) continue;
      const inFooter = ancestors(el).some((a) => a.tag === "footer");
      const inNav = ancestors(el).some((a) => a.tag === "nav" || a.tag === "header");
      blocks.push({
        page, lang, section,
        kind: inFooter ? "footer" : inNav ? "nav" : legal ? "legal" : "image",
        label: labelFor("image", "img", value), selector: selectorFor(el),
        defaultValue: value, legal,
      });
    } else if (type === "link") {
      const text = normalizeText(innerText(el)) || normalizeText(el.attrs["aria-label"] ?? "");
      const value = el.tag === "a"
        ? { text, href: el.attrs.href ?? "" }
        : { text };
      const ctx = contextKind(el, legal);
      blocks.push({
        page, lang, section,
        kind: ctx === "footer" || ctx === "nav" ? ctx : legal ? "legal" : "link",
        label: labelFor("link", el.tag, value), selector: selectorFor(el),
        defaultValue: value, legal,
      });
    } else {
      const text = normalizeText(innerText(el));
      const ctx = contextKind(el, legal);
      blocks.push({
        page, lang, section, kind: ctx,
        label: labelFor("text", el.tag, text), selector: selectorFor(el),
        defaultValue: text, legal,
      });
    }
  }

  // ── Doplňkové bloky ────────────────────────────────────────
  // Přidávají se až za původní kandidáty a jen s selektorem,
  // který na stránce ještě není (atributové bloky nesou příponu
  // [atribut]), takže existující klíče/occurrence se neposunou.
  const existingSelectors = new Set(blocks.map((b) => b.selector));
  const keptEls = new Set(kept.map((c) => c.el));
  const supplementalSection = (el) => {
    if (el.tag === "footer") return "paticka";
    if (el.tag === "nav") return "navigace";
    if (el.tag === "header") return "hlavicka";
    return sectionFor(el);
  };
  const pushSupplemental = (el, selector, baseKind, section, label, value) => {
    if (!selector || existingSelectors.has(selector)) return;
    existingSelectors.add(selector);
    let ctx = contextKind(el, legal);
    if (el.tag === "footer") ctx = "footer";
    else if (el.tag === "nav" || el.tag === "header") ctx = "nav";
    blocks.push({
      page, lang, section,
      kind: ctx !== "text" ? ctx : baseKind,
      label, selector, defaultValue: value, legal,
    });
  };
  const pushAttr = (el, selector, baseKind, section, attr, value) => {
    pushSupplemental(el, selector, baseKind, section,
      labelFor("text", `${el.tag} ${attr}`, value), { attr, value });
  };

  // Hlavička: meta og/twitter/robots/theme-color (content)
  // a ikony/manifest/canonical/alternate (href). Title a meta
  // description už jsou původní textové bloky výše.
  if (head) {
    for (const el of walk(head)) {
      if (el.tag === "meta") {
        const name = (el.attrs.name ?? "").toLowerCase();
        const property = (el.attrs.property ?? "").toLowerCase();
        const content = normalizeText(el.attrs.content ?? "");
        if (!content) continue;
        if (META_ATTR_NAMES.has(name)) {
          pushAttr(el, `meta[name="${cssAttrValue(name)}"]`,
            "text", "meta", "content", content);
        } else if (META_ATTR_PROPERTIES.has(property)) {
          pushAttr(el, `meta[property="${cssAttrValue(property)}"]`,
            "text", "meta", "content", content);
        }
      } else if (el.tag === "link") {
        const rel = (el.attrs.rel ?? "").toLowerCase().trim();
        const href = (el.attrs.href ?? "").trim();
        if (!LINK_ATTR_RELS.has(rel) || !href) continue;
        let selector = `link[rel="${cssAttrValue(rel)}"]`;
        if (el.attrs.hreflang) selector += `[hreflang="${cssAttrValue(el.attrs.hreflang)}"]`;
        if (el.attrs.sizes) selector += `[sizes="${cssAttrValue(el.attrs.sizes)}"]`;
        if (el.attrs.type) selector += `[type="${cssAttrValue(el.attrs.type)}"]`;
        pushAttr(el, selector,
          rel === "icon" || rel === "apple-touch-icon" ? "image" : "link",
          "meta", "href", href);
      }
    }
  }

  // Tělo: aria-label/title atribut, placeholder, option, pre/code,
  // audio/video src (+poster), href odkazu jen s obrázkem a vlastní
  // text kontejnerů. Skryté podstromy (hidden/aria-hidden) se
  // přeskakují celé; funkční hodnoty (value radio/checkbox/option)
  // se nikdy neberou.
  const handleSupplemental = (el) => {
    const section = supplementalSection(el);
    const ariaLabel = normalizeText(el.attrs["aria-label"] ?? "");
    if (ariaLabel) {
      pushAttr(el, `${selectorFor(el)}[aria-label]`,
        "text", section, "aria-label", ariaLabel);
    }
    const titleAttr = normalizeText(el.attrs.title ?? "");
    if (titleAttr) {
      pushAttr(el, `${selectorFor(el)}[title]`,
        "text", section, "title", titleAttr);
    }
    if ((el.tag === "input" || el.tag === "textarea") && el.attrs.placeholder) {
      const placeholder = normalizeText(el.attrs.placeholder);
      if (placeholder) {
        pushAttr(el, `${selectorFor(el)}[placeholder]`,
          "text", section, "placeholder", placeholder);
      }
    }
    // Viditelný popisek tlačítkového inputu; ostatní value je
    // funkční (radio/checkbox/text) a needituje se.
    if (el.tag === "input" &&
        ["submit", "button", "reset"].includes((el.attrs.type ?? "").toLowerCase()) &&
        normalizeText(el.attrs.value ?? "")) {
      pushAttr(el, `${selectorFor(el)}[value]`,
        "link", section, "value", normalizeText(el.attrs.value));
    }
    if (el.tag === "option") {
      const text = normalizeText(innerText(el));
      if (text) {
        pushSupplemental(el, selectorFor(el), "text", section,
          labelFor("text", "option", text), text);
      }
    }
    if (el.tag === "pre") {
      const text = rawText(el).replace(/^\n+/, "").replace(/\s+$/, "");
      if (normalizeText(text)) {
        pushSupplemental(el, selectorFor(el), "text", section,
          labelFor("text", "pre", text), text);
      }
    }
    if (el.tag === "code" && !ancestors(el).some((a) => a.tag === "pre")) {
      const text = normalizeText(innerText(el));
      if (text) {
        pushSupplemental(el, selectorFor(el), "text", section,
          labelFor("text", "code", text), text);
      }
    }
    if ((el.tag === "audio" || el.tag === "video") && el.attrs.src) {
      pushAttr(el, `${selectorFor(el)}[src]`,
        "link", section, "src", el.attrs.src.trim());
    }
    if (el.tag === "video" && el.attrs.poster) {
      pushAttr(el, `${selectorFor(el)}[poster]`,
        "image", section, "poster", el.attrs.poster.trim());
    }
    if (el.tag === "source" && el.attrs.src &&
        ["audio", "video"].includes(el.parent?.tag)) {
      pushAttr(el, `${selectorFor(el)}[src]`,
        "link", section, "src", el.attrs.src.trim());
    }
    // Odkaz jen s obrázkem (logo sponzora, náhled PDF) není
    // původní link blok (nemá text) — jeho href je attr blok.
    if (el.tag === "a" && el.attrs.href && !ariaLabel &&
        !normalizeText(innerText(el))) {
      pushAttr(el, `${selectorFor(el)}[href]`,
        "link", section, "href", el.attrs.href.trim());
    }
    // Vlastní text kontejneru mimo potomky-kandidáty (např. volný
    // text přímo ve footeru SK stránek). Uvnitř textového/odkazového
    // prvku je text pokrytý jeho blokem, tam se neduplikuje.
    if (OWN_TEXT_TAGS.has(el.tag) && !keptEls.has(el) &&
        (el.children ?? []).some((c) => c.tag !== "#text") &&
        !ancestors(el).some(
          (a) => TEXT_TAGS.has(a.tag) || a.tag === "a" || a.tag === "button")) {
      const own = ownText(el);
      if (/[\p{L}\p{N}]/u.test(own)) {
        pushSupplemental(el, selectorFor(el), "text", section,
          labelFor("text", `${el.tag} (vlastní text)`, own),
          { text: own, scope: "own" });
      }
    }
  };
  const visitSupplemental = (node, hiddenAncestor) => {
    for (const child of node.children ?? []) {
      if (child.tag === "#text") continue;
      const hidden = hiddenAncestor || isHidden(child);
      if (!hidden) handleSupplemental(child);
      if (SUPPLEMENTAL_NO_DESCEND.has(child.tag)) continue;
      if (child.tag === "svg") {
        // Z svg jen přístupný název: aria-label výše a <title>.
        if (!hidden) {
          for (const grand of child.children ?? []) {
            if (grand.tag !== "title" || isHidden(grand)) continue;
            const text = normalizeText(innerText(grand));
            if (text) {
              pushSupplemental(grand, selectorFor(grand), "text",
                supplementalSection(child), labelFor("text", "svg title", text), text);
            }
          }
        }
        continue;
      }
      visitSupplemental(child, hidden);
    }
  };
  visitSupplemental(body, false);
  return blocks;
}

/** Doplní occurrence a stabilní klíč page:lang:selector:occurrence. */
export function withKeys(blocks) {
  const seen = new Map();
  return blocks.map((b) => {
    const base = `${b.page}:${b.lang}:${b.selector}`;
    const occurrence = (seen.get(base) ?? 0) + 1;
    seen.set(base, occurrence);
    return { ...b, occurrence, key: `${base}:${occurrence}` };
  });
}

function listHtmlFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === "sk" || entry.name === "images" || entry.name === "audio") continue;
      out.push(...listHtmlFiles(join(dir, entry.name)));
    } else if (entry.name.endsWith(".html")) {
      out.push(join(dir, entry.name));
    }
  }
  return out.sort();
}

export function generateRegistry(srcDir) {
  const all = [];
  for (const [lang, dir] of [["cs", srcDir], ["sk", join(srcDir, "sk")]]) {
    if (!existsSync(dir)) continue;
    for (const file of listHtmlFiles(dir)) {
      const page = relative(dir, file).replace(/\.html$/, "").split("\\").join("/");
      const html = readFileSync(file, "utf8");
      all.push(...withKeys(extractBlocks(html, page, lang)));
    }
  }
  return all;
}

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const backendRoot = resolve(here, "..");
  const argAt = process.argv.indexOf("--src");
  const candidates = argAt !== -1
    ? [resolve(process.argv[argAt + 1])]
    : [
        resolve(backendRoot, "..", "maly-zachranar-prezentace"),
        resolve(backendRoot, "..", "prezentace"),
      ];
  const srcDir = candidates.find((c) => existsSync(join(c, "index.html")));
  if (!srcDir) {
    console.error(`Prezentace nenalezena (zkoušeno: ${candidates.join(", ")}).`);
    process.exit(1);
  }
  const blocks = generateRegistry(srcDir);
  const byLang = {};
  const byKind = {};
  const pages = new Set();
  for (const b of blocks) {
    byLang[b.lang] = (byLang[b.lang] ?? 0) + 1;
    byKind[b.kind] = (byKind[b.kind] ?? 0) + 1;
    pages.add(`${b.lang}:${b.page}`);
  }
  const out = join(backendRoot, "server", "webBlocksRegistry.mjs");
  const header = `/**
 * Registr editovatelných bloků webu — GENEROVÁNO, needitovat ručně.
 * Zdroj: statické HTML prezentace (CZ + SK vč. tisk/), generuje
 * scripts/generate-web-blocks.mjs. Seed do DB je idempotentní
 * (INSERT OR IGNORE podle klíče), takže přegenerování po změně
 * HTML přidá nové bloky; změněný výchozí text existujícího klíče
 * se sám nepřepíše (viz server/webBlocks.mjs).
 * Bloků: ${blocks.length} (stránek vč. jazyků: ${pages.size}).
 */
export const WEB_BLOCK_REGISTRY = `;
  writeFileSync(out, `${header}${JSON.stringify(blocks, null, 1)};\n`, "utf8");
  console.log(`Zdroj: ${srcDir}`);
  console.log(`Bloků: ${blocks.length}, stránek (lang:page): ${pages.size}`);
  console.log(`Podle jazyka: ${JSON.stringify(byLang)}`);
  console.log(`Podle druhu: ${JSON.stringify(byKind)}`);
  console.log(`Zapsáno: ${out}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
