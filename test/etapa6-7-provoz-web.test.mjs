// Etapy 6 a 7 návrhu Controlu (Jiří 15. 12. 2026):
// etapa 6 provoz/bezpečnost — obrazovka stavu služeb s časem
// kontroly místo holého healthz odkazu, jednotný provozní
// přehled, bezpečnostní přehled citlivých přepínačů a lehká
// diagnostika bez osobních údajů, tajemství a údajů o serveru;
// stav ze stejných kontrol jako status.tatovacesta.cz.
// Etapa 7 web/obsah — přehled webu místo rozcestníku, seznam
// stránek jako samostatný přehled, nastavení webu a SEO,
// každá stránka/prvek editovatelné přes editor webu a čtyřoči
// právních textů zachované. freeCall/safetyExit/převod
// profilů se nezapínají, žádná dětská data, RBAC.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createApp } from "../src/server.mjs";
import { ADMIN_HTML } from "../src/admin.mjs";
import { WEB_ADMIN_HTML } from "../src/web-admin.mjs";
import { webBlocksScript } from "../src/cms.mjs";
import { createOrResetAdminUser } from "../src/auth.mjs";
import { setAdminProjectAccess } from "../src/project-admin.mjs";

const SUPER = "super-etapa67@tatovacesta.cz";
const LIMITED = "omezeny-etapa67@tatovacesta.cz";
const PW = "testovaci-heslo-etapa67-1";
const FAST = { N: 4096 };
const SAM = "BEZPECNE_SE_SAMEM";

test("etapa 6 UI: provoz, stav služeb s časem kontroly, diagnostika, bezpečnostní přehled", () => {
  for (const text of [
    'data-section-link="provoz-audit"', 'data-tab-link="stav"',
    'data-section="provoz"',
    "Provoz a stav služeb",
    "Poslední kontrola:",
    "stejné kontroly jako status.tatovacesta.cz",
    "Jednotný provozní přehled",
    "Lehká diagnostika",
    "Poslední chyby",
    "bez aktérů, kontaktů a obsahu",
    "Bezpečnostní přehled citlivých přepínačů",
    "nad výchozím nastavením",
    "function loadOperations(force)",
    "function renderOperations()",
    'api("v1/admin/operations")',
    "Zkontrolovat znovu",
    "freeCall, safetyExit ani převod profilů se provozním přehledem",
    "verdikt BLOCKED pro veřejnou betu trvá",
  ]) {
    assert.ok(ADMIN_HTML.includes(text), text);
  }
  // Holý healthz odkaz z hlavní stránky i rychlých odkazů je pryč.
  assert.ok(!ADMIN_HTML.includes('href="healthz"'));
  assert.ok(!ADMIN_HTML.includes("Stav služeb (healthz)"));
});

test("etapa 7 UI: přehled webu, seznam stránek, SEO, čtyřoči právních textů", () => {
  for (const text of [
    'data-section-link="obsah"', 'data-tab-link="stranky"',
    'data-section="web"',
    "Přehled webu — Bezpečně se Samem",
    "Přehled webu místo pouhého rozcestníku",
    "Seznam stránek webu",
    'id="webPagesList"',
    'id="webPageSearch"',
    "Nastavení webu",
    "SEO vybrané stránky",
    "Meta description",
    "Canonical URL",
    "function loadWebOverview()",
    "function renderWebPages()",
    "function loadWebSeo(lang, page, scroll)",
    'api("v1/admin/sam/web-overview")',
    "web-admin#stranka?",
    "koncept → schválení jiným editorem → publikace",
    "Právní texty smí měnit a publikovat jen administrátor",
    "čtyřoči se neobcházejí",
    "tady se nic přímo nepublikuje",
  ]) {
    assert.ok(ADMIN_HTML.includes(text), text);
  }
  // Plocha Web: seznam stránek, SEO filtr a hluboký odkaz.
  const wb = webBlocksScript("wa");
  for (const text of [
    "Přehled webu a seznam stránek",
    "Seznam stránek webu",
    "SEO prvky stránky",
    "#stranka?",
    "function wbOpenPage(lang, page, mode)",
    "function wbRenderPagesOverview(box)",
  ]) {
    assert.ok(wb.includes(text), text);
  }
  assert.ok(WEB_ADMIN_HTML.includes("Přehled webu a seznam stránek je nad editorem"));
  assert.ok(WEB_ADMIN_HTML.includes("SEO prvky stránky"));
});

