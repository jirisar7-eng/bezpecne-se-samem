// Bezpečně se Samem — prezentační web. Jen drobnosti:
// mobilní menu (otevřít / zavřít). Bez JavaScriptu je celý obsah čitelný.
(function () {
  var toggle = document.querySelector(".nav-toggle");
  var nav = document.getElementById("mainnav");
  if (!toggle || !nav) return;

  toggle.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && nav.classList.contains("open")) {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.focus();
    }
  });

  nav.addEventListener("click", function (e) {
    if (e.target && e.target.tagName === "A") {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    }
  });
})();

// Kontaktní formulář (1.18.4) — stejná pravidla jako v aplikaci:
// jméno nepovinné (max. 100), e-mail povinný, kategorie z nabídky,
// zpráva 10–1000 znaků. Odesílá se na stejný backend jako aplikace
// (POST /api/tickets, stejná doména).
(function () {
  var form = document.getElementById("contact-form");
  if (!form) return;
  var status = document.getElementById("contact-status");
  var sk = (document.documentElement.lang || "").indexOf("sk") === 0;
  var T = sk ? {
    name: "Meno je príliš dlhé — najviac 100 znakov.",
    emailReq: "E-mail je povinný — inak vám nemôžeme odpovedať.",
    emailBad: "E-mail nevyzerá správne — skontrolujte ho, prosím.",
    category: "Vyberte kategóriu správy.",
    short: "Správa je príliš krátka — napíšte aspoň 10 znakov.",
    long: "Správa je príliš dlhá — najviac 1000 znakov.",
    ok: "Ďakujeme! Správa je odoslaná, ozveme sa na zadaný e-mail.",
    fail: "Správu sa teraz nepodarilo odoslať — server nie je dostupný. Skúste to prosím o chvíľu znova."
  } : {
    name: "Jméno je moc dlouhé — nejvíc 100 znaků.",
    emailReq: "E-mail je povinný — jinak vám nemůžeme odpovědět.",
    emailBad: "E-mail nevypadá správně — zkontrolujte ho, prosím.",
    category: "Vyberte kategorii zprávy.",
    short: "Zpráva je moc krátká — napište aspoň 10 znaků.",
    long: "Zpráva je moc dlouhá — nejvíc 1000 znaků.",
    ok: "Děkujeme! Zpráva je odeslaná, ozveme se na zadaný e-mail.",
    fail: "Zprávu se teď nepodařilo odeslat — server není dostupný. Zkuste to prosím za chvíli znovu."
  };
  var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function show(msg, isError) {
    status.hidden = false;
    status.textContent = msg;
    status.classList.toggle("error", !!isError);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = form.elements.name.value.trim();
    var email = form.elements.email.value.trim();
    var category = form.elements.category.value;
    var message = form.elements.message.value.trim();
    if (name.length > 100) return show(T.name, true);
    if (!email) return show(T.emailReq, true);
    if (!emailRe.test(email)) return show(T.emailBad, true);
    if (["bug", "question", "idea", "other"].indexOf(category) === -1) {
      return show(T.category, true);
    }
    if (message.length < 10) return show(T.short, true);
    if (message.length > 1000) return show(T.long, true);
    var btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    fetch("/api/tickets", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: name || undefined, email: email, category: category, message: message }),
    })
      .then(function (res) {
        if (!res.ok) throw new Error("http " + res.status);
        return res.json();
      })
      .then(function () {
        form.reset();
        show(T.ok, false);
      })
      .catch(function () {
        show(T.fail, true);
      })
      .finally(function () {
        btn.disabled = false;
      });
  });
})();

