#!/usr/bin/env node
/**
 * Kontrola samostatných verzí služeb (15. 12. 2026, schválil Jiří).
 *
 * Každá služba má vlastní verzi: aplikace (PWA + plain + APK),
 * backend, Control a web (prezentace CZ+SK). Společný manifest
 * verze-sluzeb.json říká aktuální verze a rozsahy kompatibility;
 * kopie manifestu ve všech stromech musí být bajtově stejné.
 * Podrobnosti: docs/verze-sluzeb.md.
 *
 * Použití:
 *   node scripts/kontrola-verze.mjs
 *        # kontrola: verze uvnitř služeb sedí s manifestem,
 *        # kombinace je kompatibilní; exit 1 při neshodě
 *   node scripts/kontrola-verze.mjs --nastav aplikace 1.20.5
 *   node scripts/kontrola-verze.mjs --nastav backend 1.20.7
 *        # přepíše místa dané služby v tomto stromu a manifest;
 *        # changelog a sourozenecké stromy se doplňují ručně /
 *        # spuštěním skriptu i tam
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const parent = resolve(root, "..");
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const manifestPath = join(root, "verze-sluzeb.json");
if (!existsSync(manifestPath)) {
  console.error("CHYBA: chybí verze-sluzeb.json v kořeni stromu.");
  process.exit(1);
}
const manifest = readJson(manifestPath);

const parse = (v) => String(v).split(".").map(Number);
const cmp = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
const inRange = (v, range) =>
  range.split(" ").every((part) => {
    if (part.startsWith(">=")) return cmp(v, part.slice(2)) >= 0;
    if (part.startsWith("<=")) return cmp(v, part.slice(2)) <= 0;
    if (part.startsWith(">")) return cmp(v, part.slice(1)) > 0;
    if (part.startsWith("<")) return cmp(v, part.slice(1)) < 0;
    return cmp(v, part) === 0;
  });

const arg = process.argv[2];
if (arg === "--nastav") {
  const service = process.argv[3];
  const v = process.argv[4];
  if (!["aplikace", "backend"].includes(service) || !/^\d+\.\d+\.\d+$/.test(v ?? "")) {
    console.error("Použití: node scripts/kontrola-verze.mjs --nastav aplikace|backend X.Y.Z");
    process.exit(2);
  }
  const setJsonVersion = (rel) => {
    const p = join(root, rel);
    if (!existsSync(p)) return;
    const data = readJson(p);
    data.version = v;
    writeFileSync(p, JSON.stringify(data, null, 2) + "\n");
    console.log(`nastaveno ${rel} -> ${v}`);
  };
  if (service === "aplikace") {
    setJsonVersion("package.json");
    setJsonVersion("version.json");
    const cl = join(root, "src/data/version.ts");
    let t = readFileSync(cl, "utf8");
    t = t.replace(/APP_VERSION = "[^"]+"/, `APP_VERSION = "${v}"`);
    t = t.replace(/APP_VERSION_LABEL = "[^"]+"/, `APP_VERSION_LABEL = "${v} beta"`);
    writeFileSync(cl, t);
    console.log(`nastaveno src/data/version.ts -> ${v}`);
  } else {
    setJsonVersion("backend/package.json");
  }
  manifest.sluzby[service].verze = v;
  manifest.aktualizovano = new Date().toISOString().slice(0, 10);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`nastaveno verze-sluzeb.json ${service} -> ${v}`);
  console.log("Ručně doplň: changelog, kopie manifestu v ostatních stromech, sourozenecké stromy (spusť skript i tam), Android versionName/versionCode u aplikace, štítky webu u webu.");
  process.exit(0);
}

const problems = [];
const check = (label, actual, expected) => {
  console.log(`${actual ?? "???"}  ${label} (manifest: ${expected})`);
  if (actual !== expected) problems.push(`${label}: ${actual} != ${expected}`);
};
const jsonVersion = (p) => (existsSync(p) ? readJson(p).version : null);
const appVersion = (p) => {
  if (!existsSync(p)) return null;
  const m = readFileSync(p, "utf8").match(/APP_VERSION = "([^"]+)"/);
  return m ? m[1] : null;
};
const changelogHeading = (p) => {
  if (!existsSync(p)) return null;
  const m = readFileSync(p, "utf8").match(/^## (\d+\.\d+\.\d+)/m);
  return m ? m[1] : null;
};

const app = manifest.sluzby.aplikace.verze;
check("package.json (aplikace)", jsonVersion(join(root, "package.json")), app);
check("version.json (aplikace)", jsonVersion(join(root, "version.json")), app);
check("src/data/version.ts APP_VERSION", appVersion(join(root, "src/data/version.ts")), app);
check("CHANGELOG.md nadpis (aplikace)", changelogHeading(join(root, "CHANGELOG.md")), app);
if (existsSync(join(root, "backend", "package.json"))) {
  check("backend/package.json", jsonVersion(join(root, "backend", "package.json")), manifest.sluzby.backend.verze);
  const code = readJson(join(root, "backend", "package.json")).versionCode;
  if (code !== manifest.sluzby.aplikace.versionCode) {
    problems.push(`backend versionCode ${code} != aplikace ${manifest.sluzby.aplikace.versionCode}`);
  }
}
// Kopie manifestu musí být bajtově stejné.
const manifestText = readFileSync(manifestPath, "utf8");
for (const rel of ["backend/verze-sluzeb.json", "prezentace/verze-sluzeb.json"]) {
  const p = join(root, rel);
  if (existsSync(p) && readFileSync(p, "utf8") !== manifestText) {
    problems.push(`kopie manifestu ${rel} se liší`);
  }
}
// Web uvádí vlastní verzi v hlavičce CZ i SK.
for (const rel of ["prezentace/index.html", "prezentace/sk/index.html"]) {
  const p = join(root, rel);
  if (existsSync(p) && !readFileSync(p, "utf8").includes(`web ${manifest.sluzby.web.verze} beta`)) {
    problems.push(`${rel}: štítek verze webu nesedí s manifestem (${manifest.sluzby.web.verze})`);
  }
}
// Sourozenecké stromy, jsou-li vedle (v CI nejsou a přeskočí se).
for (const sib of ["maly-zachranar", "maly-zachranar-pwa"]) {
  const dir = join(parent, sib);
  if (dir === root || !existsSync(dir)) continue;
  check(`${sib}/package.json`, jsonVersion(join(dir, "package.json")), app);
  const sibManifest = join(dir, "verze-sluzeb.json");
  if (existsSync(sibManifest) && readFileSync(sibManifest, "utf8") !== manifestText) {
    problems.push(`kopie manifestu ${sib}/verze-sluzeb.json se liší`);
  }
}
const backendSib = join(parent, "maly-zachranar-backend");
if (existsSync(backendSib)) {
  check("maly-zachranar-backend/package.json", jsonVersion(join(backendSib, "package.json")), manifest.sluzby.backend.verze);
  const p = join(backendSib, "verze-sluzeb.json");
  if (existsSync(p) && readFileSync(p, "utf8") !== manifestText) problems.push("kopie manifestu backendu se liší");
}
const controlSib = join(parent, "synthesis-control");
if (existsSync(controlSib)) {
  check("synthesis-control/package.json", jsonVersion(join(controlSib, "package.json")), manifest.sluzby.control.verze);
  const p = join(controlSib, "verze-sluzeb.json");
  if (existsSync(p) && readFileSync(p, "utf8") !== manifestText) problems.push("kopie manifestu Controlu se liší");
}
const webSib = join(parent, "maly-zachranar-prezentace");
if (existsSync(webSib)) {
  const p = join(webSib, "verze-sluzeb.json");
  if (existsSync(p) && readFileSync(p, "utf8") !== manifestText) problems.push("kopie manifestu prezentace se liší");
}
// Kompatibilita kombinace.
for (const [name, svc] of Object.entries(manifest.sluzby)) {
  for (const [other, range] of Object.entries(manifest.kompatibilita)) {
    if (other === "poznamka" || other === name) continue;
    if (!inRange(svc.verze, range)) problems.push(`${name} ${svc.verze} mimo rozsah ${other} (${range})`);
  }
}

if (problems.length) {
  console.error("CHYBA:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`OK: samostatné verze služeb sedí s manifestem a kombinace je kompatibilní (aplikace ${app}, backend ${manifest.sluzby.backend.verze}, control ${manifest.sluzby.control.verze}, web ${manifest.sluzby.web.verze}).`);
