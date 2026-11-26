import seedProjects from './seed-projects.json';
import { DEFAULT_THEME } from './theme.js';
import { now } from './util.js';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, login TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, salt TEXT NOT NULL, role TEXT NOT NULL, perms TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, must_change INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_login TEXT)`,
  `CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS attempts(key TEXT NOT NULL, ts INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS attempts_key ON attempts(key, ts)`,
  `CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, mime TEXT NOT NULL, data BLOB NOT NULL, size INTEGER, owner INTEGER, created_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS projects(slug TEXT PRIMARY KEY, data TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, title TEXT NOT NULL, project TEXT, date TEXT, place TEXT, summary TEXT, body TEXT, hook TEXT, volunteers INTEGER, beneficiaries INTEGER, beneficiary_label TEXT, hours REAL, photos TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL, author INTEGER, consent INTEGER NOT NULL DEFAULT 0, created_at TEXT, updated_at TEXT, published_at TEXT)`,
  `CREATE INDEX IF NOT EXISTS events_status ON events(status, date)`,
  `CREATE TABLE IF NOT EXISTS partners(id INTEGER PRIMARY KEY, name TEXT NOT NULL, tier TEXT NOT NULL, note TEXT, logo TEXT, url TEXT, sort INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS forms(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Yeni', note TEXT, created_at TEXT NOT NULL)`,
];

export const DEFAULT_NUMBERS = [
  { value: '14 yıl', label: 'kesintisiz saha deneyimi' },
  { value: '1.700', label: 'aktif gönüllü' },
  { value: '13', label: 'sosyal sorumluluk projesi' },
  { value: '', label: 'çocuğa ulaşıldı' },
  { value: '', label: 'ile yardım ulaştırıldı' },
];

const SEED_PARTNERS = ['Kocaeli Üniversitesi', 'Kocaeli Büyükşehir Belediyesi', 'Türk Kızılay', 'Gençlik ve Spor Bakanlığı', 'Ulusal Gönüllülük Komitesi'];

let done = false;
export async function ensureDb(env) {
  if (done) return;
  await init(env);
  done = true;
}

async function init(env) {
  const db = env.DB;
  await db.batch(SCHEMA.map((s) => db.prepare(s)));
  const seeded = await db.prepare(`SELECT value FROM settings WHERE key='seeded'`).first();
  if (seeded) return;
  const t = now();
  // 'seeded' ilk sırada ve düz INSERT: aynı anda iki kurulum olursa ikincisi tümüyle geri alınır
  const stmts = [
    db.prepare(`INSERT INTO settings(key,value) VALUES('seeded',?)`).bind(t),
    db.prepare(`INSERT OR IGNORE INTO settings(key,value) VALUES('theme',?)`).bind(JSON.stringify(DEFAULT_THEME)),
    db.prepare(`INSERT OR IGNORE INTO settings(key,value) VALUES('numbers',?)`).bind(JSON.stringify(DEFAULT_NUMBERS)),
  ];
  for (const p of seedProjects) {
    const { slug, sort, ...data } = p;
    stmts.push(db.prepare(`INSERT OR IGNORE INTO projects(slug,data,sort,visible,updated_at) VALUES(?,?,?,1,?)`).bind(slug, JSON.stringify(data), sort, t));
  }
  SEED_PARTNERS.forEach((name, i) => stmts.push(db.prepare(`INSERT INTO partners(name,tier,sort,visible) VALUES(?,?,?,1)`).bind(name, 'partner', i)));
  try { await db.batch(stmts); } catch (e) {
    if (!String(e.message).includes('UNIQUE')) throw e;
  }
}

export async function getSetting(env, key, fallback) {
  const r = await env.DB.prepare(`SELECT value FROM settings WHERE key=?`).bind(key).first();
  if (!r) return fallback;
  try { return JSON.parse(r.value); } catch { return fallback; }
}

export function setSetting(env, key, value) {
  return env.DB.prepare(`INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(key, JSON.stringify(value)).run();
}

export function rowToProject(r) {
  let d = {};
  try { d = JSON.parse(r.data); } catch {}
  return { slug: r.slug, sort: r.sort, visible: !!r.visible, updated_at: r.updated_at, ...d };
}

export async function listProjects(env, onlyVisible) {
  const { results } = await env.DB.prepare(`SELECT * FROM projects ${onlyVisible ? 'WHERE visible=1' : ''} ORDER BY sort, slug`).all();
  return results.map(rowToProject);
}

export function rowToEvent(r) {
  let photos = [];
  try { photos = JSON.parse(r.photos || '[]'); } catch {}
  return { ...r, photos, consent: !!r.consent };
}
