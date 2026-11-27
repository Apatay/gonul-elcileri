import { HttpError, json, now, str, int, num, randomId, safeUrl, safeLink } from './util.js';
import {
  PERMS, ROLES, hashPassword, verifyPassword, checkPassword, normLogin, cleanPerms, createSession, clearCookie,
  currentUser, publicUser, can, need, rateLimit, recordAttempt,
} from './auth.js';
import { getSetting, setSetting, listProjects, rowToProject, rowToEvent, DEFAULT_NUMBERS } from './db.js';
import { DEFAULT_SHOP, SHOP_ICONS, SHOP_STATUS } from './shop-data.js';
import { DEFAULT_KVKK } from './kvkk.js';
import { normalizeTheme, PRESETS, DEFAULT_THEME, contrast } from './theme.js';

const MAX_MEDIA = 1_800_000;
const MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const FORM_STATUSES = ['Yeni', 'Görüşme planlandı', 'Teklif gönderildi', 'Anlaşıldı', 'Olumsuz', 'Arandı', 'Kabul edildi'];

async function body(req) {
  try { return await req.json(); } catch { throw new HttpError(400, 'Geçersiz istek.'); }
}

export async function handleApi(req, env, url) {
  const path = url.pathname.replace(/\/+$/, '');
  const method = req.method;
  const ip = req.headers.get('cf-connecting-ip') || 'yerel';

  // Siteden gelen formlar (oturumsuz)
  const fm = path.match(/^\/api\/form\/(gonullu|kurum|urun)$/);
  if (fm && method === 'POST') return publicForm(req, env, fm[1], ip);

  // Panel API: çapraz site isteklerine karşı özel başlık zorunlu
  if (method !== 'GET' && req.headers.get('x-panel') !== '1') throw new HttpError(403, 'Geçersiz istek kaynağı.');

  const user = await currentUser(req, env);

  if (path === '/api/setup' && method === 'GET') {
    const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users`).first();
    return json({ needed: r.n === 0 });
  }
  if (path === '/api/setup' && method === 'POST') return setup(req, env, ip);
  if (path === '/api/login' && method === 'POST') return login(req, env, ip);
  if (path === '/api/logout' && method === 'POST') {
    if (user) await env.DB.prepare(`DELETE FROM sessions WHERE id=?`).bind(user.sid).run();
    return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
  }
  if (path === '/api/me' && method === 'GET') {
    if (!user) return json({ user: null });
    const { sid, ...u } = user;
    return json({ user: u, perms: PERMS, roles: ROLES });
  }
  if (path === '/api/password' && method === 'POST') return changeOwnPassword(req, env, user);

  // Buradan sonrası oturum ister
  need(user);

  if (path === '/api/dashboard' && method === 'GET') return dashboard(env, user);
  if (path === '/api/media' && method === 'POST') return uploadMedia(req, env, user);

  // Etkinlikler
  if (path === '/api/events' && method === 'GET') return listEvents(env, user);
  if (path === '/api/events' && method === 'POST') return saveEvent(req, env, user, null);
  let m = path.match(/^\/api\/events\/(\d+)$/);
  if (m && method === 'PUT') return saveEvent(req, env, user, +m[1]);
  if (m && method === 'DELETE') return deleteEvent(env, user, +m[1]);

  // Projeler
  if (path === '/api/projects' && method === 'GET') return json({ projects: await listProjects(env, false) });
  if (path === '/api/projects' && method === 'POST') return saveProject(req, env, user, null);
  m = path.match(/^\/api\/projects\/([a-z0-9-]+)$/);
  if (m && method === 'PUT') return saveProject(req, env, user, m[1]);
  if (m && method === 'DELETE') {
    need(user, 'projects');
    await env.DB.prepare(`DELETE FROM projects WHERE slug=?`).bind(m[1]).run();
    return json({ ok: true });
  }

  // Ortaklar
  if (path === '/api/partners' && method === 'GET') {
    const { results } = await env.DB.prepare(`SELECT * FROM partners ORDER BY tier, sort, id`).all();
    return json({ partners: results });
  }
  if (path === '/api/partners' && method === 'POST') return savePartner(req, env, user, null);
  m = path.match(/^\/api\/partners\/(\d+)$/);
  if (m && method === 'PUT') return savePartner(req, env, user, +m[1]);
  if (m && method === 'DELETE') {
    need(user, 'projects');
    await env.DB.prepare(`DELETE FROM partners WHERE id=?`).bind(+m[1]).run();
    return json({ ok: true });
  }

  // KVKK aydınlatma metni
  if (path === '/api/kvkk' && method === 'GET') {
    need(user, 'appearance');
    return json({ kvkk: await getSetting(env, 'kvkk', null), defaults: DEFAULT_KVKK });
  }
  if (path === '/api/kvkk' && method === 'PUT') {
    need(user, 'appearance');
    const b = await body(req);
    const k = { tr: str(b.tr, 20000) || DEFAULT_KVKK.tr, en: str(b.en, 20000) || DEFAULT_KVKK.en, updated: { at: now(), by: user.name } };
    await setSetting(env, 'kvkk', k);
    return json({ ok: true, kvkk: k });
  }

  // Destek Ol (ürünler)
  if (path === '/api/shop' && method === 'GET') {
    need(user, 'projects');
    const { results } = await env.DB.prepare(`SELECT * FROM products ORDER BY sort, id`).all();
    return json({ shop: { ...DEFAULT_SHOP, ...(await getSetting(env, 'shop', DEFAULT_SHOP)) }, products: results, statuses: SHOP_STATUS });
  }
  if (path === '/api/shop' && method === 'PUT') {
    need(user, 'projects');
    const b = await body(req);
    const en = b.en || {};
    const shop = {
      published: b.published === true,
      title: str(b.title, 120) || DEFAULT_SHOP.title, intro: str(b.intro, 1200), note: str(b.note, 600),
      en: { title: str(en.title, 120), intro: str(en.intro, 1200), note: str(en.note, 600) },
      updated: { at: now(), by: user.name },
    };
    await setSetting(env, 'shop', shop);
    return json({ ok: true, shop });
  }
  if (path === '/api/products' && method === 'POST') return saveProduct(req, env, user, null);
  m = path.match(/^\/api\/products\/(\d+)$/);
  if (m && method === 'PUT') return saveProduct(req, env, user, +m[1]);
  if (m && method === 'DELETE') {
    need(user, 'projects');
    await env.DB.prepare(`DELETE FROM products WHERE id=?`).bind(+m[1]).run();
    return json({ ok: true });
  }

  // Rakamlar
  if (path === '/api/numbers' && method === 'GET') return numbers(env);
  if (path === '/api/numbers' && method === 'PUT') {
    need(user, 'numbers');
    const b = await body(req);
    const list = (Array.isArray(b.numbers) ? b.numbers : []).slice(0, 6).map((x) => ({ value: str(x.value, 30), label: str(x.label, 60), value_en: str(x.value_en, 30), label_en: str(x.label_en, 60) }));
    await setSetting(env, 'numbers', list);
    await setSetting(env, 'numbers_meta', { at: now(), by: user.name });
    return numbers(env);
  }

  // Formlar
  if (path === '/api/forms' && method === 'GET') {
    need(user, 'forms');
    // Saklama süresi: 1 yılı geçen form kayıtları silinir (aydınlatma metniyle uyumlu)
    await env.DB.prepare(`DELETE FROM forms WHERE created_at < ?`).bind(new Date(Date.now() - 365 * 864e5).toISOString()).run();
    const { results } = await env.DB.prepare(`SELECT * FROM forms ORDER BY id DESC LIMIT 500`).all();
    return json({ forms: results.map((r) => ({ ...r, data: JSON.parse(r.data) })), statuses: FORM_STATUSES });
  }
  m = path.match(/^\/api\/forms\/(\d+)$/);
  if (m && method === 'PUT') {
    need(user, 'forms');
    const b = await body(req);
    const status = FORM_STATUSES.includes(b.status) ? b.status : 'Yeni';
    await env.DB.prepare(`UPDATE forms SET status=?, note=? WHERE id=?`).bind(status, str(b.note, 2000), +m[1]).run();
    return json({ ok: true });
  }
  if (m && method === 'DELETE') {
    need(user, 'forms');
    await env.DB.prepare(`DELETE FROM forms WHERE id=?`).bind(+m[1]).run();
    return json({ ok: true });
  }

  // Kullanıcılar
  if (path === '/api/users' && method === 'GET') {
    need(user, 'users');
    const { results } = await env.DB.prepare(`SELECT * FROM users ORDER BY active DESC, role DESC, name`).all();
    return json({ users: results.map((u) => publicUser(u)) });
  }
  if (path === '/api/users' && method === 'POST') return createUser(req, env, user);
  m = path.match(/^\/api\/users\/(\d+)$/);
  if (m && method === 'PUT') return updateUser(req, env, user, +m[1]);
  m = path.match(/^\/api\/users\/(\d+)\/password$/);
  if (m && method === 'POST') {
    need(user, 'users');
    const b = await body(req);
    checkPassword(b.password);
    const { hash, salt } = await hashPassword(b.password);
    await env.DB.batch([
      env.DB.prepare(`UPDATE users SET pass=?, salt=?, must_change=? WHERE id=?`).bind(hash, salt, b.must_change === false ? 0 : 1, +m[1]),
      env.DB.prepare(`DELETE FROM sessions WHERE user_id=?`).bind(+m[1]),
    ]);
    return json({ ok: true });
  }

  // Görünüm
  if (path === '/api/theme' && method === 'GET') return json({ theme: normalizeTheme(await getSetting(env, 'theme', DEFAULT_THEME)), presets: PRESETS });
  if (path === '/api/theme' && method === 'PUT') {
    need(user, 'appearance');
    const b = await body(req);
    const t = normalizeTheme(b.theme || {});
    await setSetting(env, 'theme', t);
    return json({ theme: t, warnings: themeWarnings(t) });
  }

  throw new HttpError(404, 'Bulunamadı.');
}

function themeWarnings(t) {
  const w = [];
  if (contrast(t.p, '#FFFFFF') < 4.5) w.push('Ana renk, üzerindeki beyaz yazı için biraz açık.');
  if (contrast(t.a, '#FFFFFF') < 4.5) w.push('Vurgu rengi, buton yazısı için biraz açık.');
  if (contrast(t.pd, '#FFFFFF') < 4.5) w.push('Koyu ton yeterince koyu değil.');
  if (contrast(t.bg, '#13221C') < 7) w.push('Zemin rengi metin için biraz koyu.');
  return w;
}

async function setup(req, env, ip) {
  await rateLimit(env, 'setup:' + ip, 10, 15 * 60e3);
  const b = await body(req);
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM users`).first();
  if (r.n > 0) throw new HttpError(409, 'Kurulum zaten yapılmış. Giriş ekranını kullanın.');
  if (!env.SETUP_CODE || str(b.code, 100) !== env.SETUP_CODE) {
    await recordAttempt(env, 'setup:' + ip);
    throw new HttpError(403, 'Kurulum kodu hatalı.');
  }
  const name = str(b.name, 80);
  if (!name) throw new HttpError(400, 'Adınızı yazın.');
  const loginName = normLogin(b.login);
  checkPassword(b.password);
  const { hash, salt } = await hashPassword(b.password);
  const res = await env.DB.prepare(
    `INSERT INTO users(name,login,pass,salt,role,perms,active,must_change,created_at) VALUES(?,?,?,?,?,?,1,0,?)`
  ).bind(name, loginName, hash, salt, 'yonetici', JSON.stringify(ROLES.yonetici.perms), now()).run();
  const cookie = await createSession(env, res.meta.last_row_id);
  return json({ ok: true }, 200, { 'set-cookie': cookie });
}