// Přepínač jazyka CZ/SK: volba se pamatuje, výchozí čeština.
(function () {
  var links = document.querySelectorAll(".lang-switch a[data-lang]");
  if (!links.length) return;
  var current = document.documentElement.lang === "sk" ? "sk" : "cs";
  var stored = null;
  try { stored = localStorage.getItem("mz-lang"); } catch (e) {}
  links.forEach(function (a) {
    a.addEventListener("click", function () {
      try { localStorage.setItem("mz-lang", a.getAttribute("data-lang")); } catch (e) {}
    });
  });
  // Uložená preference platí jen na úvodní stránce. Explicitní URL
  // konkrétní stránky (sdílený odkaz) má přednost a preference se
  // podle ní aktualizuje — jinak by odkaz do druhého jazyka nikdy
  // nešel otevřít (WEB-CZ-059/WEB-SK-059).
  var isHome = /\/(sk\/)?(index\.html)?$/.test(location.pathname);
  if (stored && stored !== current) {
    if (isHome) {
      var target = document.querySelector('.lang-switch a[data-lang="' + stored + '"]');
      if (target) location.replace(target.getAttribute("href"));
    } else {
      try { localStorage.setItem("mz-lang", current); } catch (e) {}
    }
  }
})();

// Cookies lišta + anonymní zdroj návštěvy (1.18.15, změna 1.18.21).
// Každá návštěva webu se počítá anonymně u všech — doména
// odkazující stránky (bez cesty) + UTM parametry, bez cookies,
// bez identifikace osoby a bez ukládání IP. Souhlas v liště
// (nezbytná cookie mz_cookie_consent, 12 měsíců, path=/, sdílená
// s aplikací) se týká jen denního otisku IP pro unikátní
// připojení: příznak uniqueConsent se přidá jen při přijatém
// souhlasu v okamžiku návštěvy.
(function () {
  var sk = document.documentElement.lang === "sk";
  var T = sk
    ? {
        text: "Pre rodičov: používame len nevyhnutné uloženie v zariadení. Návštevy, začaté a dokončené tréningy a odkiaľ návštevníci prišli (len doména odkazu a UTM parametre) počítame anonymne u všetkých — bez cookies, bez identifikácie osoby a bez ukladania IP adresy. Len s vaším súhlasom sa navyše z IP adresy vypočíta jednosmerný odtlačok pre denný počet unikátnych pripojení — IP sa neukladá a odtlačok sa do 48 hodín vymaže. Odmietnutie anonymné súčty nezastaví, zastaví len unikátne pripojenia.",
        short: "Používame len nevyhnutné uloženie v zariadení. Návštevy počítame anonymne bez cookies; len s vaším súhlasom navyše vypočítame unikátne pripojenia z odtlačku IP adresy.",
        more: "Viac informácií",
        accept: "Súhlasím",
        reject: "Nesúhlasím",
        settings: "Nastavenie cookies",
        label: "Súhlas s cookies",
      }
    : {
        text: "Pro rodiče: používáme jen nezbytné uložení v zařízení. Návštěvy, zahájené a dokončené tréninky a odkud návštěvníci přišli (jen doména odkazu a UTM parametry) počítáme anonymně u všech — bez cookies, bez identifikace osoby a bez ukládání IP adresy. Jen s vaším souhlasem se navíc z IP adresy spočítá jednosměrný otisk pro denní počet unikátních připojení — IP se neukládá a otisk se do 48 hodin smaže. Odmítnutí anonymní součty nezastaví, zastaví jen unikátní připojení.",
        short: "Používáme jen nezbytné uložení v zařízení. Návštěvy počítáme anonymně bez cookies; jen s vaším souhlasem navíc spočítáme unikátní připojení z otisku IP adresy.",
        more: "Více informací",
        accept: "Souhlasím",
        reject: "Nesouhlasím",
        settings: "Nastavení cookies",
        label: "Souhlas s cookies",
      };

  function readConsent() {
    var parts = (document.cookie || "").split(";");
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf("=");
      if (eq === -1) continue;
      if (parts[i].slice(0, eq).trim() !== "mz_cookie_consent") continue;
      var v = parts[i].slice(eq + 1).trim();
      if (v === "accepted" || v === "rejected") return v;
    }
    try {
      var stored = localStorage.getItem("mz_cookie_consent");
      if (stored === "accepted" || stored === "rejected") return stored;
    } catch (e) {}
    return null;
  }

  function writeConsent(choice) {
    var secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie =
      "mz_cookie_consent=" + choice + "; Max-Age=" + 365 * 24 * 60 * 60 +
      "; Path=/; SameSite=Lax" + secure;
    try { localStorage.setItem("mz_cookie_consent", choice); } catch (e) {}
  }

  function sanitizeUtm(value) {
    if (!value) return undefined;
    var clean = value.trim().toLowerCase();
    return /^[a-z0-9][a-z0-9._-]{0,63}$/.test(clean) ? clean : undefined;
  }

  function captureSource() {
    var domain = "direct";
    try {
      if (document.referrer) {
        var host = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, "");
        var own = location.hostname.toLowerCase().replace(/^www\./, "");
        if (host && host !== own &&
            /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
          domain = host;
        }
      }
    } catch (e) {}
    var params = new URLSearchParams(location.search);
    var source = { referrerDomain: domain };
    var u = sanitizeUtm(params.get("utm_source"));
    var m = sanitizeUtm(params.get("utm_medium"));
    var c = sanitizeUtm(params.get("utm_campaign"));
    if (u) source.utmSource = u;
    if (m) source.utmMedium = m;
    if (c) source.utmCampaign = c;
    return source;
  }

  function sendVisit(uniqueConsent) {
    try {
      var event = { type: "visit", appVersion: "web-1.19.4", source: captureSource() };
      if (uniqueConsent === true) event.uniqueConsent = true;
      fetch("/api/stats/event", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(event),
        keepalive: true,
      }).catch(function () {});
    } catch (e) {}
  }

  // Odsazení obsahu pod lištou: vše (vč. CTA a patičky) jde
  // doscrollovat nad lištu, takže lišta nic nepřekrývá trvale
  // a CTA je klikatelné i před volbou souhlasu (VIEW-031/103).
  function reserveSpace(banner) {
    document.body.style.paddingBottom = banner.offsetHeight + 24 + "px";
  }
  function closeBanner(banner) {
    banner.remove();
    document.body.style.paddingBottom = "";
    window.removeEventListener("resize", banner._mzResize);
  }

  function showBanner() {
    if (document.querySelector(".cookie-banner")) return;
    var banner = document.createElement("div");
    banner.className = "cookie-banner";
    banner.setAttribute("role", "region");
    banner.setAttribute("aria-label", T.label);
    var textWrap = document.createElement("div");
    textWrap.className = "cookie-banner-text";
    var p = document.createElement("p");
    p.textContent = T.short;
    var details = document.createElement("details");
    details.className = "cookie-more";
    var summary = document.createElement("summary");
    summary.textContent = T.more;
    var full = document.createElement("p");
    full.textContent = T.text;
    details.appendChild(summary);
    details.appendChild(full);
    details.addEventListener("toggle", function () { reserveSpace(banner); });
    textWrap.appendChild(p);
    textWrap.appendChild(details);
    var actions = document.createElement("div");
    actions.className = "cookie-banner-actions";
    var yes = document.createElement("button");
    yes.type = "button";
    yes.className = "btn primary";
    yes.textContent = T.accept;
    var no = document.createElement("button");
    no.type = "button";
    no.className = "btn outline";
    no.textContent = T.reject;
    yes.addEventListener("click", function () {
      writeConsent("accepted");
      closeBanner(banner);
      // Návštěva už je započítaná anonymně při načtení stránky —
      // znovu se nepočítá. Unikátní připojení se se souhlasem
      // započítá od další návštěvy.
    });
    no.addEventListener("click", function () {
      writeConsent("rejected");
      closeBanner(banner);
    });
    actions.appendChild(yes);
    actions.appendChild(no);
    banner.appendChild(textWrap);
    banner.appendChild(actions);
    document.body.appendChild(banner);
    reserveSpace(banner);
    banner._mzResize = function () { reserveSpace(banner); };
    window.addEventListener("resize", banner._mzResize);
  }

  // Odkaz v patě pro pozdější změnu volby.
  var footer = document.querySelector("footer");
  if (footer) {
    var link = document.createElement("button");
    link.type = "button";
    link.className = "cookie-settings-link";
    link.textContent = T.settings;
    link.addEventListener("click", showBanner);
    footer.appendChild(link);
  }

  var consent = readConsent();
  // Každá návštěva se započítá anonymně; otisk IP jen se souhlasem.
  sendVisit(consent === "accepted");
  if (consent === null) showBanner();
})();

