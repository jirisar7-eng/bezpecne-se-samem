import { test } from "node:test";
import assert from "node:assert/strict";
import {
  APK_DOWNLOAD_URL,
  androidVersionCode,
  checkApkUpdate,
  clientPlatform,
  downloadAndInstallApkUpdate,
  isAndroidShell,
  openExternalHttps,
  parseApkUpdate,
  printCurrentPage,
  saveBlobDownload,
  type AndroidBridge,
} from "../src/lib/androidShell";
import { sttSupported } from "../src/lib/stt";

/**
 * Android obal 1.20.0 (versionCode 12004): detekce jen bridge + UA,
 * platforma android pro Control/licence, aktualizace APK jen
 * z /api/version s adresou /download a SHA-256, export/tisk přes bridge, hlasový
 * vstup v APK vypnutý.
 */

const UA = "Mozilla/5.0 (Linux; Android 14) BezpecneSeSamemAndroid/1.20.0";
const bridge: AndroidBridge = {
  getPlatform: () => "android",
  getVersionCode: () => 12004,
  getVersionName: () => "1.20.0",
};

test("detekce APK vyžaduje bridge i UA značku", () => {
  assert.equal(isAndroidShell({ bridge, userAgent: UA }), true);
  assert.equal(clientPlatform({ bridge, userAgent: UA }), "android");
  assert.equal(androidVersionCode({ bridge, userAgent: UA }), 12004);
  // Samotná UA značka (web) ani samotný objekt nestačí.
  assert.equal(isAndroidShell({ bridge: null, userAgent: UA }), false);
  assert.equal(isAndroidShell({ bridge, userAgent: "Mozilla/5.0 Chrome" }), false);
  assert.equal(clientPlatform({ bridge: null, userAgent: "Mozilla/5.0 Chrome" }), "web");
  assert.equal(androidVersionCode({ bridge: null, userAgent: UA }), null);
});

const SHA = "a".repeat(64);

test("aktualizace APK jen při vyšším versionCode, adrese /download a SHA-256", () => {
  const ok = {
    version: "1.21.0",
    versionCode: 12100,
    apkUrl: APK_DOWNLOAD_URL,
    apkSha256: SHA,
    apkSizeBytes: 123456,
  };
  assert.deepEqual(parseApkUpdate(ok, 12004), {
    version: "1.21.0",
    versionCode: 12100,
    apkUrl: APK_DOWNLOAD_URL,
    sha256: SHA,
    sizeBytes: 123456,
    waveId: null,
    releaseNotes: { cs: [], sk: [] },
    minSupportedVersionCode: null,
  });
  // Metadata vnořená v apk (z nasazeného souboru) platí taky.
  assert.equal(
    parseApkUpdate(
      { version: "1.21.0", versionCode: 12100, apkUrl: APK_DOWNLOAD_URL, apk: { sha256: SHA, sizeBytes: 7 } },
      12004,
    )?.sha256,
    SHA,
  );
  assert.equal(parseApkUpdate({ ...ok, versionCode: 12004 }, 12004), null);
  assert.equal(parseApkUpdate({ ...ok, apkUrl: "" }, 12004), null);
  assert.equal(parseApkUpdate({ ...ok, apkUrl: null }, 12004), null);
  // Cizí adresa ani stará cesta v kořenu webu se nenabídne.
  assert.equal(parseApkUpdate({ ...ok, apkUrl: "https://example.cz/download/bezpecne-se-samem.apk" }, 12004), null);
  assert.equal(parseApkUpdate({ ...ok, apkUrl: "https://zachranar.tatovacesta.cz/bezpecne-se-samem-1.21.0.apk" }, 12004), null);
  assert.equal(parseApkUpdate({ ...ok, apkUrl: "http://zachranar.tatovacesta.cz/download/bezpecne-se-samem.apk" }, 12004), null);
  // Bez platného otisku souboru se aktualizace nenabízí.
  assert.equal(parseApkUpdate({ ...ok, apkSha256: null }, 12004), null);
  assert.equal(parseApkUpdate({ ...ok, apkSha256: "kratky" }, 12004), null);
  assert.equal(parseApkUpdate(null, 12004), null);
  assert.equal(parseApkUpdate({ version: "1.21.0" }, 12004), null);
});

test("stažení aktualizace jde v APK přes nativní bridge s hashem", () => {
  const calls: Array<[string, string, number, string]> = [];
  const env = {
    bridge: {
      ...bridge,
      downloadAndInstallUpdate: (u: string, sha: string, code: number, lang: string) => {
        calls.push([u, sha, code, lang]);
        return true;
      },
    },
    userAgent: UA,
  };
  const update = { version: "1.21.0", versionCode: 12100, apkUrl: APK_DOWNLOAD_URL, sha256: SHA, sizeBytes: null, waveId: null, releaseNotes: { cs: [], sk: [] }, minSupportedVersionCode: null };
  assert.equal(downloadAndInstallApkUpdate(update, "sk", env), true);
  assert.deepEqual(calls, [[APK_DOWNLOAD_URL, SHA, 12100, "sk"]]);
  // Mimo APK se nativní instalace nespustí.
  assert.equal(downloadAndInstallApkUpdate(update, "cs", { bridge: null, userAgent: UA }), false);
});