async function login(base, email) {
  const res = await fetch(`${base}/v1/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  });
  const json = await res.json().catch(() => null);
  return {
    status: res.status, json,
    cookie: (res.headers.get("set-cookie") || "").split(";")[0],
    csrf: json?.csrfToken,
  };
}
async function req(base, path, { method = "GET", body, cookie, csrf, token } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { "x-csrf-token": csrf } : {}),
      ...(token ? { "x-control-admin-token": token } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

test("etapa 6 API: stav jako status stránka, whitelist, RBAC, chyby bez osobních údajů", async () => {
  const seenChecks = [];
  const statusStub = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    seenChecks.push(path);
    const payloads = {
      "/check/web": { status: "ok", release: { version: "2.0.0" }, secret: "nesmi-ven" },
      "/check/app": { version: "1.20.4", interni: "nesmi-ven" },
      "/check/api": {
        version: "1.20.7", apkVersion: "1.20.4",
        apk: { available: true, version: "1.20.4" }, token: "nesmi-ven",
      },
      "/check/control": { ok: true, version: "1.20.8", host: "nesmi-ven" },
    };
    if (path === "/check/mail") {
      res.writeHead(502, { "content-type": "text/html" });
      res.end("<html>chyba</html>");
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(payloads[path] ?? {}));
  });
  await new Promise((r) => statusStub.listen(0, "127.0.0.1", r));
  const samSeen = [];
  const samStub = createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    samSeen.push({ method: req.method, path: url.pathname, query: url.search });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({
      ok: true, totals: { pages: 2 }, pages: [], seo: [],
    }));
  });
  await new Promise((r) => samStub.listen(0, "127.0.0.1", r));

  const app = createApp({
    dbPath: ":memory:",
    adminToken: "testovaci-admin-token-etapa67",
    statusBaseUrl: `http://127.0.0.1:${statusStub.address().port}`,
    samBackendUrl: `http://127.0.0.1:${samStub.address().port}`,
    samVolunteerToken: "testovaci-servisni-token-etapa67-0123456789",
    cookieSecure: false,
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    await createOrResetAdminUser(app.db, SUPER, PW, { scryptParams: FAST });
    const limited = await createOrResetAdminUser(app.db, LIMITED, PW,
      { scryptParams: FAST });
    // Druhý projekt s citlivou funkcí nad výchozím nastavením.
    const created = await req(base, "/v1/admin/products", {
      method: "POST", token: "testovaci-admin-token-etapa67",
      body: {
        productId: "TATA_MA_PRAVO", name: "Táta má právo",
        entitlements: ["tata.core"],
        features: [{ key: "beta", name: "Beta funkce", defaultEnabled: false, sensitive: true }],
      },
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    setAdminProjectAccess(app.db, limited.id, "restricted",
      ["TATA_MA_PRAVO"], "test");
    const superLogin = await login(base, SUPER);
    assert.equal(superLogin.status, 200);
    const toggled = await req(
      base, "/v1/admin/products/TATA_MA_PRAVO/features/beta", {
        method: "POST", cookie: superLogin.cookie, csrf: superLogin.csrf,
        body: { enabled: true, confirm: true },
      });
    assert.equal(toggled.status, 200, JSON.stringify(toggled.json));
    // Neúspěšné přihlášení pro poslední chyby diagnostiky.
    await fetch(`${base}/v1/admin/login`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: SUPER, password: "spatne-heslo-123456" }),
    });

    assert.equal((await req(base, "/v1/admin/operations")).status, 401);
    const ops = await req(base, "/v1/admin/operations",
      { cookie: superLogin.cookie });
    assert.equal(ops.status, 200, JSON.stringify(ops.json));
    assert.deepEqual(
      ops.json.services.map((x) => x.id),
      ["web", "app", "api", "apk", "control", "mail"]);
    assert.deepEqual(
      ops.json.services.map((x) => x.state),
      ["ok", "ok", "ok", "ok", "ok", "down"]);
    assert.equal(ops.json.services[0].version, "2.0.0");
    assert.equal(ops.json.services[3].version, "1.20.4");
    assert.ok(ops.json.checkedAt);
    assert.ok(ops.json.services.every((x) => x.checkedAt === ops.json.checkedAt));
    assert.match(ops.json.summary.text, /Některé služby mají potíže \(5 z 6 běží\)/);
    // Stejné kontroly jako status stránka, APK sdílí /check/api;
    // Control se od 1.20.14 kontroluje interně (hairpin).
    assert.deepEqual([...seenChecks].sort(), [
      "/check/api", "/check/api", "/check/app",
      "/check/mail", "/check/web",
    ]);
    assert.equal(ops.json.services[4].version, "1.20.23");
    // Whitelist: nic z cizích polí odpovědí ven nejde.
    const raw = JSON.stringify(ops.json);
    assert.ok(!raw.includes("nesmi-ven"));
    assert.ok(!raw.includes(SUPER));
    assert.equal(ops.json.diagnostics.dbOk, true);
    assert.equal(ops.json.diagnostics.sensitiveAboveDefault, 1);
    assert.ok(ops.json.diagnostics.lastErrors.length >= 1);
    for (const e of ops.json.diagnostics.lastErrors) {
      assert.deepEqual(Object.keys(e).sort(),
        ["action", "createdAt", "productId"]);
    }
    const freeCall = ops.json.sensitiveFeatures
      .find((f) => f.key === "freeCall");
    assert.equal(freeCall.enabled, false);
    assert.equal(freeCall.defaultEnabled, false);
    assert.equal(freeCall.aboveDefault, false);
    const safetyExit = ops.json.sensitiveFeatures
      .find((f) => f.key === "safetyExit");
    assert.equal(safetyExit.enabled, false);

    // Omezený účet: jen svůj projekt, žádné globální chyby.
    const limitedLogin = await login(base, LIMITED);
    assert.equal(limitedLogin.status, 200);
    const limitedOps = await req(base, "/v1/admin/operations",
      { cookie: limitedLogin.cookie });
    assert.equal(limitedOps.status, 200);
    assert.equal(limitedOps.json.diagnostics.projectsAccessible, 1);
    assert.equal(limitedOps.json.diagnostics.lastErrorsVisible, false);
    assert.deepEqual(limitedOps.json.diagnostics.lastErrors, []);
    assert.ok(limitedOps.json.sensitiveFeatures.length >= 1);
    assert.ok(limitedOps.json.sensitiveFeatures
      .every((f) => f.productId === "TATA_MA_PRAVO"));

    // Etapa 7 proxy: web-overview jen s oprávněním k Samovi,
    // jen GET a jen whitelist cesta.
    const web = await req(base,
      "/v1/admin/sam/web-overview?lang=cs&page=index",
      { cookie: superLogin.cookie });
    assert.equal(web.status, 200, JSON.stringify(web.json));
    assert.deepEqual(samSeen.at(-1), {
      method: "GET", path: "/api/control-admin/web-overview",
      query: "?lang=cs&page=index",
    });
    const limitedWeb = await req(base, "/v1/admin/sam/web-overview",
      { cookie: limitedLogin.cookie });
    assert.equal(limitedWeb.status, 403);
    const postWeb = await req(base, "/v1/admin/sam/web-overview", {
      method: "POST", cookie: superLogin.cookie, csrf: superLogin.csrf,
      body: {},
    });
    assert.equal(postWeb.status, 404);
  } finally {
    await app.close();
    statusStub.close();
    samStub.close();
  }
});

test("etapa 6 API: nedostupný zdroj stavu = neověřeno, ne falešný výpadek", async () => {
  const app = createApp({
    dbPath: ":memory:",
    adminToken: "testovaci-admin-token-etapa67b",
    statusBaseUrl: "http://127.0.0.1:1",
    statusTimeoutMs: 500,
    cookieSecure: false,
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const ops = await req(base, "/v1/admin/operations",
      { token: "testovaci-admin-token-etapa67b" });
    assert.equal(ops.status, 200, JSON.stringify(ops.json));
    // Control zná sám sebe interně i bez veřejného statusu;
    // ostatní poctivě neověřené, ne falešný výpadek.
    const byId = Object.fromEntries(
      ops.json.services.map((x) => [x.id, x]));
    assert.equal(byId.control.state, "ok");
    assert.equal(byId.control.version, "1.20.23");
    assert.ok(ops.json.services.filter((x) => x.id !== "control")
      .every((x) => x.state === "unknown" && x.version === null));
    assert.match(ops.json.summary.text, /nepodařilo ověřit/);
  } finally {
    await app.close();
  }
});
