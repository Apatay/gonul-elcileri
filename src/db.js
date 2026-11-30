import seedProjects from './seed-projects.json';
import { DEFAULT_THEME } from './theme.js';
import { now } from './util.js';
import { DEFAULT_SHOP, SEED_PRODUCTS } from './shop-data.js';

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
  `CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, name TEXT NOT NULL, name_en TEXT, description TEXT, description_en TEXT, category TEXT, category_en TEXT, price TEXT, icon TEXT, image TEXT, status TEXT NOT NULL DEFAULT 'fikir', sort INTEGER NOT NULL DEFAULT 0, visible INTEGER NOT NULL DEFAULT 1, updated_at TEXT)`,
  `CREATE TABLE IF NOT EXISTS forms(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Yeni', note TEXT, created_at TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS consents(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, version TEXT NOT NULL, action TEXT NOT NULL, at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS consents_user ON consents(user_id, id)`,
  `CREATE TABLE IF NOT EXISTS riza_versions(version TEXT PRIMARY KEY, text TEXT NOT NULL, published_at TEXT NOT NULL, by TEXT)`,
  `CREATE TABLE IF NOT EXISTS presentations(id INTEGER PRIMARY KEY, title TEXT NOT NULL, data TEXT NOT NULL, author INTEGER, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT)`,
];

export const DEFAULT_NUMBERS = [
  { value: '14 yıl', label: 'kesintisiz saha deneyimi', value_en: '14 years', label_en: 'of continuous fieldwork' },
  { value: '1.700', label: 'aktif gönüllü', value_en: '1,700', label_en: 'active volunteers' },
  { value: '13', label: 'sosyal sorumluluk projesi', value_en: '', label_en: 'social responsibility projects' },
  { value: '', label: 'çocuğa ulaşıldı', value_en: '', label_en: 'children reached' },
  { value: '', label: 'ile yardım ulaştırıldı', value_en: '', label_en: 'provinces reached with aid' },
];

const SEED_PARTNERS = ['Kocaeli Üniversitesi', 'Kocaeli Büyükşehir Belediyesi', 'Türk Kızılay', 'Gençlik ve Spor Bakanlığı', 'Ulusal Gönüllülük Komitesi'];

let done = false;
export async function ensureDb(env) {
  if (done) return;
  await init(env);
  await migrate(env);
  done = true;
}

async function migrate(env) {
  const v = await env.DB.prepare(`SELECT value FROM settings WHERE key='schema'`).first();
  const ver = v ? +JSON.parse(v.value) : 1;
  if (ver < 2) await migrateV2(env);
  if (ver < 3) await migrateV3(env);
  if (ver < 4) await migrateV4(env);
}

// Sürüm 4: kullanıcı etiketleri (yalnızca panelde), açık rıza kayıtları, sunumlar; yöneticilere 'sunum' yetkisi
async function migrateV4(env) {
  const db = env.DB;
  try { await db.prepare(`ALTER TABLE users ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'`).run(); } catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; }
  const { results } = await db.prepare(`SELECT id, perms FROM users WHERE role='yonetici'`).all();
  const stmts = [];
  for (const u of results) {
    let p = [];
    try { p = JSON.parse(u.perms); } catch {}
    if (!p.includes('sunum')) stmts.push(db.prepare(`UPDATE users SET perms=? WHERE id=?`).bind(JSON.stringify([...p, 'sunum']), u.id));
  }
  stmts.push(db.prepare(`INSERT INTO settings(key,value) VALUES('schema','4') ON CONFLICT(key) DO UPDATE SET value='4'`));
  await db.batch(stmts);
}

// Sürüm 3: Destek Ol (ürünler) – sayfa gizli başlar, örnek ürün fikirleriyle
async function migrateV3(env) {
  const db = env.DB;
  const t = now();
  // 'shop' düz INSERT ve ilk sırada: aynı anda iki istek gelirse ikinci toplu işlem tümüyle geri alınır
  const stmts = [db.prepare(`INSERT INTO settings(key,value) VALUES('shop',?)`).bind(JSON.stringify(DEFAULT_SHOP))];
  SEED_PRODUCTS.forEach(([name, cat, desc, icon, status, name_en, cat_en, desc_en], i) => stmts.push(
    db.prepare(`INSERT INTO products(name,category,description,icon,status,name_en,category_en,description_en,sort,visible,updated_at) VALUES(?,?,?,?,?,?,?,?,?,1,?)`)
      .bind(name, cat, desc, icon, status, name_en, cat_en, desc_en, i * 10, t)));
  stmts.push(db.prepare(`INSERT INTO settings(key,value) VALUES('schema','3') ON CONFLICT(key) DO UPDATE SET value='3'`));
  try { await db.batch(stmts); } catch (e) {
    if (!/UNIQUE|constraint/i.test(String(e.message))) throw e;
  }
}

// Sürüm 2: İngilizce alanlar
async function migrateV2(env) {
  const db = env.DB;
  for (const sql of [`ALTER TABLE events ADD COLUMN en TEXT NOT NULL DEFAULT '{}'`, `ALTER TABLE partners ADD COLUMN note_en TEXT`, `ALTER TABLE partners ADD COLUMN name_en TEXT`]) {
    try { await db.prepare(sql).run(); } catch (e) { if (!/duplicate column/i.test(String(e.message))) throw e; }
  }
  const stmts = [];
  const { results } = await db.prepare(`SELECT slug, data FROM projects`).all();
  for (const r of results) {
    const seed = seedProjects.find((p) => p.slug === r.slug);
    let d = {};
    try { d = JSON.parse(r.data); } catch {}
    if (seed?.en && !d.en) { d.en = seed.en; stmts.push(db.prepare(`UPDATE projects SET data=? WHERE slug=?`).bind(JSON.stringify(d), r.slug)); }
  }
  const nums = await getSetting(env, 'numbers', null);
  if (Array.isArray(nums)) {
    const merged = nums.map((n) => {
      const def = DEFAULT_NUMBERS.find((x) => x.label === n.label);
      return { ...n, value_en: n.value_en ?? (def ? (n.value === def.value ? def.value_en || n.value : n.value) : ''), label_en: n.label_en ?? def?.label_en ?? '' };
    });
    stmts.push(db.prepare(`UPDATE settings SET value=? WHERE key='numbers'`).bind(JSON.stringify(merged)));
  }
  const ptr = { 'Kocaeli Üniversitesi': 'Kocaeli University', 'Kocaeli Büyükşehir Belediyesi': 'Kocaeli Metropolitan Municipality', 'Türk Kızılay': 'Turkish Red Crescent', 'Gençlik ve Spor Bakanlığı': 'Ministry of Youth and Sports', 'Ulusal Gönüllülük Komitesi': 'National Volunteering Committee' };
  for (const [tr, en] of Object.entries(ptr)) stmts.push(db.prepare(`UPDATE partners SET name_en=COALESCE(name_en, ?) WHERE name=?`).bind(en, tr));
  stmts.push(db.prepare(`INSERT INTO settings(key,value) VALUES('schema','2') ON CONFLICT(key) DO UPDATE SET value='2'`));
  await db.batch(stmts);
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
  let photos = [], en = {};
  try { photos = JSON.parse(r.photos || '[]'); } catch {}
  try { en = JSON.parse(r.en || '{}') || {}; } catch {}
  return { ...r, photos, en, consent: !!r.consent };
}
