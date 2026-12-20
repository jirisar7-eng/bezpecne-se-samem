/** Detailní návod pro dobrovolníky /muse/navod (1.20.16,
 * Jiří 17. 12. 2026 10:35): podstránka stránky /muse,
 * obsah, kopírovatelné příkazy, noindex, hlavičky, jen GET,
 * odkaz z /muse i z manifestu, bez úniku dat. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp, VERSION } from "../src/server.mjs";
import { MUSE_COPY_COMMAND } from "../src/muse-page.mjs";

async function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "control-1216-"));
  const app = createApp({
    dbPath: join(dir, "control.sqlite"),
    cookieSecure: false,
    statusBaseUrl: "http://127.0.0.1:9",
  });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  return {
    base: `http://127.0.0.1:${app.server.address().port}`,
    async cleanup() {
      await new Promise((r) => app.server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("/muse/navod: obsah návodu, kopírovatelné příkazy, hlavičky, jen GET", async () => {
  const f = await fixture();
  try {
    assert.equal(VERSION, "1.20.23");
    const res = await fetch(`${f.base}/muse/navod`);
    const text = await res.text();
    assert.equal(res.status, 200);
    // Obsah podle zdrojového návodu.
    for (const needle of [
      "Návod pro dobrovolníky: Muse, Synthesis Control a Notion",
      "Kdo co dělá",
      "Předpoklady",
      "Připojení krok za krokem",
      "Můj Muse konektor",
      "Co vaše Muse přes konektor umí a neumí",
      "Jak se svým Muse pracovat",
      "NO EVIDENCE = NO CLAIM",
      "Přechod z ChatGPT na Muse",
      "Custom GPT",
      "MCP plugin s OAuth se teprve připravuje",
      "Notion: kam co patří",
      "Co do Notionu nikdy nepatří",
      "Předání informací Sofii",
      "Bezpečnost tokenu a řešení problémů",
      "Checklist dobrovolníka",
      "whoami",
    ]) {
      assert.ok(text.includes(needle), `chybí: ${needle}`);
    }
    // Připojovací příkaz přesně jako na /muse, v kopírovatelném bloku.
    assert.ok(text.includes(MUSE_COPY_COMMAND));
    assert.ok((text.match(/data-copy=/g) || []).length >= 7);
    assert.ok(text.includes('href="/muse"'));
    // Stavové formulace pro nasazenou verzi, ne přípravný návod.
    assert.ok(!text.includes("návod přípravný"));
    assert.ok(!text.includes("token se nevydává"));
    // Veřejná stránka: noindex, hlavičky, bez cookie a tajemství.
    assert.ok(text.includes("noindex"));
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.match(res.headers.get("content-security-policy"),
      /default-src 'none'/);
    assert.equal(res.headers.get("set-cookie"), null);
    assert.ok(!/<script[^>]+src=/.test(text));
    assert.ok(!/syn_agent_[A-Za-z0-9_-]{8,}/.test(text));
    // Jen GET.
    const post = await fetch(`${f.base}/muse/navod`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(post.status, 405);
    // Odkaz z /muse i z manifestu; minimální verze konektoru 1.20.15.
    const page = await (await fetch(`${f.base}/muse`)).text();
    assert.ok(page.includes('href="/muse/navod"'));
    assert.ok(page.includes(MUSE_COPY_COMMAND));
    const manifest = await (await fetch(
      `${f.base}/muse/connector.json`)).json();
    assert.equal(manifest.documentation.guide,
      "https://control.tatovacesta.cz/muse/navod");
    assert.equal(manifest.connector.minControlVersion, "1.20.15");
    assert.equal(manifest.connector.version, "1.20.23");
  } finally { await f.cleanup(); }
});