test("checkApkUpdate čte nejdřív společná metadata, pak legacy /api/version", async () => {
  const urls: string[] = [];
  const fetchOk = (async (url: string) => {
    urls.push(String(url));
    return {
      ok: true,
      json: async () => ({ version: "1.21.0", versionCode: 12100, apkUrl: APK_DOWNLOAD_URL, apkSha256: SHA }),
    };
  }) as unknown as typeof fetch;
  const update = await checkApkUpdate(fetchOk, "", 12004);
  assert.equal(update?.versionCode, 12100);
  // Legacy odpověď z /api/version projde i z adresy metadat;
  // bez metadat (404) se zkusí /api/version jako fallback.
  assert.deepEqual(urls, ["https://soubory.tatovacesta.cz/bezpecne-se-samem/metadata.json"]);
  const urls404: string[] = [];
  const fetch404 = (async (url: string) => {
    urls404.push(String(url));
    if (String(url).includes("metadata.json")) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, json: async () => ({ version: "1.21.0", versionCode: 12100, apkUrl: APK_DOWNLOAD_URL, apkSha256: SHA }) };
  }) as unknown as typeof fetch;
  assert.equal((await checkApkUpdate(fetch404, "", 12004))?.versionCode, 12100);
  assert.deepEqual(urls404, [
    "https://soubory.tatovacesta.cz/bezpecne-se-samem/metadata.json",
    "/api/version",
  ]);
  const fetchFail = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
  assert.equal(await checkApkUpdate(fetchFail, "", 12004), null);
});

test("export a tisk jdou v APK přes nativní bridge", async () => {
  const saved: Array<[string, string, string]> = [];
  let printed = false;
  const env = {
    bridge: {
      ...bridge,
      saveFile: (b64: string, name: string, mime: string) => { saved.push([b64, name, mime]); return true; },
      printPage: () => { printed = true; return true; },
    },
    userAgent: UA,
  };
  const ok = await saveBlobDownload(new Blob(['{"a":1}'], { type: "application/json" }), "export.json", env);
  assert.equal(ok, true);
  assert.equal(saved.length, 1);
  assert.equal(Buffer.from(saved[0][0], "base64").toString(), '{"a":1}');
  assert.equal(saved[0][1], "export.json");
  assert.equal(printCurrentPage(env), true);
  assert.equal(printed, true);
});

test("openExternalHttps pouští jen https", () => {
  const opened: string[] = [];
  const env = { bridge: { ...bridge, openExternalUrl: (u: string) => { opened.push(u); return true; } }, userAgent: UA };
  assert.equal(openExternalHttps("https://zachranar.tatovacesta.cz/a.apk", env), true);
  assert.equal(openExternalHttps("http://zachranar.tatovacesta.cz/a.apk", env), false);
  assert.equal(openExternalHttps("javascript:alert(1)", env), false);
  assert.deepEqual(opened, ["https://zachranar.tatovacesta.cz/a.apk"]);
});

test("hlasový vstup je v APK vypnutý i kdyby WebView STT nabízelo", () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const prevWindow = g.window;
  const prevNavigator = g.navigator;
  try {
    g.window = { BezpecneSeSamemAndroid: bridge, SpeechRecognition: class {} };
    Object.defineProperty(g, "navigator", { value: { userAgent: UA }, configurable: true });
    assert.equal(sttSupported(), false);
  } finally {
    g.window = prevWindow;
    Object.defineProperty(g, "navigator", { value: prevNavigator, configurable: true });
  }
});

test("Synthesis Updater 1.20.7: společný kontrakt vč. waveId a poznámek CZ/SK", () => {
  const metadata = {
    productId: "bezpecne-se-samem",
    versionName: "1.20.7",
    versionCode: 12011,
    apkUrl: "https://soubory.tatovacesta.cz/bezpecne-se-samem/bezpecne-se-samem-1.20.7.apk",
    sha256: SHA,
    sizeBytes: 10485760,
    waveId: "SYN-VLNA-2026-12-01",
    releaseNotes: { cs: ["Aktualizace za PINem"], sk: ["Aktualizácia za PINom"] },
    minSupportedVersionCode: 12000,
  };
  const update = parseApkUpdate(metadata, 12010);
  assert.equal(update?.version, "1.20.7");
  assert.equal(update?.waveId, "SYN-VLNA-2026-12-01");
  assert.deepEqual(update?.releaseNotes.sk, ["Aktualizácia za PINom"]);
  assert.equal(update?.minSupportedVersionCode, 12000);
  // Cizí produkt, nesedící verze v adrese a cizí server se odmítnou.
  assert.equal(parseApkUpdate({ ...metadata, productId: "samovy-minihry" }, 12010), null);
  assert.equal(parseApkUpdate({ ...metadata,
    apkUrl: "https://soubory.tatovacesta.cz/bezpecne-se-samem/bezpecne-se-samem-1.20.6.apk" }, 12010), null);
  assert.equal(parseApkUpdate({ ...metadata,
    apkUrl: "https://example.cz/bezpecne-se-samem-1.20.7.apk" }, 12010), null);
  // Špatná waveId se zahodí, aktualizace dál platí bez označení vlny.
  assert.equal(parseApkUpdate({ ...metadata, waveId: "vlna" }, 12010)?.waveId, null);
});