async function login(req, env, ip) {
  const b = await body(req);
  const loginName = String(b.login || '').trim().toLowerCase().slice(0, 120);
  await rateLimit(env, 'login-ip:' + ip, 20, 15 * 60e3);
  await rateLimit(env, 'login:' + loginName, 8, 15 * 60e3);
  const u = await env.DB.prepare(`SELECT * FROM users WHERE login=? AND active=1`).bind(loginName).first();
  const ok = u ? await verifyPassword(String(b.password || ''), u) : (await hashPassword('x'), false);
  if (!ok) {
    await recordAttempt(env, 'login-ip:' + ip);
    await recordAttempt(env, 'login:' + loginName);
    throw new HttpError(401, 'Kullanıcı adı ya da şifre hatalı.');
  }
  const cookie = await createSession(env, u.id);
  return json({ ok: true, must_change: !!u.must_change }, 200, { 'set-cookie': cookie });
}

async function changeOwnPassword(req, env, user) {
  if (!user) throw new HttpError(401, 'Oturum açmanız gerekiyor.');
  const b = await body(req);
  const u = await env.DB.prepare(`SELECT * FROM users WHERE id=?`).bind(user.id).first();
  if (!(await verifyPassword(String(b.current || ''), u))) throw new HttpError(400, 'Mevcut şifre hatalı.');
  checkPassword(b.password);
  if (b.password === b.current) throw new HttpError(400, 'Yeni şifre eskisinden farklı olmalı.');
  const { hash, salt } = await hashPassword(b.password);
  await env.DB.batch([
    env.DB.prepare(`UPDATE users SET pass=?, salt=?, must_change=0 WHERE id=?`).bind(hash, salt, user.id),
    env.DB.prepare(`DELETE FROM sessions WHERE user_id=? AND id<>?`).bind(user.id, user.sid),
  ]);
  return json({ ok: true });
}

