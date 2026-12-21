/**
 * Stažení APK z vlastního serveru (1.20.0): /download/metadata.json
 * a /download/bezpecne-se-samem.apk, metadata generovaná ze
 * souboru (verze/versionCode z binárního manifestu, SHA-256
 * a velikost z bajtů), přesný název + MIME, Range/HEAD, anonymní
 * součet stažení bez IP/UA/ID a fail-closed bez souboru / pro
 * cizí balíček. Syntetická APK se skládá tady v testu (ZIP +
 * binární AndroidManifest.xml), žádný binární fixture v repu.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const tmp = mkdtempSync(join(tmpdir(), "mz-apk-download-"));
const downloadDir = join(tmp, "download");
mkdirSync(downloadDir, { recursive: true });
process.env.DATA_DIR = join(tmp, "data");
process.env.APK_DOWNLOAD_DIR = downloadDir;
process.env.ADMIN_TOKEN = "test-admin-token";

/** Minimální binární AndroidManifest.xml (string pool UTF-16). */
function binaryManifest({ packageName, versionCode, versionName }) {
  const strings = ["manifest", "package", "versionCode", "versionName", packageName, versionName];
  const encoded = strings.map((s) => {
    const body = Buffer.from(s, "utf16le");
    const out = Buffer.alloc(2 + body.length + 2);
    out.writeUInt16LE(s.length, 0);
    body.copy(out, 2);
    return out;
  });
  const offsets = [];
  let cursor = 0;
  for (const e of encoded) { offsets.push(cursor); cursor += e.length; }
  const poolHeaderSize = 28;
  const stringsStart = poolHeaderSize + strings.length * 4;
  const poolSize = stringsStart + cursor;
  const pool = Buffer.alloc(poolSize);
  pool.writeUInt16LE(0x0001, 0);
  pool.writeUInt16LE(poolHeaderSize, 2);
  pool.writeUInt32LE(poolSize, 4);
  pool.writeUInt32LE(strings.length, 8);
  pool.writeUInt32LE(0, 12);
  pool.writeUInt32LE(0, 16); // flags: UTF-16
  pool.writeUInt32LE(stringsStart, 20);
  pool.writeUInt32LE(0, 24);
  offsets.forEach((o, i) => pool.writeUInt32LE(o, poolHeaderSize + i * 4));
  let at = stringsStart;
  for (const e of encoded) { e.copy(pool, at); at += e.length; }

  const attrs = [
    { name: 1, raw: 4, type: 0x03, data: 4 },
    { name: 2, raw: 0xffffffff, type: 0x10, data: versionCode },
    { name: 3, raw: 5, type: 0x03, data: 5 },
  ];
  const elementSize = 36 + attrs.length * 20;
  const element = Buffer.alloc(elementSize);
  element.writeUInt16LE(0x0102, 0);
  element.writeUInt16LE(16, 2);
  element.writeUInt32LE(elementSize, 4);
  element.writeUInt32LE(0, 8); // lineNumber
  element.writeUInt32LE(0xffffffff, 12); // comment
  element.writeUInt32LE(0xffffffff, 16); // ns
  element.writeUInt32LE(0, 20); // name = manifest
  element.writeUInt16LE(20, 24); // attributeStart
  element.writeUInt16LE(20, 26); // attributeSize
  element.writeUInt16LE(attrs.length, 28);
  attrs.forEach((attr, i) => {
    const p = 36 + i * 20;
    element.writeUInt32LE(0xffffffff, p);
    element.writeUInt32LE(attr.name, p + 4);
    element.writeUInt32LE(attr.raw, p + 8);
    element.writeUInt16LE(8, p + 12);
    element[p + 14] = 0;
    element[p + 15] = attr.type;
    element.writeUInt32LE(attr.data, p + 16);
  });

  const total = 8 + pool.length + element.length;
  const out = Buffer.alloc(total);
  out.writeUInt16LE(0x0003, 0);
  out.writeUInt16LE(8, 2);
  out.writeUInt32LE(total, 4);
  pool.copy(out, 8);
  element.copy(out, 8 + pool.length);
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** ZIP jen se stored položkami (stačí pro čtení manifestu). */
function zipStored(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + data.length;
  }
  const centralSize = centrals.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, ...centrals, eocd]);
}

function writeApk(manifest) {
  const apk = zipStored([
    ["AndroidManifest.xml", binaryManifest(manifest)],
    ["classes.dex", Buffer.from("synteticka-apk-pro-test-stahovani", "utf8")],
  ]);
  writeFileSync(join(downloadDir, "bezpecne-se-samem.apk"), apk);
  return apk;
}

const { createApp } = await import("./server.mjs");
const { resetApkMetadataCache } = await import("./server/apkDownload.mjs");
const app = createApp();
const server = await new Promise((resolve) => {
  const s = app.listen(0, "127.0.0.1", () => resolve(s));
});
const base = `http://127.0.0.1:${server.address().port}`;

