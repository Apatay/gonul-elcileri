// Üye sistemi: profil ve karne, davet, faaliyet ve yoklama (değişen QR), sertifika, puan, teşekkür dönemi, ödüller, raporlar
import { HttpError, json, now, str, num, randomId, sha256 } from './util.js';
import { need, can, hashPassword, checkPassword, normLogin, createSession, rateLimit, recordAttempt } from './auth.js';
import { getSetting, setSetting, listProjects } from './db.js';
import { queueMail } from './mail.js';

const body = async (req) => { try { return await req.json(); } catch { throw new HttpError(400, 'Geçersiz istek.'); } };
const J = (v, d) => { try { const x = JSON.parse(v ?? ''); return x ?? d; } catch { return d; } };
// Faaliyet saatleri Türkiye saatiyle "YYYY-MM-DDTHH:MM" olarak saklanır
const trMs = (s) => (s ? Date.parse(String(s).length <= 16 ? `${s}:00+03:00` : s) : NaN);
const cleanDT = (v) => { const s = str(v, 16); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) throw new HttpError(400, 'Tarih ve saat geçersiz.'); return s; };
const cleanDate = (v) => { const s = str(v, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, 'Tarih geçersiz.'); return s; };
const ids = (v) => [...new Set((Array.isArray(v) ? v : []).map((x) => parseInt(x, 10)).filter((x) => x > 0))].slice(0, 500);
const chunks = (a, n = 80) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const inList = (a) => a.map(() => '?').join(',');

export const SKILLS = ['Fotoğraf', 'Video çekim', 'Video kurgu', 'Grafik tasarım', 'Sosyal medya', 'Yazı ve içerik', 'Çocuklarla atölye', 'Müzik', 'Organizasyon', 'Sunum ve konuşma', 'İngilizce', 'Yazılım', 'İlk yardım', 'Araç kullanabilir'];
const MEMBER_STATUS = { aktif: 'Aktif', mezun: 'Mezun', pasif: 'Pasif' };
const PART_STATUS = ['kayitli', 'yedek', 'geldi', 'gelmedi', 'iptal'];
const PART_ROLE = { gonullu: 'Gönüllü', lider: 'Ekip lideri', sorumlu: 'Sorumlu' };
const QR_STEP = 10; // QR her 10 saniyede değişir; okutma için 2 adım (20-30 sn) tolerans
const INVITE_DAYS = 30;

// ---------- yardımcılar ----------
async function projectNames(env) {
  const m = {};
  for (const p of await listProjects(env, false)) m[p.slug] = p.name;
  return m;
}
async function qrToken(secret, id, step) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}:${step}`)));
  return [...sig.slice(0, 9)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function profileOf(u) {
  const p = J(u.profile, {});
  return {
    school: str(p.school, 120), department: str(p.department, 120), city: str(p.city, 60), bio: str(p.bio, 600),
    skills: Array.isArray(p.skills) ? p.skills.map((x) => str(x, 40)).filter(Boolean).slice(0, 20) : [],
    interests: Array.isArray(p.interests) ? p.interests.map((x) => str(x, 80)).filter(Boolean).slice(0, 20) : [],
  };
}
const certCode = () => {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(10));
  return [...b].map((x) => A[x % A.length]).join('').replace(/(.{5})(.{5})/, '$1-$2');
};
async function canManageActivity(user, act) {
  return can(user, 'faaliyet') || J(act.responsible, []).includes(user.id);
}
async function getActivity(env, id) {
  const a = await env.DB.prepare(`SELECT * FROM activities WHERE id=?`).bind(id).first();
  if (!a) throw new HttpError(404, 'Faaliyet bulunamadı.');
  return a;
}
function activityOut(a) {
  const { qr_secret, ...r } = a;
  return { ...r, responsible: J(a.responsible, []), self_signup: !!a.self_signup, walkin: !!a.walkin };
}
async function promoteWaitlist(env, act, origin) {
  if (!act.capacity) return;
  const n = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM participations WHERE activity_id=? AND status IN ('kayitli','geldi')`).bind(act.id).first()).n;
  if (n >= act.capacity) return;
  const w = await env.DB.prepare(`SELECT p.id, u.id AS uid, u.name, u.login, u.email FROM participations p JOIN users u ON u.id=p.user_id WHERE p.activity_id=? AND p.status='yedek' ORDER BY p.id LIMIT ?`).bind(act.id, act.capacity - n).all();
  for (const r of w.results) {
    await env.DB.prepare(`UPDATE participations SET status='kayitli', updated_at=? WHERE id=?`).bind(now(), r.id).run();
    if (act.status === 'acik' && trMs(act.starts_at) > Date.now()) await queueMail(env, { template: 'yedek', user: { id: r.uid, name: r.name, login: r.login, email: r.email }, data: actMail(act), origin });
  }
}
const actMail = (a) => ({ title: a.title, starts_at: a.starts_at, place: a.place });

// Katılım istatistikleri ve rozetler (onaylı saat = tamamlanmış faaliyette "geldi")
async function statsFor(env, userIds) {
  const out = new Map();
  const blank = () => ({ attended: 0, hours: 0, pending_hours: 0, registered: 0, absent: 0, projects: new Set(), leader: 0, points: 0, thanks: 0, awards: [] });
  for (const id of userIds) out.set(id, blank());
  for (const part of chunks(userIds)) {
    const { results: ps } = await env.DB.prepare(
      `SELECT p.user_id, p.status, p.role, p.hours, a.hours AS ah, a.status AS ast, a.project FROM participations p JOIN activities a ON a.id=p.activity_id WHERE p.user_id IN (${inList(part)})`
    ).bind(...part).all();
    for (const p of ps) {
      const s = out.get(p.user_id);
      if (p.status === 'geldi') {
        s.attended++;
        const h = p.hours ?? p.ah ?? 0;
        if (p.ast === 'tamamlandi') s.hours += h; else s.pending_hours += h;
        if (p.project) s.projects.add(p.project);
        if (p.role !== 'gonullu') s.leader++;
      } else if (p.status === 'gelmedi') s.absent++;
      else if (p.status === 'kayitli' || p.status === 'yedek') s.registered++;
    }
    const { results: pts } = await env.DB.prepare(`SELECT user_id, SUM(amount) AS t FROM points WHERE user_id IN (${inList(part)}) GROUP BY user_id`).bind(...part).all();
    for (const r of pts) out.get(r.user_id).points = r.t || 0;
    const { results: th } = await env.DB.prepare(`SELECT to_user, COUNT(*) AS n FROM thanks WHERE hidden=0 AND to_user IN (${inList(part)}) GROUP BY to_user`).bind(...part).all();
    for (const r of th) out.get(r.to_user).thanks = r.n;
    const { results: aw } = await env.DB.prepare(`SELECT user_id, title, created_at FROM awards WHERE user_id IN (${inList(part)}) ORDER BY created_at DESC`).bind(...part).all();
    for (const r of aw) out.get(r.user_id).awards.push({ title: r.title, created_at: r.created_at });
  }
  for (const s of out.values()) { s.projects = s.projects.size; s.hours = Math.round(s.hours * 10) / 10; s.pending_hours = Math.round(s.pending_hours * 10) / 10; s.badges = badges(s); }
  return out;
}
function badges(s) {
  const b = [];
  const add = (key, name, ok, note) => ok && b.push({ key, name, note });
  add('ilk', 'İlk adım', s.attended >= 1, 'İlk faaliyetine katıldı');
  add('f10', 'Düzenli gönüllü', s.attended >= 10, '10 faaliyete katıldı');
  add('f25', 'Gönül elçisi', s.attended >= 25, '25 faaliyete katıldı');
  add('s25', '25 saat', s.hours >= 25, '25 saat onaylı gönüllülük');
  add('s50', '50 saat', s.hours >= 50, '50 saat onaylı gönüllülük');
  add('s100', '100 saat', s.hours >= 100, '100 saat onaylı gönüllülük');
  add('p3', 'Çok yönlü', s.projects >= 3, '3 farklı projede görev aldı');
  add('lider', 'Ekip lideri', s.leader >= 1, 'Bir faaliyette ekip lideri ya da sorumlu oldu');
  add('tesekkur', 'Gönüllerin teşekkürü', s.thanks >= 5, '5 teşekkür aldı');
  if (s.awards.length) add('odul', s.awards[0].title, true, 'Yönetim tarafından seçildi');
  return b;
}