async function dashboard(env, user) {
  const q = (s, ...b) => env.DB.prepare(s).bind(...b).first();
  const [pending, published, mine, forms, users] = await Promise.all([
    q(`SELECT COUNT(*) AS n FROM events WHERE status='pending'`),
    q(`SELECT COUNT(*) AS n FROM events WHERE status='published'`),
    q(`SELECT COUNT(*) AS n FROM events WHERE author=? AND status<>'published'`, user.id),
    can(user, 'forms') ? q(`SELECT COUNT(*) AS n FROM forms WHERE status='Yeni'`) : null,
    can(user, 'users') ? q(`SELECT COUNT(*) AS n FROM users WHERE active=1`) : null,
  ]);
  let pendingList = [];
  if (can(user, 'publish')) {
    const { results } = await env.DB.prepare(
      `SELECT e.id,e.title,e.project,e.date,e.updated_at,u.name AS author_name FROM events e LEFT JOIN users u ON u.id=e.author WHERE e.status='pending' ORDER BY e.updated_at DESC LIMIT 20`
    ).all();
    pendingList = results;
  }
  return json({ pending: pending.n, published: published.n, mine: mine.n, newForms: forms?.n ?? null, users: users?.n ?? null, pendingList });
}

async function uploadMedia(req, env, user) {
  if (!['photos', 'projects', 'appearance'].some((p) => can(user, p))) throw new HttpError(403, 'Fotoğraf yükleme yetkiniz yok.');
  const mime = (req.headers.get('content-type') || '').split(';')[0].trim();
  if (!MIME[mime]) throw new HttpError(415, 'Yalnızca JPG, PNG veya WEBP yüklenebilir.');
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) throw new HttpError(400, 'Dosya boş.');
  if (buf.byteLength > MAX_MEDIA) throw new HttpError(413, 'Fotoğraf çok büyük (en fazla 1,8 MB).');
  const id = randomId(12) + '.' + MIME[mime];
  await env.DB.prepare(`INSERT INTO media(id,mime,data,size,owner,created_at) VALUES(?,?,?,?,?,?)`).bind(id, mime, buf, buf.byteLength, user.id, now()).run();
  return json({ id, url: '/media/' + id });
}