test.after(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

test("bez nasazeného souboru se APK nenabízí (404, apkUrl null)", async () => {
  resetApkMetadataCache();
  const meta = await fetch(`${base}/download/metadata.json`);
  assert.equal(meta.status, 404);
  assert.equal((await meta.json()).available, false);
  const file = await fetch(`${base}/download/bezpecne-se-samem.apk`);
  assert.equal(file.status, 404);
  const version = await (await fetch(`${base}/api/version`)).json();
  assert.equal(version.apkUrl, null);
  assert.equal(version.apk, null);
  assert.equal(version.apkSha256, null);
});

test("metadata se generují ze souboru a /api/version je nese", async () => {
  const apk = writeApk({
    packageName: "cz.tatovacesta.malyzachranar",
    versionCode: 12008,
    versionName: "1.20.4",
  });
  resetApkMetadataCache();
  const sha256 = createHash("sha256").update(apk).digest("hex");
  const metaRes = await fetch(`${base}/download/metadata.json`);
  assert.equal(metaRes.status, 200);
  const meta = await metaRes.json();
  assert.equal(meta.ok, true);
  assert.equal(meta.available, true);
  assert.equal(meta.fileName, "bezpecne-se-samem.apk");
  assert.equal(meta.packageName, "cz.tatovacesta.malyzachranar");
  assert.equal(meta.version, "1.20.4");
  assert.equal(meta.versionCode, 12008);
  assert.equal(meta.sizeBytes, apk.length);
  assert.equal(meta.sha256, sha256);
  assert.equal(meta.downloadUrl, "https://zachranar.tatovacesta.cz/download/bezpecne-se-samem.apk");
  assert.equal(meta.metadataUrl, "https://zachranar.tatovacesta.cz/download/metadata.json");

  const version = await (await fetch(`${base}/api/version`)).json();
  // Backend 1.20.9, testovací APK fixture 1.20.4/12008: version je
  // vydání backendu, versionCode i apkVersion jdou ze souboru
  // APK, takže Androidu se aktualizace falešně nenabídne.
  assert.equal(version.version, "1.20.10");
  assert.equal(version.apkVersion, "1.20.4");
  assert.equal(version.versionCode, 12008);
  assert.equal(version.apkUrl, meta.downloadUrl);
  assert.equal(version.apkSha256, sha256);
  assert.equal(version.apkSizeBytes, apk.length);
  assert.equal(version.apk.versionCode, 12008);
});

test("stažení: přesný název, MIME, tělo, Range, HEAD a anonymní součet", async () => {
  const apk = writeApk({
    packageName: "cz.tatovacesta.malyzachranar",
    versionCode: 12008,
    versionName: "1.20.4",
  });
  resetApkMetadataCache();
  const before = await (await fetch(`${base}/api/stats/summary`)).json();

  const head = await fetch(`${base}/download/bezpecne-se-samem.apk`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "application/vnd.android.package-archive");
  assert.equal(
    head.headers.get("content-disposition"),
    'attachment; filename="bezpecne-se-samem.apk"',
  );
  assert.equal(Number(head.headers.get("content-length")), apk.length);

  const range = await fetch(`${base}/download/bezpecne-se-samem.apk`, {
    headers: { range: "bytes=2-5" },
  });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get("content-range"), `bytes 2-5/${apk.length}`);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), apk.subarray(2, 6));

  const badRange = await fetch(`${base}/download/bezpecne-se-samem.apk`, {
    headers: { range: `bytes=${apk.length + 10}-` },
  });
  assert.equal(badRange.status, 416);

  const full = await fetch(`${base}/download/bezpecne-se-samem.apk`, {
    headers: { "user-agent": "testovaci-agent-ktery-se-nesmi-ulozit" },
  });
  assert.equal(full.status, 200);
  assert.deepEqual(Buffer.from(await full.arrayBuffer()), apk);

  // Součet vzrostl právě o 1 (jen plný GET; HEAD/Range/416 ne).
  const after = await (await fetch(`${base}/api/stats/summary`)).json();
  assert.equal(after.apkDownloads, before.apkDownloads + 1);
});

test("cizí balíček v download adresáři se veřejně neservíruje", async () => {
  writeApk({
    packageName: "cz.priklad.cizi-aplikace",
    versionCode: 99999,
    versionName: "9.9.9",
  });
  resetApkMetadataCache();
  const meta = await fetch(`${base}/download/metadata.json`);
  assert.equal(meta.status, 404);
  const file = await fetch(`${base}/download/bezpecne-se-samem.apk`);
  assert.equal(file.status, 404);
  const version = await (await fetch(`${base}/api/version`)).json();
  assert.equal(version.apkUrl, null);
});