// Vánoční vzhled: v prosinci zapnutý sám, přepínač v patičce
// volbu uloží (mz-christmas). Statické vločky, žádné animace.
(function () {
  var saved = null;
  try { saved = localStorage.getItem("mz-christmas"); } catch (e) {}
  var on = saved === null ? new Date().getMonth() === 11 : saved === "on";
  document.body.classList.toggle("christmas", on);
  var sk = (document.documentElement.lang || "").indexOf("sk") === 0;
  var footer = document.querySelector("footer .wrap") || document.querySelector("footer");
  if (!footer) return;
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "xmas-toggle";
  btn.setAttribute("role", "switch");
  function label() {
    btn.setAttribute("aria-checked", on ? "true" : "false");
    btn.textContent = "🎄 " + (sk ? "Vianočný vzhľad" : "Vánoční vzhled") + ": " + (on ? (sk ? "zapnutý" : "zapnutý") : (sk ? "vypnutý" : "vypnutý"));
  }
  label();
  btn.addEventListener("click", function () {
    on = !on;
    document.body.classList.toggle("christmas", on);
    try { localStorage.setItem("mz-christmas", on ? "on" : "off"); } catch (e) {}
    label();
  });
  footer.appendChild(btn);
})();

// Automatické aktualizace webu (1.18.22, rozhodnutí Jiřího 13. 12. 2026):
// web CZ+SK včetně Tisku si sám zjistí novou verzi z /version.json
// (vždy čerstvý, bez cache) při načtení, při návratu do popředí,
// po připojení k síti a průběžně každých 15 minut. Přechod je tichý
// (reload), ale nikdy se neztratí rozepsaný formulář: když je něco
// rozepsané, aktualizace se odloží a ukáže se nenápadná lišta.
// Kořenový service worker se záměrně neregistruje — /sw.js je
// kill-switch starého SW a aplikace na /app/ má vlastní SW se
// scope /app/; kořenový SW by s ní kolidoval.
(function () {
  var SITE_VERSION = "1.20.6";
  var CHECK_MS = 15 * 60 * 1000;
  var formDirty = false;
  var updateReady = false;
  var reloading = false;

  function newer(current, remote) {
    var a = String(current).split(/[^0-9]+/).filter(Boolean).map(Number);
    var b = String(remote).split(/[^0-9]+/).filter(Boolean).map(Number);
    for (var i = 0; i < Math.max(a.length, b.length); i++) {
      var x = a[i] || 0, y = b[i] || 0;
      if (y > x) return true;
      if (y < x) return false;
    }
    return false;
  }

  document.addEventListener("input", function (e) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) formDirty = true;
  }, true);

  function saveForm() {
    try {
      var data = {};
      document.querySelectorAll("input, textarea, select").forEach(function (el) {
        if (el.name || el.id) data[el.name || el.id] = el.value;
      });
      if (Object.keys(data).length) sessionStorage.setItem("mz-web-form", JSON.stringify(data));
    } catch (e) { /* úložiště nedostupné */ }
  }

  function restoreForm() {
    try {
      var raw = sessionStorage.getItem("mz-web-form");
      if (!raw) return;
      sessionStorage.removeItem("mz-web-form");
      var data = JSON.parse(raw);
      document.querySelectorAll("input, textarea, select").forEach(function (el) {
        var key = el.name || el.id;
        if (key && data[key]) { el.value = data[key]; formDirty = true; }
      });
    } catch (e) { /* poškozená data ignorovat */ }
  }

  function showBar() {
    if (document.getElementById("mz-update-bar")) return;
    var sk = (document.documentElement.lang || "").indexOf("sk") === 0;
    var bar = document.createElement("div");
    bar.id = "mz-update-bar";
    bar.setAttribute("role", "status");
    bar.style.cssText = "position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:#18332E;color:#fff;border-radius:14px;padding:12px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between;font:inherit;box-shadow:0 6px 24px rgba(0,0,0,.25)";
    var text = document.createElement("span");
    text.textContent = sk ? "Nová verzia stránky je pripravená." : "Nová verze stránky je připravená.";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = sk ? "Aktualizovať" : "Aktualizovat";
    btn.style.cssText = "background:#fff;color:#18332E;border:0;border-radius:10px;padding:10px 16px;font:inherit;font-weight:700;cursor:pointer;min-height:44px";
    btn.addEventListener("click", function () { saveForm(); location.reload(); });
    bar.appendChild(text);
    bar.appendChild(btn);
    document.body.appendChild(bar);
  }

  var targetVersion = null;
  function apply() {
    if (reloading) return;
    // Pojistka proti smyčce a souběhu záložek (QA-005, 1.19.2):
    // záznam v localStorage je vázaný na cílovou verzi. Když
    // přechod na tutéž verzi právě proběhl (jiná záložka, nebo
    // po reloadu verze pořád nesedí = částečné nasazení),
    // automaticky se neopakuje a ukáže se lišta. Novější verze
    // pojistkou projde; po úspěšném přechodu se záznam maže.
    try {
      var last = JSON.parse(localStorage.getItem("mz-web-update-applied") || "null");
      if (last && last.version === SITE_VERSION) {
        localStorage.removeItem("mz-web-update-applied");
      } else if (last && targetVersion && last.version === targetVersion &&
                 Date.now() - (last.at || 0) < 10 * 60 * 1000) {
        showBar(); return;
      }
    } catch (e) { /* úložiště nedostupné */ }
    if (formDirty) { showBar(); return; }
    reloading = true;
    try {
      localStorage.setItem("mz-web-update-applied",
        JSON.stringify({ version: targetVersion, at: Date.now() }));
    } catch (e) {}
    location.reload();
  }

  function check() {
    if (updateReady) { apply(); return; }
    fetch("/version.json", { cache: "no-store" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (info) {
        if (info && typeof info.version === "string" && newer(SITE_VERSION, info.version)) {
          updateReady = true;
          targetVersion = info.version;
          apply();
        }
      })
      .catch(function () { /* offline — web běží dál, zkusí se příště */ });
  }

  restoreForm();
  check();
  setInterval(check, CHECK_MS);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") check();
  });
  window.addEventListener("online", check);
  window.addEventListener("focus", check);
})();

