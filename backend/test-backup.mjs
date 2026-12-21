/**
 * Adversariální testy zálohy a obnovy databáze (P1-04).
 *
 * scripts/backup.mjs se pouští jako samostatný proces s DATA_DIR
 * v dočasném adresáři. Ověřuje se hlavně to, co dřív chybělo:
 *  - flagy se neinterpretují jako cesty (--restore zaloha --force),
 *    neznámý/nadbytečný argument je chyba použití,
 *  - zdroj = cíl se odmítá i přes symlink a hardlink,
 *  - poškozená / cizí / novější (user_version) záloha se odmítne
 *    a cíl zůstane bajtově nedotčený,
 *  - obnova píše přes temp + atomický rename, před přepsáním
 *    vznikne záloha cíle a stale -wal/-shm po obnově nezůstanou,
 *  - záloha nikdy nepřepíše existující soubor ani samotnou DB.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import {
  existsSync,
  linkSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, "scripts", "backup.mjs");

function makeDb(path, { events = 1, userVersion = 0, wal = false } = {}) {
  const db = new DatabaseSync(path);
  if (wal) db.exec("PRAGMA journal_mode = WAL");
  db.exec(`
    CREATE TABLE events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL,
      scenario_id TEXT, app_version TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL,
      contact TEXT, publish_consent INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      decided_at TEXT);
    PRAGMA user_version = ${userVersion};
  `);
  const insert = db.prepare(
    "INSERT INTO events (type, app_version) VALUES ('test', '1.19.3')",
  );
  for (let i = 0; i < events; i += 1) insert.run();
  db.close();
}

function eventCount(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return db.prepare("SELECT COUNT(*) AS n FROM events").get().n;
  } finally {
    db.close();
  }
}

function run(dataDir, args, cwd = dataDir) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    env: { ...process.env, DATA_DIR: dataDir },
    encoding: "utf8",
  });
}

function withTmp(fn) {
  const dir = mkdtempSync(join(tmpdir(), "mz-backup-test-"));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("KNOWN_SCHEMA_VERSION souhlasí se SCHEMA_VERSION v server.mjs", async () => {
  const { KNOWN_SCHEMA_VERSION } = await import("./scripts/backup.mjs");
  const server = readFileSync(join(here, "server.mjs"), "utf8");
  const match = server.match(/export const SCHEMA_VERSION = (\d+)/);
  assert.ok(match, "server.mjs musí definovat SCHEMA_VERSION");
  assert.equal(KNOWN_SCHEMA_VERSION, Number(match[1]));
});

test("záloha vznikne, druhá na stejné místo se odmítne bez přepsání", () =>
  withTmp((dir) => {
    makeDb(join(dir, "maly-zachranar.db"), { events: 3 });
    const target = join(dir, "zaloha.db");
    const first = run(dir, [target]);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(eventCount(target), 3);
    const before = readFileSync(target);
    const second = run(dir, [target]);
    assert.notEqual(second.status, 0);
    assert.deepEqual(readFileSync(target), before);
  }));

test("záloha do samotné databáze (i přes symlink) se odmítne", () =>
  withTmp((dir) => {
    const dbPath = join(dir, "maly-zachranar.db");
    makeDb(dbPath, { events: 2 });
    const before = readFileSync(dbPath);
    assert.notEqual(run(dir, [dbPath]).status, 0);
    const link = join(dir, "odkaz.db");
    symlinkSync(dbPath, link);
    assert.notEqual(run(dir, [link]).status, 0);
    assert.deepEqual(readFileSync(dbPath), before);
    assert.equal(eventCount(dbPath), 2);
  }));

test("parsování flagů: neznámý flag, --force bez restore, nadbytečné argumenty", () =>
  withTmp((dir) => {
    makeDb(join(dir, "maly-zachranar.db"));
    for (const args of [
      ["--neznamy"],
      ["--force"],
      ["a.db", "b.db"],
      ["--restore"],
      ["--restore", "a.db", "b.db", "c.db"],
      ["--restore", "--restore", "a.db"],
      ["--restore", "a.db", "--force", "--force"],
      ["-x"],
    ]) {
      const res = run(dir, args);
      assert.equal(res.status, 2, `${args.join(" ")} → ${res.status} ${res.stderr}`);
    }
    // Žádný z pokusů nesmí vytvořit soubor pojmenovaný jako flag.
    assert.equal(existsSync(join(dir, "--force")), false);
    assert.equal(existsSync(join(dir, "a.db")), false);
  }));

test("--restore zaloha --force obnoví do výchozí DB, ne do souboru --force", () =>
  withTmp((dir) => {
    const dbPath = join(dir, "maly-zachranar.db");
    makeDb(dbPath, { events: 1 });
    const source = join(dir, "zaloha.db");
    makeDb(source, { events: 7 });
    const res = run(dir, ["--restore", source, "--force"]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(eventCount(dbPath), 7);
    assert.equal(existsSync(join(dir, "--force")), false);
    // Záloha předchozí databáze existuje a drží stará data.
    const pre = readdirSync(dir).filter((f) => f.includes(".pred-obnovou-"));
    assert.equal(pre.length, 1);
    assert.equal(eventCount(join(dir, pre[0])), 1);
    assert.match(res.stdout, /Záloha předchozí databáze:/);
  }));

test("obnova bez --force existující cíl nepřepíše", () =>
  withTmp((dir) => {
    const target = join(dir, "cil.db");
    makeDb(target, { events: 1 });
    const source = join(dir, "zaloha.db");
    makeDb(source, { events: 9 });
    const before = readFileSync(target);
    const res = run(dir, ["--restore", source, target]);
    assert.notEqual(res.status, 0);
    assert.deepEqual(readFileSync(target), before);
  }));

test("zdroj = cíl se odmítá: stejná cesta, symlink i hardlink", () =>
  withTmp((dir) => {
    const target = join(dir, "cil.db");
    makeDb(target, { events: 4 });
    const before = readFileSync(target);
    assert.notEqual(run(dir, ["--restore", target, target, "--force"]).status, 0);
    const sym = join(dir, "sym.db");
    symlinkSync(target, sym);
    assert.notEqual(run(dir, ["--restore", sym, target, "--force"]).status, 0);
    assert.notEqual(run(dir, ["--restore", target, sym, "--force"]).status, 0);
    const hard = join(dir, "hard.db");
    linkSync(target, hard);
    assert.notEqual(run(dir, ["--restore", hard, target, "--force"]).status, 0);
    assert.deepEqual(readFileSync(target), before);
    assert.equal(eventCount(target), 4);
  }));

test("poškozená, prázdná a cizí záloha se odmítne a cíl zůstane nedotčený", () =>
  withTmp((dir) => {
    const target = join(dir, "cil.db");
    makeDb(target, { events: 2 });
    const before = readFileSync(target);

    const garbage = join(dir, "garbage.db");
    writeFileSync(garbage, "tohle není databáze".repeat(100));
    assert.notEqual(run(dir, ["--restore", garbage, target, "--force"]).status, 0);

    const empty = join(dir, "empty.db");
    writeFileSync(empty, "");
    assert.notEqual(run(dir, ["--restore", empty, target, "--force"]).status, 0);

    const foreign = join(dir, "foreign.db");
    const db = new DatabaseSync(foreign);
    db.exec("CREATE TABLE neco (x TEXT); INSERT INTO neco VALUES ('a')");
    db.close();
    const res = run(dir, ["--restore", foreign, target, "--force"]);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /tabulku events/);

    assert.deepEqual(readFileSync(target), before);
    assert.equal(eventCount(target), 2);
    // Po neúspěšných obnovách nezůstávají temp adresáře.
    assert.deepEqual(
      readdirSync(dir).filter((f) => f.includes(".tmp-")),
      [],
    );
  }));

test("záloha s porušenou integritou se odmítne (integrity_check)", () =>
  withTmp((dir) => {
    const target = join(dir, "cil.db");
    makeDb(target, { events: 1 });
    const before = readFileSync(target);
    const source = join(dir, "poskozena.db");
    makeDb(source, { events: 50 });
    // Přepsat kus datové stránky uprostřed souboru.
    const bytes = readFileSync(source);
    const mid = Math.floor(bytes.length / 2);
    for (let i = 0; i < 64; i += 1) bytes[mid + i] = 0xff;
    writeFileSync(source, bytes);
    const res = run(dir, ["--restore", source, target, "--force"]);
    assert.notEqual(res.status, 0, res.stdout);
    assert.deepEqual(readFileSync(target), before);
  }));

test("novější user_version, než kód zná, se odmítne; starší projde", () =>
  withTmp((dir) => {
    const target = join(dir, "cil.db");
    makeDb(target, { events: 1 });
    const before = readFileSync(target);
    const newer = join(dir, "novejsi.db");
    makeDb(newer, { events: 5, userVersion: 99 });
    const res = run(dir, ["--restore", newer, target, "--force"]);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /user_version 99/);
    assert.deepEqual(readFileSync(target), before);

    const older = join(dir, "starsi.db");
    makeDb(older, { events: 6, userVersion: 0 });
    assert.equal(run(dir, ["--restore", older, target, "--force"]).status, 0);
    assert.equal(eventCount(target), 6);
  }));

test("obnova smaže stale -wal/-shm a zálohuje je s předchozím cílem", () =>
  withTmp((dir) => {
    const target = join(dir, "cil.db");
    makeDb(target, { events: 1, wal: true });
    // Simulace stale sidecarů po zastaveném serveru.
    writeFileSync(`${target}-wal`, "stale-wal");
    writeFileSync(`${target}-shm`, "stale-shm");
    const source = join(dir, "zaloha.db");
    makeDb(source, { events: 8 });
    const res = run(dir, ["--restore", source, target, "--force"]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(eventCount(target), 8);
    assert.equal(existsSync(`${target}-wal`), false);
    assert.equal(existsSync(`${target}-shm`), false);
    const pre = readdirSync(dir).filter((f) => f.includes(".pred-obnovou-"));
    assert.ok(pre.some((f) => f.endsWith("-wal")), "záloha cíle má obsahovat i -wal");
  }));

test("obnova do neexistujícího cíle v novém adresáři funguje bez --force", () =>
  withTmp((dir) => {
    const source = join(dir, "zaloha.db");
    makeDb(source, { events: 3 });
    const target = join(dir, "nova", "hluboko", "cil.db");
    const res = run(dir, ["--restore", source, target]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(eventCount(target), 3);
  }));

test("zdroj je adresář / cíl je adresář / zdroj neexistuje → chyba bez změny", () =>
  withTmp((dir) => {
    const target = join(dir, "cil.db");
    makeDb(target, { events: 1 });
    const before = readFileSync(target);
    assert.notEqual(run(dir, ["--restore", dir, target, "--force"]).status, 0);
    assert.notEqual(
      run(dir, ["--restore", join(dir, "chybi.db"), target, "--force"]).status,
      0,
    );
    const source = join(dir, "zaloha.db");
    makeDb(source, { events: 2 });
    assert.notEqual(run(dir, ["--restore", source, dir, "--force"]).status, 0);
    assert.deepEqual(readFileSync(target), before);
  }));

test("záloha z WAL databáze obsahuje i necheckpointované transakce", () =>
  withTmp((dir) => {
    const dbPath = join(dir, "maly-zachranar.db");
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL");
    db.exec(`
      CREATE TABLE events (id INTEGER PRIMARY KEY, type TEXT NOT NULL,
        scenario_id TEXT, app_version TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT 'x');
      CREATE TABLE feedback (id INTEGER PRIMARY KEY, text TEXT NOT NULL,
        contact TEXT, publish_consent INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT 'x');
      PRAGMA user_version = 0;
      INSERT INTO events (type, app_version) VALUES ('a', '1'), ('b', '1');
    `);
    // Spojení zůstává otevřené, WAL se necheckpointoval.
    try {
      const target = join(dir, "zaloha.db");
      const res = run(dir, [target]);
      assert.equal(res.status, 0, res.stderr);
      assert.equal(eventCount(target), 2);
    } finally {
      db.close();
    }
  }));