// ---------- ana yönlendirici ----------
export async function handleMembers(req, env, user, path, url, ip) {
  const method = req.method;
  let m;

  // ===== herkese açık =====
  if ((m = path.match(/^\/api\/dogrula\/([A-Z0-9-]{8,14})$/)) && method === 'GET') {
    await rateLimit(env, 'verify:' + ip, 60, 10 * 60e3);
    await recordAttempt(env, 'verify:' + ip);
    const c = await env.DB.prepare(`SELECT * FROM certificates WHERE code=?`).bind(m[1]).first();
    if (!c) return json({ valid: false });
    const pn = await projectNames(env);
    return json({ valid: !c.revoked_at, revoked: !!c.revoked_at, code: c.code, name: c.name, title: c.title, kind: c.kind, project: pn[c.project] || null, hours: c.hours, issued_on: c.issued_on });
  }
  if ((m = path.match(/^\/api\/davet\/([a-f0-9]{48})$/)) && method === 'GET') {
    await rateLimit(env, 'invite:' + ip, 30, 15 * 60e3);
    const u = await env.DB.prepare(`SELECT name, login, invite_expires FROM users WHERE invite_hash=? AND active=1`).bind(await sha256(m[1])).first();
    if (!u || u.invite_expires < Date.now()) { await recordAttempt(env, 'invite:' + ip); throw new HttpError(404, 'Davet bağlantısı geçersiz ya da süresi dolmuş. Yöneticinizden yeni bağlantı isteyin.'); }
    return json({ name: u.name, login: u.login });
  }
  if (path === '/api/davet' && method === 'POST') {
    await rateLimit(env, 'invite:' + ip, 30, 15 * 60e3);
    const b = await body(req);
    const token = str(b.token, 60);
    checkPassword(b.password);
    const u = /^[a-f0-9]{48}$/.test(token) && (await env.DB.prepare(`SELECT id, invite_expires FROM users WHERE invite_hash=? AND active=1`).bind(await sha256(token)).first());
    if (!u || u.invite_expires < Date.now()) { await recordAttempt(env, 'invite:' + ip); throw new HttpError(404, 'Davet bağlantısı geçersiz ya da süresi dolmuş.'); }
    const { hash, salt } = await hashPassword(b.password);
    await env.DB.prepare(`UPDATE users SET pass=?, salt=?, must_change=0, invite_hash=NULL, invite_expires=NULL WHERE id=?`).bind(hash, salt, u.id).run();
    const cookie = await createSession(env, u.id);
    return json({ ok: true }, 200, { 'set-cookie': cookie });
  }

  if (!path.match(/^\/api\/(ben|faaliyet-kayit|yoklama|tesekkur|uye-ara|sertifika|uyeler|faaliyetler|sertifikalar|sertifika-ayar|puanlar|donemler|tesekkurler|oduller|raporlar)(\/|$)/)) return null;
  need(user);

  // ===== üyenin kendisi =====
  if (path === '/api/ben' && method === 'GET') {
    const u = await env.DB.prepare(`SELECT * FROM users WHERE id=?`).bind(user.id).first();
    const st = (await statsFor(env, [user.id])).get(user.id);
    const pn = await projectNames(env);
    const { results: parts } = await env.DB.prepare(
      `SELECT p.status, p.role, p.hours, p.checkin_at, a.id AS activity_id, a.title, a.project, a.starts_at, a.place, a.hours AS ah, a.status AS ast FROM participations p JOIN activities a ON a.id=p.activity_id WHERE p.user_id=? ORDER BY a.starts_at DESC LIMIT 300`
    ).bind(user.id).all();
    const { results: certs } = await env.DB.prepare(`SELECT code, title, kind, project, hours, issued_on, revoked_at FROM certificates WHERE user_id=? ORDER BY issued_on DESC`).bind(user.id).all();
    const { results: pts } = await env.DB.prepare(`SELECT amount, reason, created_at FROM points WHERE user_id=? ORDER BY created_at DESC LIMIT 100`).bind(user.id).all();
    const { results: th } = await env.DB.prepare(`SELECT t.message, t.created_at, p.title AS period FROM thanks t JOIN periods p ON p.id=t.period_id WHERE t.to_user=? AND t.hidden=0 ORDER BY t.created_at DESC LIMIT 100`).bind(user.id).all();
    return json({
      me: { id: u.id, name: u.name, login: u.login, email: u.email, phone: u.phone, member_status: u.member_status, created_at: u.created_at, profile: profileOf(u) },
      stats: st, skills: SKILLS, projects: pn,
      participations: parts.map((p) => ({ ...p, project_name: pn[p.project] || null, approved: p.ast === 'tamamlandi' && p.status === 'geldi', hours: p.status === 'geldi' ? p.hours ?? p.ah : null })),
      certificates: certs.map((c) => ({ ...c, project_name: pn[c.project] || null })), points: pts, thanks: th,
    });
  }
  if (path === '/api/ben' && method === 'PUT') {
    const b = await body(req);
    const p = profileOf({ profile: JSON.stringify(b.profile || {}) });
    const phone = str(b.phone, 30).replace(/[^\d+()\s-]/g, '');
    await env.DB.prepare(`UPDATE users SET profile=?, phone=? WHERE id=?`).bind(JSON.stringify(p), phone || null, user.id).run();
    return json({ ok: true, profile: p });
  }
  if (path === '/api/ben/faaliyetler' && method === 'GET') {
    const pn = await projectNames(env);
    const since = new Date(Date.now() - 864e5 + 3 * 3600e3).toISOString().slice(0, 16);
    const { results: acts } = await env.DB.prepare(
      `SELECT a.*, (SELECT COUNT(*) FROM participations x WHERE x.activity_id=a.id AND x.status IN ('kayitli','geldi')) AS taken,
       (SELECT status FROM participations y WHERE y.activity_id=a.id AND y.user_id=?) AS my_status
       FROM activities a WHERE a.status='acik' AND a.starts_at>=? ORDER BY a.starts_at LIMIT 100`
    ).bind(user.id, since).all();
    const { results: mine } = await env.DB.prepare(`SELECT id, title, starts_at, status, responsible FROM activities WHERE status='acik' ORDER BY starts_at DESC LIMIT 300`).all();
    const managed = mine.filter((a) => J(a.responsible, []).includes(user.id)).map(({ responsible, ...a }) => a);
    return json({ upcoming: acts.filter((a) => a.self_signup || a.my_status).map((a) => ({ ...activityOut(a), project_name: pn[a.project] || null })), managed });
  }
  if ((m = path.match(/^\/api\/faaliyet-kayit\/(\d+)$/))) {
    const act = await getActivity(env, +m[1]);
    const mine = await env.DB.prepare(`SELECT * FROM participations WHERE activity_id=? AND user_id=?`).bind(act.id, user.id).first();
    if (method === 'POST') {
      if (act.status !== 'acik' || !act.self_signup) throw new HttpError(400, 'Bu faaliyete kendiniz kaydolamazsınız.');
      if (trMs(act.starts_at) < Date.now()) throw new HttpError(400, 'Faaliyet başladı; kayıt kapandı.');
      if (mine && mine.status !== 'iptal') return json({ ok: true, status: mine.status });
      const taken = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM participations WHERE activity_id=? AND status IN ('kayitli','geldi')`).bind(act.id).first()).n;
      const status = act.capacity && taken >= act.capacity ? 'yedek' : 'kayitli';
      await env.DB.prepare(`INSERT INTO participations(activity_id,user_id,status,created_at,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(activity_id,user_id) DO UPDATE SET status=excluded.status, updated_at=excluded.updated_at`).bind(act.id, user.id, status, now(), now()).run();
      const me = await env.DB.prepare(`SELECT id, name, login, email FROM users WHERE id=?`).bind(user.id).first();
      await queueMail(env, { template: 'kayit', user: me, data: { ...actMail(act), status }, origin: url.origin });
      return json({ ok: true, status });
    }
    if (method === 'DELETE') {
      if (!mine || !['kayitli', 'yedek'].includes(mine.status)) throw new HttpError(400, 'İptal edilecek bir kaydınız yok.');
      if (trMs(act.starts_at) < Date.now()) throw new HttpError(400, 'Faaliyet başladı; kayıt iptal edilemez. Sorumluya haber verin.');
      await env.DB.prepare(`UPDATE participations SET status='iptal', updated_at=? WHERE id=?`).bind(now(), mine.id).run();
      await promoteWaitlist(env, act, url.origin);
      return json({ ok: true, status: 'iptal' });
    }
  }
  if (path === '/api/yoklama' && method === 'POST') {
    await rateLimit(env, 'checkin:' + user.id, 20, 10 * 60e3);
    await recordAttempt(env, 'checkin:' + user.id);
    const b = await body(req);
    const act = await getActivity(env, parseInt(b.a, 10) || 0);
    const t = str(b.t, 40);
    const step = Math.floor(Date.now() / 1000 / QR_STEP);
    let ok = false;
    for (const s of [step, step - 1, step - 2]) if (t === (await qrToken(act.qr_secret, act.id, s))) ok = true;
    if (!ok) throw new HttpError(400, 'Kodun süresi doldu. Ekranda görünen yeni kodu okutun.');
    if (act.status !== 'acik') throw new HttpError(400, 'Bu faaliyetin yoklaması kapalı.');
    const start = trMs(act.starts_at), end = act.ends_at ? trMs(act.ends_at) : start + 12 * 3600e3;
    if (Date.now() < start - 3 * 3600e3 || Date.now() > end + 3 * 3600e3) throw new HttpError(400, 'Yoklama yalnızca faaliyet günü, faaliyet saatlerinde yapılabilir.');
    const mine = await env.DB.prepare(`SELECT * FROM participations WHERE activity_id=? AND user_id=?`).bind(act.id, user.id).first();
    if (mine?.status === 'geldi') return json({ ok: true, already: true, title: act.title });
    if (!mine || mine.status === 'iptal') {
      if (!act.walkin) throw new HttpError(403, 'Bu faaliyetin listesinde değilsiniz. Faaliyet sorumlusuna başvurun.');
      await env.DB.prepare(`INSERT INTO participations(activity_id,user_id,status,checkin_at,checkin_method,note,created_at,updated_at) VALUES(?,?,'geldi',?,'qr','Listede yoktu, QR ile katıldı',?,?) ON CONFLICT(activity_id,user_id) DO UPDATE SET status='geldi', checkin_at=excluded.checkin_at, checkin_method='qr', note=excluded.note, updated_at=excluded.updated_at`)
        .bind(act.id, user.id, now(), now(), now()).run();
      return json({ ok: true, walkin: true, title: act.title });
    }
    await env.DB.prepare(`UPDATE participations SET status='geldi', checkin_at=?, checkin_method='qr', updated_at=? WHERE id=?`).bind(now(), now(), mine.id).run();
    return json({ ok: true, title: act.title });
  }
  if (path === '/api/uye-ara' && method === 'GET') {
    const q = str(url.searchParams.get('q'), 60).toLocaleLowerCase('tr-TR');
    if (q.length < 2) return json({ items: [] });
    const staff = can(user, 'uyeler') || can(user, 'faaliyet') || can(user, 'takdir');
    const self = url.searchParams.get('ben') === '1' && staff;
    const { results } = await env.DB.prepare(`SELECT id, name, login FROM users WHERE active=1 AND (id<>? OR ?) AND (lower(name) LIKE ? OR (? AND lower(login) LIKE ?)) ORDER BY name LIMIT 20`)
      .bind(user.id, self ? 1 : 0, `%${q}%`, staff ? 1 : 0, `%${q}%`).all();
    return json({ items: results.map((r) => (staff ? r : { id: r.id, name: r.name })) });
  }
  if (path === '/api/tesekkur' && method === 'GET') {
    const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    const period = await env.DB.prepare(`SELECT * FROM periods WHERE status='acik' AND starts_at<=? AND ends_at>=? ORDER BY starts_at DESC LIMIT 1`).bind(today, today).first();
    if (!period) return json({ period: null });
    const { results: given } = await env.DB.prepare(`SELECT t.id, t.message, t.created_at, u.name AS to_name FROM thanks t JOIN users u ON u.id=t.to_user WHERE t.period_id=? AND t.from_user=? ORDER BY t.id`).bind(period.id, user.id).all();
    return json({ period, given, left: Math.max(0, period.thanks_limit - given.length) });
  }
  if (path === '/api/tesekkur' && method === 'POST') {
    const b = await body(req);
    const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    const period = await env.DB.prepare(`SELECT * FROM periods WHERE status='acik' AND starts_at<=? AND ends_at>=? ORDER BY starts_at DESC LIMIT 1`).bind(today, today).first();
    if (!period) throw new HttpError(400, 'Şu an açık bir teşekkür dönemi yok.');
    const to = parseInt(b.to, 10);
    const message = str(b.message, 300);
    if (!to || to === user.id) throw new HttpError(400, 'Teşekkür edeceğiniz kişiyi seçin.');
    if (message.length < 15) throw new HttpError(400, 'Neden teşekkür ettiğinizi en az bir cümleyle yazın.');
    const n = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM thanks WHERE period_id=? AND from_user=?`).bind(period.id, user.id).first()).n;
    if (n >= period.thanks_limit) throw new HttpError(400, `Bu dönemde en fazla ${period.thanks_limit} teşekkür verebilirsiniz.`);
    const target = await env.DB.prepare(`SELECT id FROM users WHERE id=? AND active=1`).bind(to).first();
    if (!target) throw new HttpError(404, 'Kişi bulunamadı.');
    try {
      await env.DB.prepare(`INSERT INTO thanks(period_id,from_user,to_user,message,created_at) VALUES(?,?,?,?,?)`).bind(period.id, user.id, to, message, now()).run();
    } catch (e) { if (/UNIQUE/.test(String(e.message))) throw new HttpError(400, 'Bu kişiye bu dönem zaten teşekkür ettiniz.'); throw e; }
    return json({ ok: true });
  }
  if ((m = path.match(/^\/api\/sertifika\/([A-Z0-9-]{8,14})$/)) && method === 'GET') {
    const c = await env.DB.prepare(`SELECT * FROM certificates WHERE code=?`).bind(m[1]).first();
    if (!c || (c.user_id !== user.id && !can(user, 'takdir'))) throw new HttpError(404, 'Sertifika bulunamadı.');
    const pn = await projectNames(env);
    return json({ certificate: { ...c, project_name: pn[c.project] || null }, template: await certTemplate(env) });
  }

  // ===== üye yönetimi =====
  if (path === '/api/uyeler' && method === 'GET') {
    need(user, 'uyeler');
    const q = str(url.searchParams.get('q'), 80).toLocaleLowerCase('tr-TR');
    const status = url.searchParams.get('durum') || '';
    const skill = str(url.searchParams.get('yetenek'), 40);
    const tag = str(url.searchParams.get('etiket'), 40);
    const page = Math.max(1, parseInt(url.searchParams.get('sayfa') || '1', 10) || 1);
    const { results: all } = await env.DB.prepare(`SELECT id, name, login, email, phone, role, active, member_status, tags, profile, last_login, created_at, invite_expires, (pass<>'') AS activated FROM users ORDER BY name`).all();
    const allSkills = new Set(SKILLS), allTags = new Set();
    let list = all.map((u) => {
      const p = profileOf(u), tags = J(u.tags, []);
      p.skills.forEach((x) => allSkills.add(x)); tags.forEach((x) => allTags.add(x));
      return { id: u.id, name: u.name, login: u.login, email: u.email, phone: u.phone, role: u.role, active: !!u.active, member_status: u.member_status, tags, skills: p.skills, school: p.school, department: p.department, last_login: u.last_login, created_at: u.created_at, activated: !!u.activated, invite_pending: !u.activated && u.invite_expires > Date.now() };
    });
    if (q) list = list.filter((u) => [u.name, u.login, u.email, u.school, u.department].join(' ').toLocaleLowerCase('tr-TR').includes(q));
    if (status) list = list.filter((u) => u.member_status === status);
    if (skill) list = list.filter((u) => u.skills.includes(skill));
    if (tag) list = list.filter((u) => u.tags.includes(tag));
    const total = list.length, per = 50;
    const items = list.slice((page - 1) * per, page * per);
    const st = await statsFor(env, items.map((u) => u.id));
    return json({ total, page, per, items: items.map((u) => ({ ...u, stats: st.get(u.id) })), skills: [...allSkills].sort((a, b) => a.localeCompare(b, 'tr')), tags: [...allTags].sort((a, b) => a.localeCompare(b, 'tr')), counts: { all: all.length, aktif: all.filter((u) => u.member_status === 'aktif').length, mezun: all.filter((u) => u.member_status === 'mezun').length, bekleyen: all.filter((u) => !u.activated).length } });
  }
  if (path === '/api/uyeler/ice-aktar' && method === 'POST') {
    need(user, 'uyeler');
    const b = await body(req);
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : [];
    const { results: existing } = await env.DB.prepare(`SELECT login, email FROM users`).all();
    const taken = new Set(existing.flatMap((u) => [u.login, (u.email || '').toLowerCase()]).filter(Boolean));
    const created = [], skipped = [];
    const origin = url.origin;
    const stmts = [];
    for (const [i, r] of rows.entries()) {
      const name = str(r.name, 80);
      const email = str(r.email, 120).toLowerCase();
      if (!name) { skipped.push({ row: i + 1, reason: 'Ad soyad boş' }); continue; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { skipped.push({ row: i + 1, name, reason: 'E-posta geçersiz' }); continue; }
      let login = email;
      if (!login) {
        const base = name.toLocaleLowerCase('tr-TR').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 40) || 'uye';
        login = base; let k = 2;
        while (taken.has(login)) login = `${base}${k++}`;
      }
      if (taken.has(login)) { skipped.push({ row: i + 1, name, reason: 'Bu e-posta ile zaten bir hesap var' }); continue; }
      try { normLogin(login); } catch { skipped.push({ row: i + 1, name, reason: 'Kullanıcı adı oluşturulamadı' }); continue; }
      taken.add(login);
      const token = randomId(24);
      const tags = String(r.tags || '').split(/[,;]/).map((x) => str(x, 40)).filter(Boolean).slice(0, 12);
      const skills = String(r.skills || '').split(/[,;]/).map((x) => str(x, 40)).filter(Boolean).slice(0, 20);
      const phone = str(r.phone, 30).replace(/[^\d+()\s-]/g, '') || null;
      const status = MEMBER_STATUS[r.status] ? r.status : 'aktif';
      stmts.push(env.DB.prepare(`INSERT INTO users(name,login,pass,salt,role,perms,active,must_change,created_at,tags,email,phone,profile,member_status,invite_hash,invite_expires) VALUES(?,?,'','','uye','[]',1,0,?,?,?,?,?,?,?,?)`)
        .bind(name, login, now(), JSON.stringify(tags), email || null, phone, JSON.stringify({ skills, school: str(r.school, 120), department: str(r.department, 120) }), status, await sha256(token), Date.now() + INVITE_DAYS * 864e5));
      created.push({ name, login, email, invite_url: `${origin}/panel#davet/${token}` });
    }
    for (const part of chunks(stmts, 50)) await env.DB.batch(part);
    let mailed = 0;
    if (b.send_email) for (const c of created) if (c.email && (await queueMail(env, { template: 'davet', user: c, data: { url: c.invite_url, days: INVITE_DAYS }, force: true }))) mailed++;
    return json({ created, skipped, mailed });
  }
  if ((m = path.match(/^\/api\/uyeler\/(\d+)(\/davet)?$/))) {
    need(user, 'uyeler');
    const id = +m[1];
    const u = await env.DB.prepare(`SELECT * FROM users WHERE id=?`).bind(id).first();
    if (!u) throw new HttpError(404, 'Üye bulunamadı.');
    if (m[2] && method === 'POST') {
      const token = randomId(24);
      await env.DB.prepare(`UPDATE users SET invite_hash=?, invite_expires=? WHERE id=?`).bind(await sha256(token), Date.now() + INVITE_DAYS * 864e5, id).run();
      const b = await req.json().catch(() => ({}));
      const invite_url = `${url.origin}/panel#davet/${token}`;
      const mailed = b?.send_email ? !!(await queueMail(env, { template: u.pass !== '' ? 'sifirlama' : 'davet', user: u, data: { url: invite_url, days: INVITE_DAYS }, force: true })) : false;
      return json({ invite_url, days: INVITE_DAYS, activated: u.pass !== '', mailed });
    }
    if (!m[2] && method === 'GET') {
      const st = (await statsFor(env, [id])).get(id);
      const pn = await projectNames(env);
      const { results: parts } = await env.DB.prepare(`SELECT p.*, a.title, a.project, a.starts_at, a.hours AS ah, a.status AS ast FROM participations p JOIN activities a ON a.id=p.activity_id WHERE p.user_id=? ORDER BY a.starts_at DESC LIMIT 200`).bind(id).all();
      const { results: certs } = await env.DB.prepare(`SELECT id, code, title, kind, issued_on, revoked_at FROM certificates WHERE user_id=? ORDER BY issued_on DESC`).bind(id).all();
      const { results: pts } = await env.DB.prepare(`SELECT p.id, p.amount, p.reason, p.created_at, g.name AS given_by FROM points p LEFT JOIN users g ON g.id=p.given_by WHERE p.user_id=? ORDER BY p.created_at DESC LIMIT 100`).bind(id).all();
      const { results: th } = await env.DB.prepare(`SELECT t.message, t.hidden, t.created_at, f.name AS from_name FROM thanks t JOIN users f ON f.id=t.from_user WHERE t.to_user=? ORDER BY t.created_at DESC LIMIT 100`).bind(id).all();
      return json({
        member: { id: u.id, name: u.name, login: u.login, email: u.email, phone: u.phone, role: u.role, member_status: u.member_status, tags: J(u.tags, []), created_at: u.created_at, last_login: u.last_login, activated: u.pass !== '', invite_pending: u.pass === '' && u.invite_expires > Date.now(), profile: profileOf(u) },
        stats: st, participations: parts.map((p) => ({ ...p, project_name: pn[p.project] || null })), certificates: certs, points: pts, thanks: th,
      });
    }
    if (!m[2] && method === 'PUT') {
      const b = await body(req);
      const name = str(b.name, 80) || u.name;
      const email = str(b.email, 120).toLowerCase() || null;
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'E-posta geçersiz.');
      const status = MEMBER_STATUS[b.member_status] ? b.member_status : u.member_status;
      const phone = str(b.phone, 30).replace(/[^\d+()\s-]/g, '') || null;
      await env.DB.prepare(`UPDATE users SET name=?, email=?, phone=?, member_status=? WHERE id=?`).bind(name, email, phone, status, id).run();
      return json({ ok: true });
    }
  }

  // ===== faaliyetler ve yoklama =====
  if (path === '/api/faaliyetler' && method === 'GET') {
    const all = can(user, 'faaliyet');
    const pn = await projectNames(env);
    const { results } = await env.DB.prepare(
      `SELECT a.*, (SELECT COUNT(*) FROM participations p WHERE p.activity_id=a.id AND p.status IN ('kayitli','geldi')) AS taken,
       (SELECT COUNT(*) FROM participations p WHERE p.activity_id=a.id AND p.status='geldi') AS came,
       (SELECT COUNT(*) FROM participations p WHERE p.activity_id=a.id AND p.status='yedek') AS waiting
       FROM activities a ORDER BY a.starts_at DESC LIMIT 500`
    ).all();
    const list = results.filter((a) => all || J(a.responsible, []).includes(user.id));
    if (!all && !list.length) throw new HttpError(403, 'Bu işlem için yetkiniz yok.');
    return json({ items: list.map((a) => ({ ...activityOut(a), project_name: pn[a.project] || null })), projects: pn, canCreate: all });
  }
  if (path === '/api/faaliyetler' && method === 'POST') {
    need(user, 'faaliyet');
    const a = activityInput(await body(req));
    const r = await env.DB.prepare(`INSERT INTO activities(title,project,starts_at,ends_at,place,capacity,hours,description,status,self_signup,walkin,responsible,qr_secret,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'acik',?,?,?,?,?,?,?)`)
      .bind(a.title, a.project, a.starts_at, a.ends_at, a.place, a.capacity, a.hours, a.description, a.self_signup, a.walkin, a.responsible, randomId(16), user.id, now(), now()).run();
    return json({ ok: true, id: r.meta.last_row_id });
  }
  if ((m = path.match(/^\/api\/faaliyetler\/(\d+)(?:\/(liste|qr|tamamla|yeniden-ac)(?:\/(\d+))?)?$/))) {
    const act = await getActivity(env, +m[1]);
    const sub = m[2], uid = m[3] ? +m[3] : null;
    if (!(await canManageActivity(user, act))) throw new HttpError(403, 'Bu faaliyeti yönetme yetkiniz yok.');
    if (!sub && method === 'GET') {
      const pn = await projectNames(env);
      const { results: roster } = await env.DB.prepare(`SELECT p.*, u.name, u.login, u.profile FROM participations p JOIN users u ON u.id=p.user_id WHERE p.activity_id=? ORDER BY CASE p.status WHEN 'geldi' THEN 0 WHEN 'kayitli' THEN 1 WHEN 'yedek' THEN 2 WHEN 'gelmedi' THEN 3 ELSE 4 END, u.name`).bind(act.id).all();
      const resp = J(act.responsible, []);
      const { results: rnames } = resp.length ? await env.DB.prepare(`SELECT id, name FROM users WHERE id IN (${inList(resp)})`).bind(...resp).all() : { results: [] };
      return json({ activity: { ...activityOut(act), project_name: pn[act.project] || null, responsible_names: rnames }, roster: roster.map(({ profile, ...r }) => ({ ...r, skills: profileOf({ profile }).skills })), projects: pn, canEdit: can(user, 'faaliyet') });
    }
    if (!sub && method === 'PUT') {
      need(user, 'faaliyet');
      const a = activityInput(await body(req));
      await env.DB.prepare(`UPDATE activities SET title=?, project=?, starts_at=?, ends_at=?, place=?, capacity=?, hours=?, description=?, self_signup=?, walkin=?, responsible=?, updated_at=? WHERE id=?`)
        .bind(a.title, a.project, a.starts_at, a.ends_at, a.place, a.capacity, a.hours, a.description, a.self_signup, a.walkin, a.responsible, now(), act.id).run();
      await promoteWaitlist(env, { ...act, capacity: a.capacity }, url.origin);
      return json({ ok: true });
    }
    if (!sub && method === 'DELETE') {
      need(user, 'faaliyet');
      const came = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM participations WHERE activity_id=? AND status='geldi'`).bind(act.id).first()).n;
      if (came) throw new HttpError(400, 'Katılım kaydı olan faaliyet silinemez. İptal edilmesi gerekiyorsa açıklamasına not düşün.');
      await env.DB.batch([env.DB.prepare(`DELETE FROM participations WHERE activity_id=?`).bind(act.id), env.DB.prepare(`DELETE FROM activities WHERE id=?`).bind(act.id)]);
      return json({ ok: true });
    }
    if (sub === 'liste' && !uid && method === 'POST') {
      if (act.status === 'tamamlandi') throw new HttpError(400, 'Tamamlanan faaliyete kişi eklenemez.');
      const b = await body(req);
      const list = ids(b.user_ids);
      const role = PART_ROLE[b.role] ? b.role : 'gonullu';
      const stmts = list.map((id) => env.DB.prepare(`INSERT INTO participations(activity_id,user_id,role,status,marked_by,created_at,updated_at) VALUES(?,?,?,'kayitli',?,?,?) ON CONFLICT(activity_id,user_id) DO UPDATE SET status=CASE WHEN participations.status IN ('iptal','yedek') THEN 'kayitli' ELSE participations.status END, role=excluded.role, updated_at=excluded.updated_at`).bind(act.id, id, role, user.id, now(), now()));
      for (const part of chunks(stmts, 50)) await env.DB.batch(part);
      return json({ ok: true, added: list.length });
    }
    if (sub === 'liste' && uid && method === 'PUT') {
      const b = await body(req);
      const p = await env.DB.prepare(`SELECT * FROM participations WHERE activity_id=? AND user_id=?`).bind(act.id, uid).first();
      if (!p) throw new HttpError(404, 'Kişi bu faaliyetin listesinde değil.');
      if (act.status === 'tamamlandi' && !can(user, 'faaliyet')) throw new HttpError(400, 'Tamamlanan faaliyette değişikliği yalnızca faaliyet yöneticisi yapabilir.');
      const status = PART_STATUS.includes(b.status) ? b.status : p.status;
      const role = PART_ROLE[b.role] ? b.role : p.role;
      const hours = b.hours === undefined ? p.hours : b.hours === '' || b.hours === null ? null : Math.max(0, Math.min(24, num(b.hours) ?? 0));
      const note = b.note === undefined ? p.note : str(b.note, 200) || null;
      const checkin = status === 'geldi' && p.status !== 'geldi' ? now() : status === 'geldi' ? p.checkin_at : null;
      await env.DB.prepare(`UPDATE participations SET status=?, role=?, hours=?, note=?, checkin_at=?, checkin_method=CASE WHEN ?='geldi' AND status<>'geldi' THEN 'elle' ELSE checkin_method END, marked_by=?, updated_at=? WHERE id=?`)
        .bind(status, role, hours, note, checkin, status, user.id, now(), p.id).run();
      if (['iptal', 'gelmedi'].includes(status)) await promoteWaitlist(env, act, url.origin);
      return json({ ok: true });
    }
    if (sub === 'liste' && uid && method === 'DELETE') {
      await env.DB.prepare(`DELETE FROM participations WHERE activity_id=? AND user_id=? AND status<>'geldi'`).bind(act.id, uid).run();
      await promoteWaitlist(env, act, url.origin);
      return json({ ok: true });
    }
    if (sub === 'qr' && method === 'GET') {
      if (act.status !== 'acik') throw new HttpError(400, 'Faaliyet tamamlandığı için yoklama kapalı.');
      const nowS = Date.now() / 1000, step = Math.floor(nowS / QR_STEP);
      const token = await qrToken(act.qr_secret, act.id, step);
      const c = await env.DB.prepare(`SELECT SUM(status='geldi') AS came, SUM(status IN ('kayitli','geldi')) AS listed FROM participations WHERE activity_id=?`).bind(act.id).first();
      const { results: recent } = await env.DB.prepare(`SELECT u.name, p.checkin_at, p.note FROM participations p JOIN users u ON u.id=p.user_id WHERE p.activity_id=? AND p.status='geldi' ORDER BY p.checkin_at DESC LIMIT 8`).bind(act.id).all();
      return json({ path: `/panel#yoklama/${act.id}/${token}`, token, next_in: Math.ceil((step + 1) * QR_STEP - nowS), step_seconds: QR_STEP, came: c.came || 0, listed: c.listed || 0, recent });
    }
    if (sub === 'tamamla' && method === 'POST') {
      const b = await body(req).catch(() => ({}));
      const stmts = [];
      if (b.absent !== false) stmts.push(env.DB.prepare(`UPDATE participations SET status='gelmedi', updated_at=? WHERE activity_id=? AND status='kayitli'`).bind(now(), act.id));
      stmts.push(env.DB.prepare(`UPDATE participations SET hours=? WHERE activity_id=? AND status='geldi' AND hours IS NULL`).bind(act.hours, act.id));
      stmts.push(env.DB.prepare(`UPDATE participations SET status='iptal', updated_at=? WHERE activity_id=? AND status='yedek'`).bind(now(), act.id));
      stmts.push(env.DB.prepare(`UPDATE activities SET status='tamamlandi', updated_at=? WHERE id=?`).bind(now(), act.id));
      await env.DB.batch(stmts);
      return json({ ok: true });
    }
    if (sub === 'yeniden-ac' && method === 'POST') {
      need(user, 'faaliyet');
      await env.DB.prepare(`UPDATE activities SET status='acik', updated_at=? WHERE id=?`).bind(now(), act.id).run();
      return json({ ok: true });
    }
  }

  // ===== sertifikalar =====
  if (path === '/api/sertifika-ayar') {
    need(user, 'takdir');
    if (method === 'GET') return json({ template: await certTemplate(env) });
    if (method === 'PUT') {
      const b = await body(req);
      const t = {
        org: str(b.org, 80) || 'Gönül Elçileri', subtitle: str(b.subtitle, 160),
        signers: (Array.isArray(b.signers) ? b.signers : []).slice(0, 3).map((s) => ({ name: str(s?.name, 80), title: str(s?.title, 80) })).filter((s) => s.name),
        footer: str(b.footer, 200),
      };
      await setSetting(env, 'sertifika', t);
      return json({ template: t });
    }
  }
  if (path === '/api/sertifikalar' && method === 'GET') {
    need(user, 'takdir');
    const pn = await projectNames(env);
    const { results } = await env.DB.prepare(`SELECT c.*, g.name AS issuer FROM certificates c LEFT JOIN users g ON g.id=c.issued_by ORDER BY c.issued_at DESC LIMIT 1000`).all();
    return json({ items: results.map((c) => ({ ...c, project_name: pn[c.project] || null })), projects: pn });
  }
  if (path === '/api/sertifikalar/adaylar' && method === 'GET') {
    need(user, 'takdir');
    const project = str(url.searchParams.get('proje'), 80);
    const min = num(url.searchParams.get('saat')) ?? 0;
    const { results } = await env.DB.prepare(
      `SELECT u.id, u.name, SUM(COALESCE(p.hours, a.hours)) AS total, COUNT(*) AS n FROM participations p JOIN activities a ON a.id=p.activity_id JOIN users u ON u.id=p.user_id
       WHERE p.status='geldi' AND a.status='tamamlandi' AND u.active=1 ${project ? 'AND a.project=?' : ''} GROUP BY u.id HAVING total>=? ORDER BY total DESC LIMIT 1000`
    ).bind(...(project ? [project, min] : [min])).all();
    return json({ items: results.map(({ total, ...r }) => ({ ...r, hours: Math.round(total * 10) / 10 })) });
  }
  if (path === '/api/sertifikalar' && method === 'POST') {
    need(user, 'takdir');
    const b = await body(req);
    const list = ids(b.user_ids);
    if (!list.length) throw new HttpError(400, 'Sertifika verilecek kişileri seçin.');
    const title = str(b.title, 140);
    if (!title) throw new HttpError(400, 'Sertifika başlığı gerekli.');
    const kind = ['katilim', 'basari', 'tesekkur', 'saat'].includes(b.kind) ? b.kind : 'katilim';
    const project = str(b.project, 80) || null;
    const issued_on = b.issued_on ? cleanDate(b.issued_on) : new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    const mode = ['yok', 'proje', 'toplam', 'sabit'].includes(b.hours_mode) ? b.hours_mode : 'yok';
    const fixed = num(b.hours);
    const description = str(b.description, 400) || null;
    const out = [];
    for (const part of chunks(list)) {
      const { results: us } = await env.DB.prepare(`SELECT id, name, login, email FROM users WHERE id IN (${inList(part)})`).bind(...part).all();
      const hoursMap = new Map();
      if (mode === 'proje' || mode === 'toplam') {
        const { results: hs } = await env.DB.prepare(`SELECT p.user_id, SUM(COALESCE(p.hours, a.hours)) AS h FROM participations p JOIN activities a ON a.id=p.activity_id WHERE p.status='geldi' AND a.status='tamamlandi' AND p.user_id IN (${inList(part)}) ${mode === 'proje' && project ? 'AND a.project=?' : ''} GROUP BY p.user_id`)
          .bind(...part, ...(mode === 'proje' && project ? [project] : [])).all();
        hs.forEach((r) => hoursMap.set(r.user_id, Math.round(r.h * 10) / 10));
      }
      const stmts = [];
      for (const u of us) {
        const code = certCode();
        const hours = mode === 'sabit' ? fixed : mode === 'yok' ? null : hoursMap.get(u.id) || 0;
        stmts.push(env.DB.prepare(`INSERT INTO certificates(code,user_id,name,title,kind,project,hours,description,issued_on,issued_at,issued_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)`).bind(code, u.id, u.name, title, kind, project, hours, description, issued_on, now(), user.id));
        out.push({ code, name: u.name, u });
      }
      await env.DB.batch(stmts);
    }
    for (const c of out) await queueMail(env, { template: 'sertifika', user: c.u, data: { title, verify_url: `${url.origin}/dogrula/${c.code}` }, origin: url.origin });
    return json({ ok: true, issued: out.map(({ code, name }) => ({ code, name })) });
  }
  if ((m = path.match(/^\/api\/sertifikalar\/(\d+)\/(iptal|geri-al)$/)) && method === 'POST') {
    need(user, 'takdir');
    if (m[2] === 'iptal') {
      const b = await body(req);
      await env.DB.prepare(`UPDATE certificates SET revoked_at=?, revoke_reason=? WHERE id=?`).bind(now(), str(b.reason, 200) || null, +m[1]).run();
    } else await env.DB.prepare(`UPDATE certificates SET revoked_at=NULL, revoke_reason=NULL WHERE id=?`).bind(+m[1]).run();
    return json({ ok: true });
  }

  // ===== puanlar =====
  if (path === '/api/puanlar' && method === 'GET') {
    need(user, 'takdir');
    const { results } = await env.DB.prepare(`SELECT p.*, u.name, g.name AS given_by_name, a.title AS activity FROM points p JOIN users u ON u.id=p.user_id LEFT JOIN users g ON g.id=p.given_by LEFT JOIN activities a ON a.id=p.activity_id ORDER BY p.created_at DESC LIMIT 300`).all();
    return json({ items: results });
  }
  if (path === '/api/puanlar' && method === 'POST') {
    need(user, 'takdir');
    const b = await body(req);
    const list = ids(b.user_ids);
    const amount = Math.trunc(num(b.amount) ?? 0);
    const reason = str(b.reason, 200);
    if (!list.length) throw new HttpError(400, 'Puan verilecek kişileri seçin.');
    if (!amount || Math.abs(amount) > 1000) throw new HttpError(400, 'Puan -1000 ile 1000 arasında, sıfırdan farklı olmalı.');
    if (reason.length < 3) throw new HttpError(400, 'Puanın gerekçesini yazın.');
    const aid = parseInt(b.activity_id, 10) || null;
    const stmts = list.map((id) => env.DB.prepare(`INSERT INTO points(user_id,amount,reason,activity_id,given_by,created_at) VALUES(?,?,?,?,?,?)`).bind(id, amount, reason, aid, user.id, now()));
    for (const part of chunks(stmts, 50)) await env.DB.batch(part);
    return json({ ok: true, given: list.length });
  }
  if ((m = path.match(/^\/api\/puanlar\/(\d+)$/)) && method === 'DELETE') {
    need(user, 'takdir');
    await env.DB.prepare(`DELETE FROM points WHERE id=?`).bind(+m[1]).run();
    return json({ ok: true });
  }

  // ===== teşekkür dönemleri, adaylar, ödüller =====
  if (path === '/api/donemler' && method === 'GET') {
    need(user, 'takdir');
    const { results } = await env.DB.prepare(`SELECT p.*, (SELECT COUNT(*) FROM thanks t WHERE t.period_id=p.id) AS thanks_count, (SELECT COUNT(*) FROM awards w WHERE w.period_id=p.id) AS award_count FROM periods p ORDER BY p.starts_at DESC LIMIT 200`).all();
    return json({ items: results });
  }
  if (path === '/api/donemler' && method === 'POST') {
    need(user, 'takdir');
    const b = await body(req);
    const title = str(b.title, 100);
    if (!title) throw new HttpError(400, 'Dönem adı gerekli (örn. Aralık 2026).');
    const s = cleanDate(b.starts_at), e = cleanDate(b.ends_at);
    if (e < s) throw new HttpError(400, 'Bitiş tarihi başlangıçtan önce olamaz.');
    const kind = b.kind === 'hafta' ? 'hafta' : 'ay';
    const limit = Math.max(1, Math.min(10, parseInt(b.thanks_limit, 10) || 3));
    const r = await env.DB.prepare(`INSERT INTO periods(title,kind,starts_at,ends_at,thanks_limit,status,created_by,created_at) VALUES(?,?,?,?,?,'acik',?,?)`).bind(title, kind, s, e, limit, user.id, now()).run();
    return json({ ok: true, id: r.meta.last_row_id });
  }
  if ((m = path.match(/^\/api\/donemler\/(\d+)$/))) {
    need(user, 'takdir');
    const per = await env.DB.prepare(`SELECT * FROM periods WHERE id=?`).bind(+m[1]).first();
    if (!per) throw new HttpError(404, 'Dönem bulunamadı.');
    if (method === 'PUT') {
      const b = await body(req);
      const status = ['acik', 'kapali'].includes(b.status) ? b.status : per.status;
      await env.DB.prepare(`UPDATE periods SET status=? WHERE id=?`).bind(status, per.id).run();
      return json({ ok: true });
    }
    if (method === 'GET') {
      const { results: th } = await env.DB.prepare(`SELECT t.id, t.message, t.hidden, t.created_at, f.name AS from_name, u.name AS to_name, t.to_user FROM thanks t JOIN users f ON f.id=t.from_user JOIN users u ON u.id=t.to_user WHERE t.period_id=? ORDER BY t.created_at DESC`).bind(per.id).all();
      // Adaylar: dönem içindeki puan, görünür teşekkür, katılım ve saat
      const s = per.starts_at, e = per.ends_at + 'T23:59';
      const score = new Map();
      const get = (id, name) => { if (!score.has(id)) score.set(id, { id, name, points: 0, thanks: 0, attended: 0, hours: 0 }); return score.get(id); };
      const { results: pts } = await env.DB.prepare(`SELECT p.user_id, u.name, SUM(p.amount) AS t FROM points p JOIN users u ON u.id=p.user_id WHERE substr(p.created_at,1,10)>=? AND substr(p.created_at,1,10)<=? GROUP BY p.user_id`).bind(s, per.ends_at).all();
      pts.forEach((r) => (get(r.user_id, r.name).points = r.t));
      th.filter((t) => !t.hidden).forEach((t) => get(t.to_user, t.to_name).thanks++);
      const { results: att } = await env.DB.prepare(`SELECT p.user_id, u.name, COUNT(*) AS n, SUM(COALESCE(p.hours, a.hours)) AS h FROM participations p JOIN activities a ON a.id=p.activity_id JOIN users u ON u.id=p.user_id WHERE p.status='geldi' AND a.starts_at>=? AND a.starts_at<=? GROUP BY p.user_id`).bind(s, e).all();
      att.forEach((r) => { const x = get(r.user_id, r.name); x.attended = r.n; x.hours = Math.round(r.h * 10) / 10; });
      const candidates = [...score.values()].sort((a, b) => b.points - a.points || b.thanks - a.thanks || b.hours - a.hours).slice(0, 30);
      const { results: aw } = await env.DB.prepare(`SELECT w.*, u.name FROM awards w JOIN users u ON u.id=w.user_id WHERE w.period_id=? ORDER BY w.created_at`).bind(per.id).all();
      return json({ period: per, thanks: th, candidates, awards: aw });
    }
  }
  if ((m = path.match(/^\/api\/tesekkurler\/(\d+)$/)) && method === 'PUT') {
    need(user, 'takdir');
    const b = await body(req);
    await env.DB.prepare(`UPDATE thanks SET hidden=? WHERE id=?`).bind(b.hidden ? 1 : 0, +m[1]).run();
    return json({ ok: true });
  }
  if (path === '/api/oduller' && method === 'GET') {
    need(user, 'takdir');
    const { results } = await env.DB.prepare(`SELECT w.*, u.name, p.title AS period FROM awards w JOIN users u ON u.id=w.user_id LEFT JOIN periods p ON p.id=w.period_id ORDER BY w.created_at DESC LIMIT 200`).all();
    return json({ items: results });
  }
  if (path === '/api/oduller' && method === 'POST') {
    need(user, 'takdir');
    const b = await body(req);
    const uid = parseInt(b.user_id, 10);
    const title = str(b.title, 100);
    if (!uid || !title) throw new HttpError(400, 'Kişi ve ödül adı gerekli.');
    const r = await env.DB.prepare(`INSERT INTO awards(user_id,title,period_id,note,given_by,created_at) VALUES(?,?,?,?,?,?)`).bind(uid, title, parseInt(b.period_id, 10) || null, str(b.note, 300) || null, user.id, now()).run();
    const to = await env.DB.prepare(`SELECT id, name, login, email FROM users WHERE id=?`).bind(uid).first();
    if (to) await queueMail(env, { template: 'odul', user: to, data: { title }, origin: url.origin });
    return json({ ok: true, id: r.meta.last_row_id });
  }
  if ((m = path.match(/^\/api\/oduller\/(\d+)$/)) && method === 'DELETE') {
    need(user, 'takdir');
    await env.DB.prepare(`DELETE FROM awards WHERE id=?`).bind(+m[1]).run();
    return json({ ok: true });
  }

  // ===== raporlar =====
  if (path === '/api/raporlar' && method === 'GET') {
    if (!can(user, 'uyeler') && !can(user, 'faaliyet')) throw new HttpError(403, 'Bu işlem için yetkiniz yok.');
    const from = url.searchParams.get('bas') ? cleanDate(url.searchParams.get('bas')) : '0000-01-01';
    const to = url.searchParams.get('bit') ? cleanDate(url.searchParams.get('bit')) : '9999-12-31';
    const pn = await projectNames(env);
    const { results: acts } = await env.DB.prepare(`SELECT id, title, project, starts_at, hours, status FROM activities WHERE substr(starts_at,1,10)>=? AND substr(starts_at,1,10)<=? ORDER BY starts_at`).bind(from, to).all();
    const { results: parts } = await env.DB.prepare(`SELECT p.user_id, p.status, p.hours, a.hours AS ah, a.project, a.status AS ast FROM participations p JOIN activities a ON a.id=p.activity_id WHERE substr(a.starts_at,1,10)>=? AND substr(a.starts_at,1,10)<=?`).bind(from, to).all();
    const byProject = {};
    const people = new Set();
    let hours = 0, came = 0, absent = 0;
    for (const p of parts) {
      const k = p.project || '-';
      byProject[k] ||= { project: pn[p.project] || 'Projesiz', activities: 0, people: new Set(), hours: 0, came: 0, absent: 0 };
      if (p.status === 'geldi') { const h = p.ast === 'tamamlandi' ? p.hours ?? p.ah ?? 0 : 0; byProject[k].hours += h; hours += h; byProject[k].came++; came++; byProject[k].people.add(p.user_id); people.add(p.user_id); }
      if (p.status === 'gelmedi') { byProject[k].absent++; absent++; }
    }
    for (const a of acts) { const k = a.project || '-'; byProject[k] ||= { project: pn[a.project] || 'Projesiz', activities: 0, people: new Set(), hours: 0, came: 0, absent: 0 }; byProject[k].activities++; }
    const newMembers = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE substr(created_at,1,10)>=? AND substr(created_at,1,10)<=?`).bind(from, to).first()).n;
    const certs = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM certificates WHERE revoked_at IS NULL AND issued_on>=? AND issued_on<=?`).bind(from, to).first()).n;
    return json({
      from, to, activities: acts.length, completed: acts.filter((a) => a.status === 'tamamlandi').length, active_people: people.size, hours: Math.round(hours * 10) / 10,
      attendance_rate: came + absent ? Math.round((came / (came + absent)) * 100) : null, new_members: newMembers, certificates: certs,
      projects: Object.values(byProject).map((x) => ({ ...x, people: x.people.size, hours: Math.round(x.hours * 10) / 10 })).sort((a, b) => b.hours - a.hours),
    });
  }

  throw new HttpError(404, 'Bulunamadı.');
}