async function listEvents(env, user) {
  const all = can(user, 'publish');
  const { results } = await env.DB.prepare(
    `SELECT e.*, u.name AS author_name FROM events e LEFT JOIN users u ON u.id=e.author ${all ? '' : `WHERE e.author=?1 OR e.status='published'`} ORDER BY COALESCE(e.date,'') DESC, e.id DESC LIMIT 500`
  ).bind(...(all ? [] : [user.id])).all();
  return json({ events: results.map(rowToEvent) });
}

function canEditEvent(user, ev) {
  if (can(user, 'publish')) return true;
  return ev.author === user.id && can(user, 'edit_own') && ev.status !== 'published';
}

async function saveEvent(req, env, user, id) {
  need(user, 'content');
  const b = await body(req);
  let existing = null;
  if (id) {
    existing = await env.DB.prepare(`SELECT * FROM events WHERE id=?`).bind(id).first();
    if (!existing) throw new HttpError(404, 'Etkinlik bulunamadı.');
    if (!canEditEvent(user, existing)) throw new HttpError(403, 'Bu etkinliği düzenleme yetkiniz yok.');
  }
  const title = str(b.title, 140);
  if (!title) throw new HttpError(400, 'Başlık yazın.');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : null;
  const photos = (Array.isArray(b.photos) ? b.photos : []).map(String).filter((p) => /^[a-f0-9]{24}\.(jpg|png|webp)$/.test(p)).slice(0, 20);
  const oldPhotos = existing ? JSON.parse(existing.photos || '[]') : [];
  const added = photos.filter((p) => !oldPhotos.includes(p));
  if (added.length && !can(user, 'photos')) throw new HttpError(403, 'Fotoğraf yükleme yetkiniz yok.');
  if (photos.length && !b.consent) throw new HttpError(400, 'Fotoğraflar için çocuk koruma onayını işaretleyin.');

  let status = existing?.status || 'draft';
  if (b.action === 'draft') status = existing?.status === 'published' ? 'published' : 'draft';
  if (b.action === 'submit') status = can(user, 'publish') ? 'published' : 'pending';
  if (b.action === 'publish') { need(user, 'publish'); status = 'published'; }
  if (b.action === 'unpublish') { need(user, 'publish'); status = 'draft'; }
  if (b.action === 'reject') { need(user, 'publish'); status = 'draft'; }
  if (status === 'published' && !date) throw new HttpError(400, 'Yayınlamak için tarih seçin.');

  const vals = [
    title, str(b.project, 80) || null, date, str(b.place, 120), str(b.summary, 1200), str(b.body, 8000), str(b.hook, 200),
    int(b.volunteers), int(b.beneficiaries), str(b.beneficiary_label, 40), num(b.hours), JSON.stringify(photos), status, b.consent ? 1 : 0, now(),
  ];
  const publishedAt = status === 'published' ? existing?.published_at || now() : null;
  const be = b.en || {};
  const en = JSON.stringify({ title: str(be.title, 140), summary: str(be.summary, 1200), body: str(be.body, 8000), beneficiary_label: str(be.beneficiary_label, 40) });
  if (id) {
    await env.DB.prepare(
      `UPDATE events SET title=?,project=?,date=?,place=?,summary=?,body=?,hook=?,volunteers=?,beneficiaries=?,beneficiary_label=?,hours=?,photos=?,status=?,consent=?,updated_at=?,published_at=?,en=? WHERE id=?`
    ).bind(...vals, publishedAt, en, id).run();
    const removed = oldPhotos.filter((p) => !photos.includes(p));
    if (removed.length) await env.DB.batch(removed.map((p) => env.DB.prepare(`DELETE FROM media WHERE id=?`).bind(p)));
  } else {
    const r = await env.DB.prepare(
      `INSERT INTO events(title,project,date,place,summary,body,hook,volunteers,beneficiaries,beneficiary_label,hours,photos,status,consent,updated_at,published_at,author,created_at,en) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(...vals, publishedAt, user.id, now(), en).run();
    id = r.meta.last_row_id;
  }
  const ev = await env.DB.prepare(`SELECT * FROM events WHERE id=?`).bind(id).first();
  return json({ event: rowToEvent(ev) });
}

async function deleteEvent(env, user, id) {
  need(user, 'content');
  const ev = await env.DB.prepare(`SELECT * FROM events WHERE id=?`).bind(id).first();
  if (!ev) throw new HttpError(404, 'Etkinlik bulunamadı.');
  if (!canEditEvent(user, ev)) throw new HttpError(403, 'Bu etkinliği silme yetkiniz yok.');
  const photos = JSON.parse(ev.photos || '[]');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM events WHERE id=?`).bind(id),
    ...photos.map((p) => env.DB.prepare(`DELETE FROM media WHERE id=?`).bind(p)),
  ]);
  return json({ ok: true });
}