// Korespondenční adresa chráněná před boty: v HTML není v čitelné podobě,
// složí se až po kliknutí uživatele (data-nosnippet brání indexaci úryvku).
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest(".addr-reveal") : null;
  if (!b) return;
  var raw = atob(b.getAttribute("data-a"));
  var bytes = Uint8Array.from(raw, function (c) { return c.charCodeAt(0); });
  var text = new TextDecoder("utf-8").decode(bytes).split("").reverse().join("");
  var out = b.parentElement.querySelector(".addr-out");
  if (out) out.textContent = text;
  b.remove();
});

// Chat se Sofií (AI asistentka) — jen pro dospělé návštěvníky.
// Widget se ukáže, jen když je přepínač sofieChat účinně zapnutý
// (GET /api/features); vypnutý = žádný prvek na stránce.
// Konverzace žije jen v paměti stránky, nikam se neukládá.
(function () {
  var sk = (document.documentElement.lang || "").indexOf("sk") === 0;
  var T = sk ? {
    open: "Chat so Sofiou (AI)",
    title: "Sofie — AI asistentka",
    close: "Zavrieť chat",
    notice: "Som AI asistentka projektu, nie človek ani dispečer. Chat je len pre dospelých a odpovedám len o projekte Bezpečne so Samom a tomto webe. Nepíšte sem osobné údaje, zvlášť nie údaje detí. Konverzácia sa neukladá.",
    emergency: "V núdzi volajte skutočnú 112.",
    consent: "Som dospelý/á a súhlasím so spracovaním správy AI asistentkou.",
    placeholder: "Opýtajte sa na projekt…",
    send: "Odoslať",
    thinking: "Sofie píše…",
    needConsent: "Najprv prosím potvrďte, že ste dospelý/á a súhlasíte so spracovaním správy.",
    fail: "Správu sa teraz nepodarilo odoslať. Skúste to prosím o chvíľu znova, alebo nám napíšte cez kontaktný formulár.",
    disabled: "Chat so Sofiou je dočasne vypnutý.",
    more: "Viac na tejto stránke webu"
  } : {
    open: "Chat se Sofií (AI)",
    title: "Sofie — AI asistentka",
    close: "Zavřít chat",
    notice: "Jsem AI asistentka projektu, ne člověk ani dispečer. Chat je jen pro dospělé a odpovídám jen o projektu Bezpečně se Samem a tomto webu. Nepište sem osobní údaje, zvlášť ne údaje dětí. Konverzace se neukládá.",
    emergency: "V nouzi volejte skutečnou 112.",
    consent: "Jsem dospělý/á a souhlasím se zpracováním zprávy AI asistentkou.",
    placeholder: "Zeptejte se na projekt…",
    send: "Odeslat",
    thinking: "Sofie píše…",
    needConsent: "Nejdřív prosím potvrďte, že jste dospělý/á a souhlasíte se zpracováním zprávy.",
    fail: "Zprávu se teď nepodařilo odeslat. Zkuste to prosím za chvíli znovu, nebo nám napište přes kontaktní formulář.",
    disabled: "Chat se Sofií je dočasně vypnutý.",
    more: "Více na této stránce webu"
  };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function init() {
    var style = el("style");
    style.textContent =
      ".sofie-chat-btn{position:fixed;right:16px;bottom:16px;z-index:9998;background:#146c55;color:#fff;border:0;border-radius:999px;padding:14px 20px;font:inherit;font-weight:700;cursor:pointer;box-shadow:0 4px 18px rgba(0,0,0,.25);min-height:56px}" +
      ".sofie-chat-btn:focus-visible,.sofie-chat-panel button:focus-visible,.sofie-chat-panel input:focus-visible,.sofie-chat-panel textarea:focus-visible{outline:3px solid #f2b705;outline-offset:2px}" +
      ".sofie-chat-panel{position:fixed;right:16px;bottom:16px;z-index:9999;width:min(380px,calc(100vw - 32px));max-height:min(640px,calc(100vh - 32px));display:flex;flex-direction:column;background:#fff;color:#17352c;border:1px solid #d7e5dd;border-radius:16px;box-shadow:0 8px 32px rgba(0,0,0,.3);font:inherit}" +
      ".sofie-chat-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border-bottom:1px solid #d7e5dd;font-weight:800}" +
      ".sofie-chat-close{background:none;border:0;font:inherit;font-size:22px;cursor:pointer;padding:6px 10px}" +
      ".sofie-chat-notice{padding:12px 16px;background:#eef5f1;font-size:15px;line-height:1.45}" +
      ".sofie-chat-notice a{color:#b3261e;font-weight:700}" +
      ".sofie-chat-msgs{padding:12px 16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;min-height:120px}" +
      ".sofie-chat-msg{max-width:88%;padding:10px 12px;border-radius:14px;line-height:1.45;white-space:pre-wrap;word-break:break-word}" +
      ".sofie-chat-msg.user{align-self:flex-end;background:#146c55;color:#fff}" +
      ".sofie-chat-msg.sofie{align-self:flex-start;background:#eef5f1}" +
      ".sofie-chat-msg a{display:block;margin-top:8px;color:#146c55;font-weight:700}" +
      ".sofie-chat-consent{display:flex;gap:10px;align-items:flex-start;padding:10px 16px;font-size:15px;line-height:1.4}" +
      ".sofie-chat-consent input{width:22px;height:22px;flex:none;margin-top:1px}" +
      ".sofie-chat-form{display:flex;gap:10px;padding:12px 16px;border-top:1px solid #d7e5dd}" +
      ".sofie-chat-form textarea{flex:1;font:inherit;padding:10px;border:1px solid #b9d2c6;border-radius:12px;resize:none;min-height:48px}" +
      ".sofie-chat-send{background:#146c55;color:#fff;border:0;border-radius:12px;padding:0 18px;font:inherit;font-weight:700;cursor:pointer;min-height:48px}" +
      ".sofie-chat-send[disabled]{opacity:.55;cursor:wait}" +
      "@media (prefers-reduced-motion:no-preference){.sofie-chat-panel{transition:opacity .15s}}";
    document.head.appendChild(style);

    var btn = el("button", "sofie-chat-btn", T.open);
    btn.type = "button";
    btn.setAttribute("aria-haspopup", "dialog");
    document.body.appendChild(btn);

    var panel = null;
    var history = []; // jen paměť stránky, žádné úložiště

    function addMsg(cls, text, links) {
      var box = panel.querySelector(".sofie-chat-msgs");
      var msg = el("div", "sofie-chat-msg " + cls, text);
      (links || []).forEach(function (l) {
        if (l && typeof l.href === "string" && /^\/(?!\/)/.test(l.href)) {
          var a = el("a", null, T.more);
          a.href = l.href;
          msg.appendChild(a);
        }
      });
      box.appendChild(msg);
      box.scrollTop = box.scrollHeight;
      return msg;
    }

    function openPanel() {
      if (panel) { panel.hidden = false; btn.hidden = true; panel.querySelector("textarea").focus(); return; }
      panel = el("section", "sofie-chat-panel");
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", T.title);
      var head = el("div", "sofie-chat-head");
      head.appendChild(el("span", null, T.title));
      var close = el("button", "sofie-chat-close", "✕");
      close.type = "button";
      close.setAttribute("aria-label", T.close);
      close.addEventListener("click", function () {
        panel.hidden = true;
        btn.hidden = false;
        btn.focus();
      });
      head.appendChild(close);
      panel.appendChild(head);

      var notice = el("div", "sofie-chat-notice", T.notice + " ");
      var tel = el("a", null, T.emergency);
      tel.href = "tel:112";
      notice.appendChild(tel);
      panel.appendChild(notice);

      var msgs = el("div", "sofie-chat-msgs");
      msgs.setAttribute("aria-live", "polite");
      panel.appendChild(msgs);

      var consentLabel = el("label", "sofie-chat-consent");
      var consent = document.createElement("input");
      consent.type = "checkbox";
      consentLabel.appendChild(consent);
      consentLabel.appendChild(el("span", null, T.consent));
      panel.appendChild(consentLabel);

      var form = el("form", "sofie-chat-form");
      var input = document.createElement("textarea");
      input.rows = 2;
      input.maxLength = 1000;
      input.placeholder = T.placeholder;
      input.setAttribute("aria-label", T.placeholder);
      var send = el("button", "sofie-chat-send", T.send);
      send.type = "submit";
      form.appendChild(input);
      form.appendChild(send);
      panel.appendChild(form);
      document.body.appendChild(panel);
      btn.hidden = true;
      input.focus();

      panel.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { close.click(); }
      });

      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var text = input.value.trim();
        if (!text) return;
        if (!consent.checked) { addMsg("sofie", T.needConsent); consent.focus(); return; }
        addMsg("user", text);
        input.value = "";
        send.disabled = true;
        var thinking = addMsg("sofie", T.thinking);
        fetch("/api/sofie/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            message: text,
            language: sk ? "sk" : "cs",
            adultConfirmed: true,
            consent: true,
            history: history.slice(-8)
          })
        }).then(function (res) {
          return res.json().catch(function () { return null; }).then(function (body) {
            return { status: res.status, body: body };
          });
        }).then(function (r) {
          thinking.remove();
          if (r.body && r.body.ok && typeof r.body.reply === "string") {
            addMsg("sofie", r.body.reply, r.body.links);
            history.push({ role: "user", text: text });
            history.push({ role: "assistant", text: r.body.reply });
          } else if (r.body && r.body.code === "feature_disabled") {
            addMsg("sofie", T.disabled);
            panel.remove(); panel = null; btn.remove();
          } else {
            addMsg("sofie", (r.body && r.body.error) || T.fail);
          }
        }).catch(function () {
          thinking.remove();
          addMsg("sofie", T.fail);
        }).then(function () {
          if (panel) { send.disabled = false; input.focus(); }
        });
      });
    }

    btn.addEventListener("click", openPanel);
  }

  fetch("/api/features", { cache: "no-store" })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (body) {
      if (body && body.flags && body.flags.sofieChat === true) init();
    })
    .catch(function () { /* bez ověření přepínače widget nevznikne */ });
})();