function activityInput(b) {
  const title = str(b.title, 140);
  if (!title) throw new HttpError(400, 'Faaliyet adı gerekli.');
  const starts_at = cleanDT(b.starts_at);
  const ends_at = b.ends_at ? cleanDT(b.ends_at) : null;
  if (ends_at && ends_at < starts_at) throw new HttpError(400, 'Bitiş, başlangıçtan önce olamaz.');
  const cap = parseInt(b.capacity, 10);
  return {
    title, starts_at, ends_at, project: str(b.project, 80) || null, place: str(b.place, 160) || null,
    capacity: cap > 0 ? Math.min(cap, 5000) : null, hours: Math.max(0, Math.min(24, num(b.hours) ?? 0)), description: str(b.description, 1000) || null,
    self_signup: b.self_signup === false ? 0 : 1, walkin: b.walkin === false ? 0 : 1, responsible: JSON.stringify(ids(b.responsible).slice(0, 20)),
  };
}

export async function certTemplate(env) {
  const t = await getSetting(env, 'sertifika', null);
  return t || { org: 'Gönül Elçileri', subtitle: 'Kocaeli Üniversitesi · Anı Elinde Tutanlar', signers: [], footer: 'Belgenin geçerliliği sağ alttaki QR kod okutularak doğrulanabilir.' };
}