const PROJECT_FIELDS = {
  name: 120, area: 40, sdg: 60, summary: 300, card_stat: 60, cover: 200, cover_pos: 30, status_line: 80, lead: 600,
  problem: 3000, actions: 3000, goal: 1500, region: 300, volunteers: 30, hours: 30, beneficiaries: 30, supporters: 300,
  quote: 600, quote_by: 120, support_text: 300,
};

async function saveProject(req, env, user, slug) {
  need(user, 'projects');
  const b = await body(req);
  const data = {};
  let prev = {};
  if (slug) {
    const r = await env.DB.prepare(`SELECT * FROM projects WHERE slug=?`).bind(slug).first();
    if (!r) throw new HttpError(404, 'Proje bulunamadı.');
    prev = rowToProject(r);
  }
  for (const [k, max] of Object.entries(PROJECT_FIELDS)) data[k] = str(b[k], max);
  data.cover = safeUrl(b.cover);
  data.icon = prev.icon || '';
  data.color = prev.color || '';
  const rawStats = (Array.isArray(b.stats) ? b.stats : []).slice(0, 4).map((x) => ({ value: str(x.value, 20), label: str(x.label, 50), label_en: str(x.label_en, 50) })).filter((x) => x.value || x.label);
  data.stats = rawStats.map(({ value, label }) => ({ value, label }));
  const be = b.en || {};
  data.en = {};
  for (const k of ['name', 'summary', 'card_stat', 'sdg', 'status_line', 'lead', 'problem', 'actions', 'goal', 'support_text', 'quote']) data.en[k] = str(be[k], PROJECT_FIELDS[k] || 120);
  data.en.stat_labels = rawStats.map((x) => x.label_en);
  if (!data.name) throw new HttpError(400, 'Proje adını yazın.');
  const sort = int(b.sort) ?? prev.sort ?? 99;
  const visible = b.visible === false ? 0 : 1;
  if (!slug) {
    slug = data.name.toLocaleLowerCase('tr-TR')
      .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'proje';
    const exists = await env.DB.prepare(`SELECT 1 FROM projects WHERE slug=?`).bind(slug).first();
    if (exists) slug += '-' + randomId(2);
    await env.DB.prepare(`INSERT INTO projects(slug,data,sort,visible,updated_at) VALUES(?,?,?,?,?)`).bind(slug, JSON.stringify(data), sort, visible, now()).run();
  } else {
    await env.DB.prepare(`UPDATE projects SET data=?, sort=?, visible=?, updated_at=? WHERE slug=?`).bind(JSON.stringify(data), sort, visible, now(), slug).run();
  }
  const r = await env.DB.prepare(`SELECT * FROM projects WHERE slug=?`).bind(slug).first();
  return json({ project: rowToProject(r) });
}

