// Yedek al / geri yükle. Ağır iş tarayıcıda yapılır (ZIP oluşturma/okuma); sunucu küçük parçalarla çalışır,
// böylece ücretsiz plandaki istek başına işlemci sınırına takılmaz.
import { HttpError, json, now } from './util.js';
import { need } from './auth.js';

// Yedeklenen tablolar (oturumlar ve giriş denemeleri hariç). Sıra: geri yüklemede kullanıcılar en sona kalır.
export const BACKUP_TABLES = ['settings', 'projects', 'events', 'partners', 'products', 'forms', 'riza_versions', 'presentations', 'consents', 'activities', 'participations', 'certificates', 'points', 'periods', 'thanks', 'awards', 'users'];
const SKIP_SETTINGS = new Set(['schema']);
const PAGE = 200;

async function columns(env, table) {
  const { results } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  return results.map((c) => c.name);
}

export async function handleBackup(req, env, user, path, url) {
  const method = req.method;
  need(user, 'users');

  // Özet: tablo satır sayıları ve fotoğraf listesi (veri değil, sadece bilgi)
  if (path === '/api/yedek' && method === 'GET') {
    const counts = {};
    for (const t of BACKUP_TABLES) counts[t] = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first()).n;
    const { results: media } = await env.DB.prepare(`SELECT id, mime, size, owner, created_at FROM media ORDER BY created_at, id`).all();
    const schema = (await env.DB.prepare(`SELECT value FROM settings WHERE key='schema'`).first())?.value || null;
    let dbBytes = null;
    try { dbBytes = (await env.DB.prepare(`SELECT 1`).run()).meta?.size_after ?? null; } catch {}
    return json({ schema, counts, media, dbBytes, tables: BACKUP_TABLES });
  }

  // Bir tablonun satırları, sayfa sayfa
  let m = path.match(/^\/api\/yedek\/tablo\/([a-z_]+)$/);
  if (m && method === 'GET') {
    const t = m[1];
    if (!BACKUP_TABLES.includes(t)) throw new HttpError(404, 'Bilinmeyen tablo.');
    const offset = Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10) || 0);
    const { results } = await env.DB.prepare(`SELECT * FROM ${t} ORDER BY rowid LIMIT ? OFFSET ?`).bind(PAGE, offset).all();
    return json({ rows: results, next: results.length === PAGE ? offset + PAGE : null });
  }

  // Geri yükleme: bir tablonun satırları (first=true ise tablo önce boşaltılır)
  if (path === '/api/yedek/geri/tablo' && method === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (b.confirm !== 'GERİ YÜKLE') throw new HttpError(400, 'Onay ifadesi eksik.');
    const t = b.table;
    if (!BACKUP_TABLES.includes(t)) throw new HttpError(400, 'Bilinmeyen tablo.');
    const rows = Array.isArray(b.rows) ? b.rows : [];
    if (rows.length > 500) throw new HttpError(413, 'Parça çok büyük.');
    const cols = await columns(env, t);
    const stmts = [];
    if (b.first) stmts.push(t === 'settings' ? env.DB.prepare(`DELETE FROM settings WHERE key <> 'schema'`) : env.DB.prepare(`DELETE FROM ${t}`));
    for (const r of rows) {
      if (!r || typeof r !== 'object') continue;
      if (t === 'settings' && SKIP_SETTINGS.has(r.key)) continue;
      const keys = cols.filter((c) => c in r);
      if (!keys.length) continue;
      stmts.push(env.DB.prepare(`INSERT OR REPLACE INTO ${t}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`).bind(...keys.map((k) => (r[k] === undefined ? null : r[k]))));
    }
    if (t === 'users') stmts.push(env.DB.prepare(`DELETE FROM sessions`));
    if (stmts.length) await env.DB.batch(stmts);
    return json({ ok: true, written: rows.length });
  }

  // Geri yükleme: fotoğraflar (önce eskiler silinir, sonra tek tek gönderilir)
  if (path === '/api/yedek/geri/medya-temizle' && method === 'POST') {
    const b = await req.json().catch(() => ({}));
    if (b.confirm !== 'GERİ YÜKLE') throw new HttpError(400, 'Onay ifadesi eksik.');
    await env.DB.prepare(`DELETE FROM media`).run();
    return json({ ok: true });
  }
  m = path.match(/^\/api\/yedek\/geri\/medya\/([a-f0-9]{24}\.(?:jpg|png|webp))$/);
  if (m && method === 'PUT') {
    if (req.headers.get('x-confirm') !== 'GERI-YUKLE') throw new HttpError(400, 'Onay ifadesi eksik.');
    const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[m[1].split('.').pop()];
    const buf = await req.arrayBuffer();
    if (!buf.byteLength) throw new HttpError(400, 'Dosya boş.');
    if (buf.byteLength > 5_000_000) throw new HttpError(413, 'Fotoğraf çok büyük.');
    const owner = parseInt(req.headers.get('x-owner') || '', 10);
    await env.DB.prepare(`INSERT OR REPLACE INTO media(id,mime,data,size,owner,created_at) VALUES(?,?,?,?,?,?)`)
      .bind(m[1], mime, buf, buf.byteLength, Number.isFinite(owner) ? owner : null, req.headers.get('x-created') || now()).run();
    return json({ ok: true });
  }

  throw new HttpError(404, 'Bulunamadı.');
}
