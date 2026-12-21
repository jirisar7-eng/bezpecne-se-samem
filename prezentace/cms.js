// Bezpečně se Samem — klient editovatelnosti prezentačního webu (CMS).
//
// Po načtení stránky zjistí jazyk a stránku z cesty, stáhne publikované
// hodnoty z /api/web-blocks?lang=<cs|sk>&page=<stránka> a aplikuje je
// na statický obsah. Když API chybí, vrátí chybu nebo neplatná data,
// statický obsah zůstává beze změny (žádná chyba se návštěvníkovi neukazuje).
//
// Jazyk a stránka z cesty (stránka bez přípony, jako v registru):
//   /                      -> lang=cs, page=index
//   /kontakt.html          -> lang=cs, page=kontakt
//   /tisk/sam-….html       -> lang=cs, page=tisk/sam-…
//   /sk/                   -> lang=sk, page=index
//   /sk/kontakt.html       -> lang=sk, page=kontakt
//   /sk/tisk/sam-….html    -> lang=sk, page=tisk/sam-…
//
// Očekávaná odpověď API ({ blocks: [...] } nebo přímo pole bloků).
// Tvar hodnoty určuje "shape" (text|link|image|attr|ownText);
// "kind" (nav/footer/legal…) je jen kontext a tvar nikdy neurčuje,
// takže odkaz/obrázek v navigaci, patičce i na právní stránce se
// aplikuje jako odkaz/obrázek, ne jako text. "occurrence" je
// 1-based: první shoda selektoru má occurrence 1.
//   [
//     { "selector": "h1", "occurrence": 1, "shape": "text",
//       "kind": "text", "value": "Nový nadpis" },
//     { "selector": "nav a", "occurrence": 1, "shape": "link",
//       "kind": "nav", "value": { "text": "Úvod", "href": "/index.html" } },
//     { "selector": ".hero img", "occurrence": 1, "shape": "image",
//       "kind": "image", "value": { "src": "images/novy.webp", "alt": "Popis" } },
//     { "selector": "input#jmeno[placeholder]", "occurrence": 1,
//       "shape": "attr", "kind": "text",
//       "value": { "attr": "placeholder", "value": "Např. Jana" } },
//     { "selector": "body > footer.footer", "occurrence": 1,
//       "shape": "ownText", "kind": "footer",
//       "value": { "text": "Volný text patičky", "scope": "own" } }
//   ]
// Hodnoty smí být i přímo na bloku (text/href/src/attr…) a blok smí
// nést "status": "published" (jiný stav, např. "draft", se neaplikuje).
// Meta title/description jsou samostatné textové bloky (title,
// meta[name="description"]); og:/twitter: meta mají vlastní attr
// bloky a z title/description se už automaticky nepřepisují.
//
// Odpověď smí nést i publikovaný layout stránky:
//   { "blocks": [...],
//     "layout": { "version": 1, "items": [
//       { "type": "block", "key": "…", "selector": "…", "occurrence": 1 },
//       { "type": "custom", "id": "…", "component": "heading",
//         "props": { "text": "…", "level": 2 } }
//     ] } }
// Block položka smí nést jen "key" — selektor se pak najde podle
// key v blocks[]; když tam blok není, položka se přeskočí a prvek
// zůstává na místě. Custom komponenty: heading{text,level},
// text{text}, button{text,href}, image{src,alt}, card{title,text},
// divider{}, spacer{size}. Custom prvek se vloží za předchozí
// položku layoutu, jejíž prvek jde najít, jinak na začátek <main>,
// jinak před <footer>, jinak na konec <body>. Existující prvky se
// přeskládají jen mezi sourozenci se stejným rodičem; meta/nav/
// footer/script/form apod. se nikdy nepřesouvají.
//
// Bezpečnost: data z API se nikdy nevkládají přes innerHTML — jen
// textové uzly a atributy z whitelistu. Text/odkaz zachovává vnořené
// prvky (obrázky, ikony, odkazy, inputy): mění se jen textové uzly.
// href/src se přijímají jen jako http, https, relativní cesta
// (u odkazu navíc mailto:/tel:, u obrázku/ikony data:image/…);
// javascript:, data:text/html, protokolově relativní //… apod.
// se odmítnou. Script/style/form a funkční hodnoty se nemění nikdy.
(function () {
  "use strict";

  var API_PATH = "/api/web-blocks";
  var FETCH_TIMEOUT_MS = 5000;
  // Prvky, jejichž obsah/atributy se z CMS nikdy nemění.
  var FORBIDDEN_TAGS = {
    SCRIPT: true, STYLE: true, IFRAME: true, OBJECT: true, EMBED: true,
    BASE: true, FORM: true, NOSCRIPT: true, TEMPLATE: true
  };
  // Textový tvar na těchto prvcích nedává smysl (mají attr bloky).
  var NO_TEXT_TAGS = {
    INPUT: true, TEXTAREA: true, SELECT: true, LINK: true, META: true,
    IMG: true, AUDIO: true, VIDEO: true, SOURCE: true, BR: true, HR: true
  };
  var LINK_REL_WHITELIST = {
    icon: true, "apple-touch-icon": true, manifest: true,
    canonical: true, alternate: true
  };
  var PUBLISHED_STATES = {
    published: true, active: true, live: true, public: true
  };

  function isPlainObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function asString(value) {
    return typeof value === "string" ? value : null;
  }

  // První řetězcová hodnota z uvedených klíčů (blok, případně vnořené value).
  function pickString(block, value, keys) {
    for (var i = 0; i < keys.length; i++) {
      var fromBlock = asString(block[keys[i]]);
      if (fromBlock !== null) return fromBlock;
      if (value) {
        var fromValue = asString(value[keys[i]]);
        if (fromValue !== null) return fromValue;
      }
    }
    return null;
  }

  function pageFromPath(pathname) {
    var segments = String(pathname || "/")
      .split("/")
      .filter(function (segment) { return segment !== ""; })
      .map(function (segment) {
        try { return decodeURIComponent(segment); } catch (e) { return segment; }
      });

    // Slovensko je pod /sk/…; "sk" hledáme jen těsně před stránkou
    // (sk/stranka.html, sk/tisk/stranka.html), aby fungoval i případný
    // prefix cesty. Samotné /sk/ je slovenská domovská stránka.
    var lang = "cs";
    var skIndex = -1;
    if (segments.length === 1 && segments[0] === "sk") {
      skIndex = 0;
    } else if (segments.length >= 2 && segments[segments.length - 2] === "sk") {
      skIndex = segments.length - 2;
    } else if (segments.length >= 3 &&
               segments[segments.length - 3] === "sk" &&
               segments[segments.length - 2] === "tisk") {
      skIndex = segments.length - 3;
    }
    if (skIndex !== -1) {
      lang = "sk";
      segments = segments.slice(skIndex + 1);
    } else if (segments.length >= 2 && segments[segments.length - 2] === "tisk") {
      // Český tiskový list: stránka je tisk/…, případný prefix cesty zahoď.
      segments = segments.slice(segments.length - 2);
    } else if (segments.length > 1) {
      // Běžná stránka je soubor v kořenu (resp. v /sk/); prefix zahoď.
      segments = segments.slice(segments.length - 1);
    }

    var page = segments.join("/").replace(/\.html?$/i, "");
    if (page === "") page = "index";
    return { lang: lang, page: page };
  }

  // Jen http/https nebo relativní cesta (volitelně mailto:/tel:
  // u odkazu a data:image u obrázku/ikony). Vrací hodnotu, nebo null.
  function safeUrl(raw, allowDataImage, allowMailTel) {
    if (typeof raw !== "string") return null;
    var url = raw.trim();
    if (url === "") return null;
    // Řídicí znaky a zpětná lomítka umí prohlížeč přepsat na jinou URL.
    if (/[\u0000-\u0020\u007f\\]/.test(url)) return null;
    if (allowDataImage &&
        /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(url)) {
      return url;
    }
    // Protokolově relativní //host/… není relativní cesta na tomto webu.
    if (url.indexOf("//") === 0) return null;
    var scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url);
    if (scheme) {
      var name = scheme[1].toLowerCase();
      if (name === "http" || name === "https") return url;
      if (allowMailTel && (name === "mailto" || name === "tel")) return url;
      return null;
    }
    return url; // relativní: stranka.html, ./…, ../…, /…, #…, ?…
  }

  function isPublished(block) {
    if (block.published === false || block.is_published === false ||
        block.is_published === 0) {
      return false;
    }
    var state = asString(block.status) || asString(block.state);
    if (state !== null && state.trim() !== "") {
      return PUBLISHED_STATES[state.trim().toLowerCase()] === true;
    }
    return true;
  }

  // Tvar hodnoty: shape z API je autoritativní. Bez něj se odvodí
  // z type, jinak z přítomných hodnot — kind nav/footer/legal
  // tvar neurčuje nikdy (odkaz v navigaci není text).
  function blockShape(block, value) {
    var shape = (asString(block.shape) || (value && asString(value.shape)) || "")
      .trim();
    if (shape === "text" || shape === "link" || shape === "image" ||
        shape === "attr" || shape === "ownText") return shape;
    var raw = (asString(block.type) || "").trim().toLowerCase();
    if (raw === "text" || raw === "txt" || raw === "heading" ||
        raw === "paragraph") return "text";
    if (raw === "link" || raw === "anchor" || raw === "a") return "link";
    if (raw === "image" || raw === "img" || raw === "picture") return "image";
    if (raw === "attr" || raw === "attribute") return "attr";
    if (raw === "owntext" || raw === "own-text") return "ownText";
    if (raw === "meta" || raw === "seo" || raw === "meta_title" ||
        raw === "meta_description") return raw === "meta" || raw === "seo"
        ? "meta" : raw;
    if (value && value.scope === "own") return "ownText";
    if (pickString(block, value, ["attr"]) !== null) return "attr";
    if (pickString(block, value, ["href", "link_url"]) !== null) return "link";
    if (pickString(block, value, ["src", "image_url", "image"]) !== null) {
      return "image";
    }
    if (pickString(block, value, ["title", "description", "meta_description"]) !== null &&
        !asString(block.selector)) {
      return "meta";
    }
    return "text";
  }

  function resolveElement(block) {
    var selector = asString(block.selector);
    if (selector === null || selector.trim() === "") return null;
    var occurrence = block.occurrence;
    if (occurrence === undefined || occurrence === null) occurrence = 1;
    occurrence = Number(occurrence);
    if (!Number.isInteger(occurrence) || occurrence < 0) return null;
    var matches;
    try {
      matches = document.querySelectorAll(selector);
    } catch (e) {
      return null; // neplatný selektor: blok přeskoč, stránku nerozbij
    }
    // Occurrence je 1-based (registr); 0 je legacy zápis první shody.
    var index = occurrence === 0 ? 0 : occurrence - 1;
    return matches[index] || null;
  }

  // ── Text bez ničení vnořených prvků ─────────────────────────
  function isSkippedSubtree(el) {
    if (FORBIDDEN_TAGS[el.tagName] || el.tagName === "SVG") return true;
    if (typeof el.getAttribute === "function") {
      if (el.getAttribute("aria-hidden") === "true") return true;
      if (el.getAttribute("hidden") !== null) return true;
    }
    return false;
  }

  function collectTextNodes(el, ownOnly) {
    var nodes = [];
    function visit(node, isRoot) {
      var children = node.childNodes;
      if (!children) return;
      for (var i = 0; i < children.length; i++) {
        var child = children[i];
        if (child.nodeType === 3) {
          if (String(child.nodeValue || "").trim() !== "") nodes.push(child);
        } else if (child.nodeType === 1 && !ownOnly && !isSkippedSubtree(child)) {
          visit(child, false);
        }
      }
    }
    visit(el, true);
    return nodes;
  }

  function normalizeWs(text) {
    return String(text).replace(/\s+/g, " ").trim();
  }

  function withOriginalWs(node, text) {
    if (text === "") return "";
    var old = String(node.nodeValue || "");
    var lead = /^\s/.test(old) && !/^\s/.test(text) ? " " : "";
    var trail = /\s$/.test(old) && !/\s$/.test(text) ? " " : "";
    return lead + text + trail;
  }

  /**
   * Nastaví text prvku jen přes textové uzly; vnořené prvky
   * (img, ikony, odkazy, inputy, strong…) zůstanou. Nezměněné
   * segmenty se poznají v novém textu a zůstanou ve svých uzlech
   * (formátování i odkazy se zachovají), změněný segment dostane
   * nový text mezi sousedními nezměněnými. Při úplném přepsání
   * jde celý text do prvního přímého (jinak prvního) textového
   * uzlu a ostatní textové uzly se vyprázdní — prvky zůstávají.
   * ownOnly mění jen přímé textové uzly kontejneru.
   */
  function setElementText(el, newText, ownOnly) {
    if (!el.childNodes || el.childNodes.length === 0) {
      el.textContent = newText;
      return;
    }
    var nodes = collectTextNodes(el, ownOnly);
    if (nodes.length === 0) {
      if (!ownOnly && typeof el.getAttribute === "function" &&
          el.getAttribute("aria-label") !== null) {
        el.setAttribute("aria-label", newText);
      } else if (typeof document.createTextNode === "function" &&
                 typeof el.appendChild === "function") {
        el.appendChild(document.createTextNode(newText));
      } else {
        el.textContent = newText;
      }
      return;
    }
    if (nodes.length === 1) {
      nodes[0].nodeValue = ownOnly
        ? withOriginalWs(nodes[0], newText)
        : newText;
      return;
    }
    var segments = nodes.map(function (n) { return normalizeWs(n.nodeValue); });
    var normNew = normalizeWs(newText);
    var parts = segments.map(function () { return null; });
    var pos = 0;
    var found = 0;
    for (var i = 0; i < segments.length; i++) {
      var idx = normNew.indexOf(segments[i], pos);
      if (idx === -1) continue; // změněný segment
      var gap = normNew.slice(pos, idx).trim();
      if (gap !== "") {
        // Text před nalezeným segmentem patří změněnému segmentu
        // před ním; bez něj je to vložka za předchozí segment.
        var target = -1;
        for (var j = i - 1; j >= 0; j--) {
          if (parts[j] === null) { target = j; break; }
        }
        if (target !== -1) parts[target] = gap;
        else if (i > 0) parts[i - 1] += " " + gap;
        else parts[i] = gap;
      }
      parts[i] = parts[i] === null ? segments[i] : parts[i] + " " + segments[i];
      pos = idx + segments[i].length;
      found++;
    }
    var tail = normNew.slice(pos).trim();
    if (tail !== "") {
      var tailTarget = -1;
      for (var k = segments.length - 1; k >= 0; k--) {
        if (parts[k] === null) { tailTarget = k; }
        else break;
      }
      if (tailTarget !== -1 && found > 0) parts[tailTarget] = tail;
      else if (found > 0) parts[segments.length - 1] += " " + tail;
    }
    if (found === 0) {
      // Úplné přepsání: nosič je první přímý textový uzel, jinak
      // první uzel mimo vnořený odkaz/tlačítko, jinak první uzel.
      var carrier = null;
      for (var a = 0; a < nodes.length && !carrier; a++) {
        if (nodes[a].parentNode === el) carrier = nodes[a];
      }
      for (var b = 0; b < nodes.length && !carrier; b++) {
        var parent = nodes[b].parentNode;
        var insideLink = false;
        while (parent && parent !== el) {
          if (parent.tagName === "A" || parent.tagName === "BUTTON") {
            insideLink = true;
            break;
          }
          parent = parent.parentNode;
        }
        if (!insideLink) carrier = nodes[b];
      }
      carrier = carrier || nodes[0];
      nodes.forEach(function (node) {
        node.nodeValue = node === carrier
          ? withOriginalWs(node, newText)
          : "";
      });
      return;
    }
    nodes.forEach(function (node, index) {
      node.nodeValue = withOriginalWs(node, parts[index] || "");
    });
  }

  // ── Atributové bloky ────────────────────────────────────────
  function applyAttr(el, block, value) {
    var attr = (pickString(block, value, ["attr"]) || "").trim().toLowerCase();
    var raw = pickString(block, value, ["value", "text", "content"]) ||
      (typeof block.value === "string" ? block.value : null);
    if (!attr || raw === null) return;
    var tag = el.tagName;

    if (attr === "placeholder") {
      if (tag !== "INPUT" && tag !== "TEXTAREA") return;
    } else if (attr === "content") {
      if (tag !== "META") return;
    } else if (attr === "href") {
      if (tag === "LINK") {
        var rel = (el.getAttribute("rel") || "").toLowerCase().trim();
        if (!LINK_REL_WHITELIST[rel]) return; // stylesheet nikdy
      } else if (tag !== "A") return;
    } else if (attr === "src") {
      if (tag !== "AUDIO" && tag !== "VIDEO" && tag !== "SOURCE" &&
          tag !== "IMG") return;
    } else if (attr === "poster") {
      if (tag !== "VIDEO") return;
    } else if (attr === "alt") {
      if (tag !== "IMG") return;
    } else if (attr === "value") {
      // Jen viditelný popisek tlačítkového inputu, nikdy funkční
      // hodnota (radio/checkbox/text/hidden).
      var type = (el.getAttribute("type") || "").toLowerCase();
      if (tag !== "INPUT" ||
          (type !== "submit" && type !== "button" && type !== "reset")) return;
    } else if (attr === "aria-label" || attr === "title") {
      if (tag === "META" || tag === "LINK" || tag === "TITLE") return;
    } else {
      return; // atribut mimo whitelist (data-*, class, style…)
    }

    if (attr === "href" || attr === "src" || attr === "poster") {
      var allowDataImage = tag === "IMG" ||
        (tag === "LINK" &&
          ((el.getAttribute("rel") || "").toLowerCase().indexOf("icon") !== -1));
      var url = safeUrl(raw, allowDataImage, tag === "A");
      if (url === null) return;
      el.setAttribute(attr, url);
      if (tag === "A" && el.getAttribute("target") === "_blank") {
        el.setAttribute("rel", "noopener noreferrer");
      }
      return;
    }
    if (attr !== "alt" && raw.trim() === "") return;
    if (/<\s*\/?\s*[a-z!]/i.test(raw)) return; // prostý text, ne HTML
    if (attr === "content" && /^[a-z][a-z0-9+.-]*:/i.test(raw.trim()) &&
        !/^https?:/i.test(raw.trim())) return;
    el.setAttribute(attr, raw);
  }

  function applyMeta(block, value, shape) {
    var text = pickString(block, value, ["text", "content"]) ||
      (typeof block.value === "string" ? block.value : null);
    var title = pickString(block, value, ["title", "meta_title"]);
    var description = pickString(block, value,
      ["description", "meta_description"]);
    if (shape === "meta_title" && title === null) title = text;
    if (shape === "meta_description" && description === null) {
      description = text;
    }
    if (title === null && description === null && text !== null) {
      var el = resolveElement(block);
      if (el && el.tagName === "TITLE") title = text;
      else if (el && el.tagName === "META") {
        el.setAttribute("content", text);
        return;
      } else if ((asString(block.selector) || "").indexOf("description") !== -1) {
        description = text;
      } else if ((asString(block.selector) || "").indexOf("title") !== -1) {
        title = text;
      }
    }
    // Jen title a meta description; og:/twitter: mají vlastní bloky.
    if (title !== null && title.trim() !== "") document.title = title;
    if (description !== null && description.trim() !== "") {
      var meta = document.querySelector('meta[name="description"]');
      if (meta) meta.setAttribute("content", description);
    }
  }

  function applyBlock(block) {
    if (!isPlainObject(block) || !isPublished(block)) return;
    var value = isPlainObject(block.value) ? block.value : null;
    var shape = blockShape(block, value);

    if (shape === "meta" || shape === "meta_title" ||
        shape === "meta_description") {
      applyMeta(block, value, shape);
      return;
    }

    var el = resolveElement(block);
    if (!el || FORBIDDEN_TAGS[el.tagName]) return;

    var text = pickString(block, value, ["text", "content", "label"]) ||
      (typeof block.value === "string" ? block.value : null);

    if (shape === "attr") {
      applyAttr(el, block, value);
      return;
    }

    // <title> v hlavičce patří do document.title, svg <title>
    // je přístupný název obrázku a mění se jako text.
    if (el.tagName === "TITLE") {
      var parentTag = el.parentNode && el.parentNode.tagName;
      if (parentTag === "HEAD" || !parentTag) {
        if (text !== null && text.trim() !== "") document.title = text;
      } else if (text !== null && text.trim() !== "") {
        setElementText(el, text, false);
      }
      return;
    }
    if (el.tagName === "META") {
      if (text !== null && text.trim() !== "" &&
          !/<\s*\/?\s*[a-z!]/i.test(text)) {
        el.setAttribute("content", text);
      }
      return;
    }

    if (shape === "text" || shape === "ownText") {
      if (NO_TEXT_TAGS[el.tagName]) return;
      if (text !== null && text.trim() !== "") {
        setElementText(el, text, shape === "ownText");
      }
      return;
    }

    if (shape === "link") {
      var anchor = el.tagName === "A" || el.tagName === "BUTTON"
        ? el
        : (typeof el.querySelector === "function"
            ? el.querySelector("a") || el
            : el);
      if (FORBIDDEN_TAGS[anchor.tagName] || NO_TEXT_TAGS[anchor.tagName]) return;
      if (anchor.tagName === "A") {
        var href = safeUrl(
          pickString(block, value, ["href", "url", "link_url"]), false, true);
        if (href !== null) {
          anchor.setAttribute("href", href);
          if (anchor.getAttribute("target") === "_blank") {
            anchor.setAttribute("rel", "noopener noreferrer");
          }
        }
      }
      if (text !== null && text.trim() !== "") {
        setElementText(anchor, text, false);
      }
      return;
    }

    if (shape === "image") {
      var img = el.tagName === "IMG"
        ? el
        : (typeof el.querySelector === "function" ? el.querySelector("img") : null);
      if (!img) return;
      var src = safeUrl(
        pickString(block, value, ["src", "image_url", "image", "url"]), true);
      if (src !== null) {
        // srcset/<picture> by jinak prohlížeči vnutily původní obrázek.
        img.removeAttribute("srcset");
        var picture = img.closest ? img.closest("picture") : null;
        if (picture) {
          var sources = picture.querySelectorAll("source");
          for (var i = 0; i < sources.length; i++) {
            sources[i].removeAttribute("srcset");
          }
        }
        img.setAttribute("src", src);
      }
      var alt = pickString(block, value, ["alt", "alt_text"]);
      if (alt !== null) img.setAttribute("alt", alt);
    }
  }

  // ── Publikovaný layout (pořadí bloků + custom prvky) ───────
  // Prvky, které se layoutem nikdy nepřesouvají (navíc k
  // FORBIDDEN_TAGS a NO_TEXT_TAGS výše).
  var NO_MOVE_TAGS = {
    HTML: true, HEAD: true, BODY: true, MAIN: true, NAV: true,
    HEADER: true, FOOTER: true, FORM: true, META: true, LINK: true,
    TITLE: true, BASE: true, TABLE: true, THEAD: true, TBODY: true,
    TFOOT: true, TR: true, TD: true, TH: true, CAPTION: true,
    COLGROUP: true, COL: true, OPTION: true, OPTGROUP: true
  };
  // Rodiče, uvnitř kterých se pořadí dětí nemění (navigace,
  // patička, formulář, tabulka, hlavička dokumentu…).
  var NO_MOVE_PARENT_TAGS = {
    HTML: true, HEAD: true, NAV: true, HEADER: true, FOOTER: true,
    FORM: true, TABLE: true, THEAD: true, TBODY: true, TFOOT: true,
    TR: true, SELECT: true, DATALIST: true
  };
  // Prvek uvnitř těchto předků se nepřesouvá, i když sám vypadá
  // jako běžný obsah (odkaz v navigaci, text v patičce…).
  var NO_MOVE_ANCESTOR_TAGS = {
    HEAD: true, NAV: true, HEADER: true, FOOTER: true, FORM: true,
    A: true, BUTTON: true, LABEL: true
  };
  // Prvek obsahující funkční/landmark potomky se nepřesouvá:
  // přesun by nepřímo stěhoval formulář, navigaci, iframe apod.
  var NO_MOVE_DESCENDANT_TAGS = {
    SCRIPT: true, STYLE: true, IFRAME: true, OBJECT: true,
    EMBED: true, FORM: true, NAV: true, HEADER: true, FOOTER: true,
    MAIN: true, INPUT: true, TEXTAREA: true, SELECT: true,
    VIDEO: true, AUDIO: true, TEMPLATE: true, NOSCRIPT: true
  };
  // Za tyto prvky se custom prvek nevkládá (hlavička dokumentu,
  // neviditelné/funkční prvky); anchor se pak hledá dál zpět.
  var NO_ANCHOR_TAGS = {
    HTML: true, HEAD: true, META: true, LINK: true, TITLE: true,
    BASE: true, SCRIPT: true, STYLE: true, NOSCRIPT: true,
    TEMPLATE: true, IFRAME: true, OBJECT: true, EMBED: true
  };
  var CUSTOM_COMPONENTS = {
    heading: true, text: true, button: true, image: true,
    card: true, divider: true, spacer: true
  };

  function extractLayout(data) {
    if (!isPlainObject(data) || !isPlainObject(data.layout)) return null;
    var layout = data.layout;
    if (layout.version !== undefined && layout.version !== null &&
        Number(layout.version) !== 1) return null;
    if (!Array.isArray(layout.items)) return null;
    return layout;
  }

  function blocksByKey(blocks) {
    var map = {};
    (blocks || []).forEach(function (block) {
      if (!isPlainObject(block) || !isPublished(block)) return;
      var key = asString(block.key);
      if (key === null && typeof block.key === "number") key = String(block.key);
      if (key === null || key === "") {
        key = asString(block.id);
        if (key === null && typeof block.id === "number") key = String(block.id);
      }
      if (key !== null && key !== "" && !(key in map)) map[key] = block;
    });
    return map;
  }

  // Block položka layoutu: selektor buď nese sama, nebo se najde
  // podle key v blocks[]. Bez obojího se položka přeskočí a
  // existující prvek zůstává na místě.
  function resolveLayoutBlock(item, byKey) {
    var key = asString(item.key);
    if (key === null && typeof item.key === "number") key = String(item.key);
    var block = key !== null && key !== "" ? byKey[key] || null : null;
    var selector = asString(item.selector);
    if (selector === null || selector.trim() === "") {
      if (!block) return null;
      selector = asString(block.selector);
    }
    var occurrence = item.occurrence;
    if ((occurrence === undefined || occurrence === null) && block) {
      occurrence = block.occurrence;
    }
    return resolveElement({ selector: selector, occurrence: occurrence });
  }

  function tagOf(el) {
    return el && el.tagName ? String(el.tagName).toUpperCase() : "";
  }

  function hasNoMoveDescendant(el) {
    var children = el.childNodes || [];
    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      if (child.nodeType !== 1) continue;
      if (NO_MOVE_DESCENDANT_TAGS[tagOf(child)]) return true;
      if (hasNoMoveDescendant(child)) return true;
    }
    return false;
  }

  // Přesunout smí jen běžný obsahový prvek mezi sourozenci mimo
  // navigaci/patičku/formulář; při jakékoli pochybnosti nech být.
  function isMovable(el) {
    if (!el || !el.parentNode || !el.tagName) return false;
    var tag = tagOf(el);
    if (FORBIDDEN_TAGS[tag] || NO_TEXT_TAGS[tag] ||
        NO_MOVE_TAGS[tag]) return false;
    var parent = el.parentNode;
    if (!parent.tagName || NO_MOVE_PARENT_TAGS[tagOf(parent)]) return false;
    var ancestor = parent;
    while (ancestor && ancestor.tagName) {
      if (NO_MOVE_ANCESTOR_TAGS[tagOf(ancestor)]) return false;
      ancestor = ancestor.parentNode;
    }
    return !hasNoMoveDescendant(el);
  }

  function isAnchorable(el) {
    if (!el || !el.parentNode || !el.tagName) return false;
    if (NO_ANCHOR_TAGS[tagOf(el)]) return false;
    var parentTag = tagOf(el.parentNode);
    return parentTag !== "HEAD" && parentTag !== "HTML";
  }

  // Přeskládá jednu skupinu sourozenců (stejný rodič) do pořadí
  // layoutu. Prvky si jen vymění své dosavadní pozice (sloty) —
  // sourozenci mimo layout zůstávají přesně na místě, skupina se
  // nestěhuje na konec rodiče a nic se nepřesouvá k jinému rodiči.
  function reorderSiblingGroup(parent, desired) {
    var siblings = Array.prototype.slice.call(parent.childNodes || []);
    var current = desired.slice().sort(function (a, b) {
      return siblings.indexOf(a) - siblings.indexOf(b);
    });
    var same = current.every(function (el, i) { return el === desired[i]; });
    if (same) return;
    if (typeof document.createTextNode !== "function") return;
    // Zástupné textové uzly drží sloty, než se prvky vymění.
    var placeholders = current.map(function (el) {
      var placeholder = document.createTextNode("");
      parent.insertBefore(placeholder, el);
      return placeholder;
    });
    desired.forEach(function (el, i) {
      parent.insertBefore(el, placeholders[i]);
      if (placeholders[i].parentNode === parent &&
          typeof parent.removeChild === "function") {
        parent.removeChild(placeholders[i]);
      }
    });
  }

  function reorderLayoutBlocks(entries) {
    var groups = [];
    entries.forEach(function (entry) {
      if (entry.type !== "block" || !entry.element) return;
      if (!isMovable(entry.element)) return;
      var parent = entry.element.parentNode;
      var group = null;
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].parent === parent) { group = groups[i]; break; }
      }
      if (!group) {
        group = { parent: parent, desired: [] };
        groups.push(group);
      }
      group.desired.push(entry.element);
    });
    groups.forEach(function (group) {
      if (group.desired.length < 2) return;
      // Vadná skupina nesmí zastavit zbytek layoutu.
      try { reorderSiblingGroup(group.parent, group.desired); } catch (e) {}
    });
  }

  function customText(props, key) {
    var text = asString(props[key]);
    return text !== null && text.trim() !== "" ? text : null;
  }

  function spacerHeight(size) {
    if (typeof size === "number" && isFinite(size)) {
      return Math.min(240, Math.max(0, size)) + "px";
    }
    var raw = (asString(size) || "").trim().toLowerCase();
    if (raw === "small" || raw === "s") return "1rem";
    if (raw === "medium" || raw === "m") return "2rem";
    if (raw === "large" || raw === "l") return "4rem";
    var match = /^(\d+(?:\.\d+)?)(px|rem|em)?$/.exec(raw);
    if (!match) return "2rem";
    var value = parseFloat(match[1]);
    var unit = match[2] || "px";
    var max = unit === "px" ? 240 : 20;
    return Math.min(max, value) + unit;
  }

  function styleCustom(el, styles) {
    if (!el.style) return;
    Object.keys(styles).forEach(function (name) {
      try { el.style[name] = styles[name]; } catch (e) {}
    });
  }

  // Custom prvek jen přes createElement/textContent a bezpečné
  // URL (safeUrl jako u bloků). Nebezpečná URL obrázku prvek
  // zruší, u tlačítka zůstane jen neklikací popisek bez href.
  function createCustomElement(item) {
    var component = (asString(item.component) || "").trim().toLowerCase();
    if (!CUSTOM_COMPONENTS[component]) return null;
    if (typeof document.createElement !== "function") return null;
    var props = isPlainObject(item.props) ? item.props : {};
    var el = null;

    if (component === "heading") {
      var headingText = customText(props, "text");
      if (headingText === null) return null;
      var level = parseInt(String(props.level || "").replace(/^h/i, ""), 10);
      if (!isFinite(level)) level = 2;
      level = Math.min(6, Math.max(1, level));
      el = document.createElement("h" + level);
      el.textContent = headingText;
    } else if (component === "text") {
      var text = customText(props, "text");
      if (text === null) return null;
      el = document.createElement("p");
      el.textContent = text;
      styleCustom(el, { whiteSpace: "pre-line" });
    } else if (component === "button") {
      var label = customText(props, "text");
      if (label === null) return null;
      var href = safeUrl(asString(props.href), false, true);
      el = document.createElement(href !== null ? "a" : "span");
      if (href !== null) el.setAttribute("href", href);
      el.textContent = label;
      styleCustom(el, {
        display: "inline-block", padding: "0.6em 1.2em",
        border: "2px solid currentColor", borderRadius: "0.5em",
        color: "inherit", fontWeight: "600", textDecoration: "none"
      });
    } else if (component === "image") {
      var src = safeUrl(asString(props.src), true, false);
      if (src === null) return null;
      el = document.createElement("img");
      el.setAttribute("src", src);
      el.setAttribute("alt", asString(props.alt) || "");
      el.setAttribute("loading", "lazy");
      styleCustom(el, { display: "block", maxWidth: "100%", height: "auto" });
    } else if (component === "card") {
      var title = customText(props, "title");
      var cardText = customText(props, "text");
      if (title === null && cardText === null) return null;
      el = document.createElement("div");
      if (title !== null) {
        var cardTitle = document.createElement("h3");
        cardTitle.textContent = title;
        el.appendChild(cardTitle);
      }
      if (cardText !== null) {
        var cardBody = document.createElement("p");
        cardBody.textContent = cardText;
        el.appendChild(cardBody);
      }
      styleCustom(el, {
        border: "1px solid rgba(127, 127, 127, 0.45)",
        borderRadius: "0.75em", padding: "1em", margin: "1em 0"
      });
    } else if (component === "divider") {
      el = document.createElement("hr");
      styleCustom(el, {
        border: "none",
        borderTop: "1px solid rgba(127, 127, 127, 0.45)",
        margin: "1.5em 0"
      });
    } else if (component === "spacer") {
      el = document.createElement("div");
      el.setAttribute("aria-hidden", "true");
      styleCustom(el, { height: spacerHeight(props.size) });
    }
    if (!el) return null;

    el.className = "cms-custom cms-custom-" + component;
    var id = asString(item.id);
    if (id === null && typeof item.id === "number") id = String(item.id);
    if (id !== null && id.trim() !== "" && id.length <= 128 &&
        !/[\u0000-\u001f\u007f]/.test(id)) {
      el.setAttribute("data-cms-custom-id", id);
    }
    return el;
  }

  function findCustomById(id) {
    if (!document.body) return null;
    var found = null;
    (function visit(node) {
      var children = node.childNodes || [];
      for (var i = 0; i < children.length && !found; i++) {
        var child = children[i];
        if (child.nodeType !== 1) continue;
        if (typeof child.getAttribute === "function" &&
            child.getAttribute("data-cms-custom-id") === id) {
          found = child;
        } else {
          visit(child);
        }
      }
    })(document.body);
    return found;
  }

  // Za anchor (předchozí položka layoutu), jinak začátek main,
  // jinak před footer, jinak konec body.
  function insertCustomElement(el, anchor) {
    if (isAnchorable(anchor)) {
      anchor.parentNode.insertBefore(el, anchor.nextSibling || null);
      return true;
    }
    var main = typeof document.querySelector === "function"
      ? document.querySelector("main") : null;
    if (main && typeof main.insertBefore === "function") {
      main.insertBefore(el, main.firstChild || null);
      return true;
    }
    var footer = typeof document.querySelector === "function"
      ? document.querySelector("footer") : null;
    if (footer && footer.parentNode &&
        typeof footer.parentNode.insertBefore === "function") {
      footer.parentNode.insertBefore(el, footer);
      return true;
    }
    if (document.body && typeof document.body.appendChild === "function") {
      document.body.appendChild(el);
      return true;
    }
    return false;
  }

  function applyLayout(layout, blocks) {
    if (!layout || !Array.isArray(layout.items)) return;
    var byKey = blocksByKey(blocks);
    var entries = [];
    var seenElements = [];
    layout.items.forEach(function (item) {
      if (!isPlainObject(item)) return;
      var type = (asString(item.type) || "").trim().toLowerCase();
      if (type === "block") {
        var element = null;
        try { element = resolveLayoutBlock(item, byKey); } catch (e) {}
        // Stejný prvek dvakrát v layoutu: platí první výskyt.
        if (element && seenElements.indexOf(element) !== -1) element = null;
        if (element) seenElements.push(element);
        entries.push({ type: "block", item: item, element: element });
      } else if (type === "custom") {
        entries.push({ type: "custom", item: item, element: null });
      }
      // Neznámý typ položky se přeskočí.
    });

    // Nejdřív přeskládat existující sourozence, teprve potom
    // vkládat custom prvky za jejich (už finální) anchory.
    reorderLayoutBlocks(entries);

    var anchor = null;
    entries.forEach(function (entry) {
      if (entry.type === "block") {
        if (isAnchorable(entry.element)) anchor = entry.element;
        return;
      }
      // Vadná custom položka nesmí zastavit zbytek layoutu a
      // anchor pro další položky zůstává předchozí platný —
      // pořadí více custom prvků za sebou se tak zachová.
      try {
        var id = asString(entry.item.id);
        if (id === null && typeof entry.item.id === "number") {
          id = String(entry.item.id);
        }
        var existing = id !== null && id.trim() !== ""
          ? findCustomById(id) : null;
        if (existing) {
          anchor = existing;
          return;
        }
        var el = createCustomElement(entry.item);
        if (!el) return;
        if (insertCustomElement(el, anchor)) anchor = el;
      } catch (e) { /* přeskoč položku */ }
    });
  }

  function extractBlocks(data) {
    if (Array.isArray(data)) return data;
    if (isPlainObject(data)) {
      if (Array.isArray(data.blocks)) return data.blocks;
      if (Array.isArray(data.items)) return data.items;
      if (Array.isArray(data.data)) return data.data;
    }
    return null;
  }

  function load() {
    if (typeof fetch !== "function") return;
    var where = pageFromPath(window.location.pathname);
    var url = API_PATH +
      "?lang=" + encodeURIComponent(where.lang) +
      "&page=" + encodeURIComponent(where.page);

    var options = {
      method: "GET",
      headers: { "Accept": "application/json" },
      cache: "no-cache"
    };
    var timer = null;
    if (typeof AbortController === "function") {
      var controller = new AbortController();
      options.signal = controller.signal;
      timer = setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT_MS);
    }

    fetch(url, options)
      .then(function (response) {
        if (!response.ok) throw new Error("web-blocks HTTP " + response.status);
        return response.json();
      })
      .then(function (data) {
        var blocks = extractBlocks(data);
        var layout = extractLayout(data);
        if (!blocks && !layout) return;
        blocks = blocks || [];
        blocks.forEach(function (block) {
          // Jeden vadný blok nesmí zastavit ostatní.
          try { applyBlock(block); } catch (e) { /* přeskoč blok */ }
        });
        // Layout až po hodnotách bloků; vadný layout nesmí
        // rozbít už aplikovaný obsah.
        if (layout) {
          try { applyLayout(layout, blocks); } catch (e) { /* bez layoutu */ }
        }
      })
      .catch(function () {
        // API nedostupné / neplatná odpověď: statický obsah zůstává.
      })
      .then(function () {
        if (timer !== null) clearTimeout(timer);
      });
  }

  // defer zaručí naparsované DOM; pojistka pro vložení bez defer.
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
})();