async function savePartner(req, env, user, id) {
  need(user, 'projects');
  const b = await body(req);
  const name = str(b.name, 120);
  if (!name) throw new HttpError(400, 'Kurum adını yazın.');
  const tier = ['main', 'project', 'partner'].includes(b.tier) ? b.tier : 'partner';
  const vals = [name, tier, str(b.note, 120), safeUrl(b.logo), safeLink(b.url), int(b.sort) ?? 0, b.visible === false ? 0 : 1, str(b.name_en, 120) || null, str(b.note_en, 120) || null];
  if (id) await env.DB.prepare(`UPDATE partners SET name=?,tier=?,note=?,logo=?,url=?,sort=?,visible=?,name_en=?,note_en=? WHERE id=?`).bind(...vals, id).run();
  else await env.DB.prepare(`INSERT INTO partners(name,tier,note,logo,url,sort,visible,name_en,note_en) VALUES(?,?,?,?,?,?,?,?,?)`).bind(...vals).run();
  return json({ ok: true });
}

async function saveProduct(req, env, user, id) {
  need(user, 'projects');
  const b = await body(req);
  const name = str(b.name, 120);
  if (!name) throw new HttpError(400, 'Ürün adını yazın.');
  const status = SHOP_STATUS[b.status] ? b.status : 'fikir';
  const icon = SHOP_ICONS[b.icon] ? b.icon : 'gift';
  const vals = [name, str(b.name_en, 120) || null, str(b.description, 600), str(b.description_en, 600) || null, str(b.category, 60), str(b.category_en, 60) || null,
    str(b.price, 40), icon, safeUrl(b.image), status, int(b.sort) ?? 0, b.visible === false ? 0 : 1, now()];
  if (id) await env.DB.prepare(`UPDATE products SET name=?,name_en=?,description=?,description_en=?,category=?,category_en=?,price=?,icon=?,image=?,status=?,sort=?,visible=?,updated_at=? WHERE id=?`).bind(...vals, id).run();
  else await env.DB.prepare(`INSERT INTO products(name,name_en,description,description_en,category,category_en,price,icon,image,status,sort,visible,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(...vals).run();
  return json({ ok: true });
}

async function numbers(env) {
  const list = await getSetting(env, 'numbers', DEFAULT_NUMBERS);
  const meta = await getSetting(env, 'numbers_meta', null);
  const year = String(new Date().getFullYear());
  const auto = await env.DB.prepare(
    `SELECT COUNT(*) AS events, COALESCE(SUM(hours*COALESCE(volunteers,1)),0) AS hours, COALESCE(SUM(beneficiaries),0) AS beneficiaries, COALESCE(SUM(volunteers),0) AS volunteers FROM events WHERE status='published' AND substr(date,1,4)=?`
  ).bind(year).first();
  return json({ numbers: list, meta, auto: { ...auto, year } });
}

async function createUser(req, env, user) {
  need(user, 'users');
  const b = await body(req);
  const name = str(b.name, 80);
  if (!name) throw new HttpError(400, 'Ad soyad yazın.');
  const loginName = normLogin(b.login);
  checkPassword(b.password);
  const role = ROLES[b.role] ? b.role : 'gonullu';
  const perms = b.perms ? cleanPerms(b.perms) : ROLES[role].perms;
  const exists = await env.DB.prepare(`SELECT 1 FROM users WHERE login=?`).bind(loginName).first();
  if (exists) throw new HttpError(409, 'Bu kullanıcı adı / e-posta zaten kayıtlı.');
  const { hash, salt } = await hashPassword(b.password);
  await env.DB.prepare(
    `INSERT INTO users(name,login,pass,salt,role,perms,active,must_change,created_at) VALUES(?,?,?,?,?,?,1,?,?)`
  ).bind(name, loginName, hash, salt, role, JSON.stringify(perms), b.must_change === false ? 0 : 1, now()).run();
  return json({ ok: true });
}

async function updateUser(req, env, user, id) {
  need(user, 'users');
  const b = await body(req);
  const target = await env.DB.prepare(`SELECT * FROM users WHERE id=?`).bind(id).first();
  if (!target) throw new HttpError(404, 'Kullanıcı bulunamadı.');
  const name = str(b.name, 80) || target.name;
  const role = ROLES[b.role] ? b.role : target.role;
  const perms = b.perms ? cleanPerms(b.perms) : JSON.parse(target.perms);
  const active = b.active === false ? 0 : 1;
  if (id === user.id && (!active || !perms.includes('users'))) throw new HttpError(400, 'Kendi hesabınızı pasif yapamaz ya da kendi kullanıcı yönetimi yetkinizi kaldıramazsınız.');
  // Son yöneticiyi korumak
  if (!active || !perms.includes('users')) {
    const others = await env.DB.prepare(`SELECT perms FROM users WHERE active=1 AND id<>?`).bind(id).all();
    if (!others.results.some((u) => JSON.parse(u.perms).includes('users'))) throw new HttpError(400, 'En az bir aktif yönetici kalmalı.');
  }
  let loginName = target.login;
  if (b.login && b.login !== target.login) {
    loginName = normLogin(b.login);
    const exists = await env.DB.prepare(`SELECT 1 FROM users WHERE login=? AND id<>?`).bind(loginName, id).first();
    if (exists) throw new HttpError(409, 'Bu kullanıcı adı / e-posta zaten kayıtlı.');
  }
  const stmts = [env.DB.prepare(`UPDATE users SET name=?, login=?, role=?, perms=?, active=? WHERE id=?`).bind(name, loginName, role, JSON.stringify(perms), active, id)];
  if (!active) stmts.push(env.DB.prepare(`DELETE FROM sessions WHERE user_id=?`).bind(id));
  await env.DB.batch(stmts);
  return json({ ok: true });
}

const FORM_MSG = {
  tr: {
    bad: 'Form okunamadı.', name: 'Lütfen adınızı yazın.', email: 'Lütfen geçerli bir e-posta yazın.', company: 'Lütfen kurum adını yazın.',
    kvkk: 'Devam etmek için aydınlatma metnini okuduğunuzu işaretleyin.', thanks: 'Teşekkürler!',
    okKurum: 'Teşekkürler! Talebiniz bize ulaştı; en kısa sürede sizinle iletişime geçeceğiz.', okGonullu: 'Teşekkürler! Başvurun bize ulaştı; ekibimiz seninle iletişime geçecek.',
    okUrun: 'Teşekkürler! Ön talebin bize ulaştı; satış başladığında seninle iletişime geçeceğiz.',
    limit: 'Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.',
  },
  en: {
    bad: 'The form could not be read.', name: 'Please enter your name.', email: 'Please enter a valid email address.', company: 'Please enter your company name.',
    kvkk: 'Please confirm that you have read the privacy notice to continue.', thanks: 'Thank you!',
    okKurum: 'Thank you! We have received your request and will get back to you soon.', okGonullu: 'Thank you! We have received your application and our team will be in touch.',
    okUrun: 'Thank you! We have received your pre-order request and will contact you when sales begin.',
    limit: 'Too many attempts. Please try again a little later.',
  },
};

async function publicForm(req, env, kind, ip) {
  const wantsJson = req.headers.get('x-site') === '1';
  let fd;
  try { fd = await req.formData(); } catch { fd = null; }
  const lang = fd && fd.get('lang') === 'en' ? 'en' : 'tr';
  const M = FORM_MSG[lang];
  const BACK = { gonullu: ['/gonullu-ol', '/en/volunteer'], kurum: ['/kurumlar', '/en/corporate'], urun: ['/destek', '/en/support'] };
  const back = BACK[kind][lang === 'en' ? 1 : 0];
  const reply = (ok, message, status = 200) =>
    wantsJson ? json({ ok, message }, status) : Response.redirect(new URL(`${back}?${ok ? 'gonderildi=1' : 'hata=1'}#form`, req.url).toString(), 303);
  if (!fd) return reply(false, M.bad, 400);
  if (str(fd.get('website'))) return reply(true, M.thanks);
  try { await rateLimit(env, 'form:' + ip, 6, 60 * 60e3); } catch { return reply(false, M.limit, 429); }
  // Ölçülülük: her formda yalnızca gereken alanlar saklanır; fazladan gönderilen alanlar atılır
  const FIELDS = { gonullu: ['ad', 'eposta'], kurum: ['ad', 'eposta', 'kurum'], urun: ['ad', 'eposta', 'urun', 'adet'] };
  const data = {};
  for (const k of FIELDS[kind]) {
    const v = str(fd.get(k), 160);
    if (v && v !== 'Seçiniz') data[k] = v;
  }
  if (data.adet) data.adet = String(Math.min(99, Math.max(1, parseInt(data.adet, 10) || 1)));
  if (kind !== 'urun') {
    const alan = fd.getAll('alan').map((v) => str(v, 60)).filter((v) => v && v !== 'Seçiniz');
    if (alan.length) data.alan = alan.join(', ');
  }
  if (lang === 'en') data.dil = 'İngilizce site';
  if (!data.ad) return reply(false, M.name, 400);
  if (!data.eposta || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.eposta)) return reply(false, M.email, 400);
  if (kind === 'kurum' && !data.kurum) return reply(false, M.company, 400);
  if (!fd.get('kvkk')) return reply(false, M.kvkk, 400);
  await env.DB.prepare(`INSERT INTO forms(kind,data,status,created_at) VALUES(?,?,?,?)`).bind(kind, JSON.stringify(data), 'Yeni', now()).run();
  await recordAttempt(env, 'form:' + ip);
  return reply(true, kind === 'kurum' ? M.okKurum : kind === 'urun' ? M.okUrun : M.okGonullu);
}
