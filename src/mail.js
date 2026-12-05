// E-posta altyapısı: şablonlar + gönderim kuyruğu (email_outbox) + iki bağlantı yolu
//  1) "webhook": site her e-postayı ayarlanan adrese JSON olarak POST eder (Authorization: Bearer <gizli anahtar>)
//  2) "cekme": dış gönderici, API anahtarıyla /api/eposta/cek'ten bekleyenleri alır, /api/eposta/bildir ile sonucu yazar
// Gönderim bağlanana kadar e-postalar kuyrukta "bekliyor" olarak durur; hiçbir şey kaybolmaz.
import { HttpError, json, now, str, randomId, sha256, esc } from './util.js';
import { need, can } from './auth.js';
import { getSetting, setSetting } from './db.js';

export const MAIL_EVENTS = {
  davet: 'Üye daveti (hesabı etkinleştirme bağlantısı)',
  sifirlama: 'Şifre sıfırlama bağlantısı',
  kayit: 'Faaliyete kayıt onayı / yedek liste bilgisi',
  yedek: 'Yedek listeden asıl listeye geçiş',
  hatirlatma: 'Faaliyetten bir gün önce hatırlatma',
  sertifika: 'Yeni sertifika bildirimi',
  odul: 'Haftanın / Ayın Gönüllüsü seçilme bildirimi',
};
// Kendiliğinden giden e-postalar (davet ve şifre bağlantısı yalnızca yönetici "e-postayla gönder" dediğinde gider)
export const AUTO_EVENTS = ['kayit', 'yedek', 'hatirlatma', 'sertifika', 'odul'];
const DEFAULTS = { mode: 'kapali', webhook_url: '', from_name: 'Gönül Elçileri', reply_to: '', auto: Object.fromEntries(AUTO_EVENTS.map((k) => [k, true])) };
const MAX_ATTEMPTS = 5;
const EXPIRE_DAYS = 7; // bu kadar gün gönderilemeyen e-posta artık anlamsız (eski hatırlatma vb.): iptal edilir

async function expireOld(env) {
  const cut = new Date(Date.now() - EXPIRE_DAYS * 864e5).toISOString();
  await env.DB.prepare(`UPDATE email_outbox SET status='iptal', last_error='Süresi geçti: ${EXPIRE_DAYS} gün içinde gönderilemedi' WHERE status='bekliyor' AND created_at<?`).bind(cut).run();
}

// Bir panel isteğinden sonra arka planda: webhook bağlıysa bekleyenleri gönder (ctx.waitUntil ile)
export async function flushQueue(env) {
  try {
    const st = await mailSettings(env);
    if (st.mode !== 'webhook' || !st.webhook_url) return;
    const one = await env.DB.prepare(`SELECT id FROM email_outbox WHERE status='bekliyor' LIMIT 1`).first();
    if (one) await processOutbox(env, 10);
  } catch {}
}

export async function mailSettings(env) {
  const s = await getSetting(env, 'eposta', {});
  return { ...DEFAULTS, ...s, auto: { ...DEFAULTS.auto, ...(s.auto || {}) } };
}
const secrets = (env) => getSetting(env, 'eposta_gizli', {});
export const emailOf = (u) => (u?.email ? u.email : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u?.login || '') ? u.login : null);

// ---------- şablonlar ----------
const first = (n) => String(n || '').split(/\s+/)[0] || 'Merhaba';
const fmtDT = (s) => {
  if (!s) return '';
  const [d, t] = s.split('T');
  const [y, m, g] = d.split('-').map(Number);
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  return `${g} ${AY[m - 1]} ${y}${t ? ', ' + t.slice(0, 5) : ''}`;
};
function layout({ title, lines, button, after, footer }) {
  const p = (t) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.6;color:#24352E">${t}</p>`;
  const html = `<!doctype html><html lang="tr"><body style="margin:0;background:#F2F6F4;font-family:Arial,Helvetica,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F6F4;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#173B2F;padding:18px 28px;color:#ffffff;font-size:18px;font-weight:bold">♥ Gönül Elçileri</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:#173B2F">${esc(title)}</h1>
${lines.map((l) => p(l)).join('')}
${button ? `<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#1F5F4A;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 22px;border-radius:999px">${esc(button.label)}</a></p>
<p style="margin:0 0 14px;font-size:13px;color:#5B6B64">Düğme çalışmazsa bu bağlantıyı tarayıcınıza yapıştırın:<br><a href="${esc(button.url)}" style="color:#1F5F4A;word-break:break-all">${esc(button.url)}</a></p>` : ''}
${(after || []).map((l) => p(l)).join('')}
</td></tr>
<tr><td style="padding:16px 28px;background:#F7FAF8;font-size:12px;color:#7A8983;line-height:1.5">${esc(footer || 'Bu e-postayı Gönül Elçileri üyesi olduğunuz için aldınız.')}</td></tr>
</table></td></tr></table></body></html>`;
  const strip = (t) => t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const text = [title, '', ...lines.map(strip), button ? `\n${button.label}: ${button.url}\n` : '', ...(after || []).map(strip), '', '— Gönül Elçileri'].join('\n');
  return { html, text };
}
export function renderMail(template, d) {
  const hi = `Merhaba ${esc(first(d.name))},`;
  const when = d.starts_at ? `<b>${esc(fmtDT(d.starts_at))}</b>${d.place ? ` · ${esc(d.place)}` : ''}` : '';
  switch (template) {
    case 'davet': return { subject: 'Gönül Elçileri üye hesabın hazır', ...layout({ title: 'Üye hesabın hazır', lines: [hi, 'Gönül Elçileri üye sisteminde senin için bir hesap açıldı. Buradan katıldığın faaliyetleri, gönüllülük saatlerini ve sertifikalarını görebilir, yaklaşan faaliyetlere kaydolabilirsin.', `Kullanıcı adın: <b>${esc(d.login)}</b>`], button: { label: 'Hesabımı etkinleştir', url: d.url }, after: [`Bağlantı ${d.days || 30} gün geçerlidir. Açtığında kendine bir şifre belirleyeceksin.`] }) };
    case 'sifirlama': return { subject: 'Gönül Elçileri şifre belirleme bağlantın', ...layout({ title: 'Yeni şifreni belirle', lines: [hi, 'Gönül Elçileri hesabın için yeni şifre belirleme bağlantısı oluşturuldu.', `Kullanıcı adın: <b>${esc(d.login)}</b>`], button: { label: 'Yeni şifremi belirle', url: d.url }, after: [`Bağlantı ${d.days || 30} gün geçerlidir. Bu isteği sen yapmadıysan yöneticine haber ver.`] }) };
    case 'kayit': return d.status === 'yedek'
      ? { subject: `Yedek listedesin: ${d.title}`, ...layout({ title: 'Yedek listeye yazıldın', lines: [hi, `<b>${esc(d.title)}</b> faaliyetinin kontenjanı dolu olduğu için yedek listeye yazıldın.`, when, 'Yer açılırsa kaydın kendiliğinden kesinleşir ve sana haber veririz.'].filter(Boolean), button: { label: 'Faaliyetlerim', url: d.panel_url } }) }
      : { subject: `Kaydın alındı: ${d.title}`, ...layout({ title: 'Kaydın alındı', lines: [hi, `<b>${esc(d.title)}</b> faaliyetine kaydın alındı.`, when, 'Faaliyet günü sorumlunun ekranındaki QR kodu telefonunla okutarak yoklamanı vereceksin. Öncesinde panelde giriş yapmış olman yeterli.'].filter(Boolean), button: { label: 'Faaliyetlerim', url: d.panel_url } }) };
    case 'yedek': return { subject: `Yer açıldı: ${d.title}`, ...layout({ title: 'Kaydın kesinleşti', lines: [hi, `<b>${esc(d.title)}</b> faaliyetinde yer açıldı; yedek listeden asıl listeye alındın.`, when, 'Katılamayacaksan panelden kaydını iptal et ki sıradaki arkadaşın gelebilsin.'].filter(Boolean), button: { label: 'Faaliyetlerim', url: d.panel_url } }) };
    case 'hatirlatma': return { subject: `Yarın: ${d.title}`, ...layout({ title: 'Faaliyet hatırlatması', lines: [hi, `<b>${esc(d.title)}</b> faaliyeti yarın.`, when, 'Yoklama için telefonunda panelde giriş yapmış olduğundan emin ol. Katılamayacaksan lütfen kaydını iptal et.'].filter(Boolean), button: { label: 'Faaliyetlerim', url: d.panel_url } }) };
    case 'sertifika': return { subject: `Yeni sertifikan: ${d.title}`, ...layout({ title: 'Tebrikler, yeni bir sertifikan var', lines: [hi, `<b>${esc(d.title)}</b> sertifikan hazır. Panelden görüntüleyip PDF olarak indirebilir, LinkedIn profiline ekleyebilirsin.`, `Doğrulama bağlantısı: <a href="${esc(d.verify_url)}" style="color:#1F5F4A">${esc(d.verify_url)}</a>`], button: { label: 'Sertifikalarım', url: d.panel_url } }) };
    case 'odul': return { subject: `Tebrikler! ${d.title}`, ...layout({ title: d.title, lines: [hi, `Gönül Elçileri yönetimi seni <b>${esc(d.title)}</b> olarak seçti. Emeğin ve gönlün için teşekkür ederiz!`, 'Bu ödül profilinde rozet olarak görünüyor.'], button: { label: 'Profilim', url: d.panel_url } }) };
    case 'deneme': return { subject: 'Gönül Elçileri – deneme e-postası', ...layout({ title: 'Deneme e-postası', lines: ['Bu e-posta Gönül Elçileri sisteminin e-posta bağlantısını denemek için gönderildi.', 'Bunu okuyabiliyorsanız bağlantı çalışıyor.'] }) };
  }
  throw new Error('Bilinmeyen şablon: ' + template);
}
const SAMPLE = { name: 'Ayşe Yılmaz', login: 'ayse@ornek.org', url: 'https://ornek.org/panel#davet/…', days: 30, title: 'Kitap okuma atölyesi', starts_at: '2026-12-12T10:00', place: 'Karamürsel', status: 'kayitli', panel_url: 'https://ornek.org/panel#faaliyetlerim', verify_url: 'https://ornek.org/dogrula/ABCDE-12345' };

// ---------- kuyruk ----------
// force: otomatik gönderim kapalı olsa bile kuyruğa al (yöneticinin elle gönderdikleri)
export async function queueMail(env, { template, user, data = {}, force = false, origin }) {
  const to = emailOf(user);
  if (!to) return null;
  const st = await mailSettings(env);
  if (!force && st.auto[template] === false) return null;
  const d = { name: user.name, login: user.login, ...data, panel_url: data.panel_url || (origin ? `${origin}/panel#${{ sertifika: 'sertifikalarim', odul: 'profil' }[template] || 'faaliyetlerim'}` : '') };
  const m = renderMail(template, d);
  const r = await env.DB.prepare(`INSERT INTO email_outbox(to_email,to_name,user_id,template,subject,html,text,status,attempts,created_at) VALUES(?,?,?,?,?,?,?,'bekliyor',0,?)`)
    .bind(to, user.name || null, user.id || null, template, m.subject, m.html, m.text, now()).run();
  return r.meta.last_row_id;
}

// Webhook bağlıysa bekleyenleri gönderir (limit kadar); değilse hiçbir şey yapmaz
export async function processOutbox(env, limit = 10) {
  const st = await mailSettings(env);
  if (st.mode !== 'webhook' || !st.webhook_url) return { sent: 0, failed: 0, skipped: true };
  await expireOld(env);
  const sec = await secrets(env);
  const { results } = await env.DB.prepare(`SELECT * FROM email_outbox WHERE status='bekliyor' AND attempts<? AND (locked_until IS NULL OR locked_until<?) ORDER BY id LIMIT ?`).bind(MAX_ATTEMPTS, Date.now(), limit).all();
  let sent = 0, failed = 0;
  for (const m of results) {
    await env.DB.prepare(`UPDATE email_outbox SET locked_until=? WHERE id=?`).bind(Date.now() + 60e3, m.id).run();
    let ok = false, err = null;
    try {
      const r = await fetch(st.webhook_url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${sec.webhook_secret || ''}` },
        body: JSON.stringify({ id: m.id, to: m.to_email, to_name: m.to_name, subject: m.subject, html: m.html, text: m.text, from_name: st.from_name, reply_to: st.reply_to || null, template: m.template }),
        signal: AbortSignal.timeout(10000),
      });
      ok = r.ok;
      if (!ok) err = `HTTP ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`;
    } catch (e) { err = String(e.message || e).slice(0, 200); }
    await markResult(env, m, ok, err);
    ok ? sent++ : failed++;
  }
  return { sent, failed };
}
async function markResult(env, m, ok, err) {
  if (ok) return env.DB.prepare(`UPDATE email_outbox SET status='gonderildi', sent_at=?, last_error=NULL, locked_until=NULL, attempts=attempts+1 WHERE id=?`).bind(now(), m.id).run();
  const attempts = (m.attempts || 0) + 1;
  return env.DB.prepare(`UPDATE email_outbox SET status=?, attempts=?, last_error=?, locked_until=NULL WHERE id=?`).bind(attempts >= MAX_ATTEMPTS ? 'hata' : 'bekliyor', attempts, err, m.id).run();
}

// Yarın başlayacak faaliyetler için hatırlatma kuyruğa alır (her katılımcıya bir kez)
export async function queueReminders(env, origin) {
  const from = new Date(Date.now() + 3 * 3600e3 + 12 * 3600e3).toISOString().slice(0, 16);
  const to = new Date(Date.now() + 3 * 3600e3 + 36 * 3600e3).toISOString().slice(0, 16);
  const { results } = await env.DB.prepare(
    `SELECT p.id AS pid, u.id, u.name, u.login, u.email, a.title, a.starts_at, a.place FROM participations p JOIN activities a ON a.id=p.activity_id JOIN users u ON u.id=p.user_id
     WHERE a.status='acik' AND a.starts_at>=? AND a.starts_at<=? AND p.status='kayitli' AND p.reminded_at IS NULL AND u.active=1 LIMIT 500`
  ).bind(from, to).all();
  let n = 0;
  for (const r of results) {
    const id = await queueMail(env, { template: 'hatirlatma', user: r, data: { title: r.title, starts_at: r.starts_at, place: r.place }, origin });
    await env.DB.prepare(`UPDATE participations SET reminded_at=? WHERE id=?`).bind(now(), r.pid).run();
    if (id) n++;
  }
  return n;
}

// ---------- API ----------
async function keyOk(env, req) {
  const k = req.headers.get('x-eposta-anahtar');
  if (!k) return false;
  const sec = await secrets(env);
  return !!sec.pull_key_hash && (await sha256('ge-mail:' + k)) === sec.pull_key_hash;
}
const body = async (req) => { try { return await req.json(); } catch { throw new HttpError(400, 'Geçersiz istek.'); } };

export async function handleMail(req, env, user, path, url) {
  if (!path.startsWith('/api/eposta')) return null;
  const method = req.method;
  let m;

  // Dış gönderici (API anahtarıyla, oturumsuz)
  const byKey = await keyOk(env, req);
  if (path === '/api/eposta/cek' && method === 'GET') {
    if (!byKey) throw new HttpError(401, 'Geçersiz e-posta anahtarı.');
    const n = Math.max(1, Math.min(100, parseInt(url.searchParams.get('adet') || '25', 10) || 25));
    await queueReminders(env, url.origin);
    await expireOld(env);
    const { results } = await env.DB.prepare(`SELECT id, to_email, to_name, template, subject, html, text, attempts FROM email_outbox WHERE status='bekliyor' AND attempts<? AND (locked_until IS NULL OR locked_until<?) ORDER BY id LIMIT ?`).bind(MAX_ATTEMPTS, Date.now(), n).all();
    if (results.length) await env.DB.prepare(`UPDATE email_outbox SET locked_until=? WHERE id IN (${results.map(() => '?').join(',')})`).bind(Date.now() + 10 * 60e3, ...results.map((r) => r.id)).run();
    const st = await mailSettings(env);
    return json({ from_name: st.from_name, reply_to: st.reply_to || null, items: results.map((r) => ({ id: r.id, to: r.to_email, to_name: r.to_name, template: r.template, subject: r.subject, html: r.html, text: r.text })) });
  }
  if (path === '/api/eposta/bildir' && method === 'POST') {
    if (!byKey) throw new HttpError(401, 'Geçersiz e-posta anahtarı.');
    const b = await body(req);
    const list = Array.isArray(b.sonuclar) ? b.sonuclar.slice(0, 500) : [];
    for (const r of list) {
      const row = await env.DB.prepare(`SELECT id, attempts FROM email_outbox WHERE id=?`).bind(parseInt(r.id, 10) || 0).first();
      if (row) await markResult(env, row, !!r.ok, r.ok ? null : str(r.hata || r.error, 200) || 'Gönderilemedi');
    }
    return json({ ok: true, updated: list.length });
  }
  if ((path === '/api/eposta/isle' || path === '/api/eposta/hatirlat') && method === 'POST' && byKey) {
    if (path === '/api/eposta/hatirlat') return json({ queued: await queueReminders(env, url.origin) });
    const queued = await queueReminders(env, url.origin);
    return json({ ...(await processOutbox(env, 50)), reminders_queued: queued });
  }

  // Panel (kullanıcı yönetimi yetkisi)
  need(user, 'users');
  if (path === '/api/eposta' && method === 'GET') {
    const st = await mailSettings(env), sec = await secrets(env);
    const { results: counts } = await env.DB.prepare(`SELECT status, COUNT(*) AS n FROM email_outbox GROUP BY status`).all();
    const filter = url.searchParams.get('durum');
    const { results: items } = await env.DB.prepare(`SELECT id, to_email, to_name, template, subject, status, attempts, last_error, created_at, sent_at FROM email_outbox ${filter ? 'WHERE status=?' : ''} ORDER BY id DESC LIMIT 200`).bind(...(filter ? [filter] : [])).all();
    return json({ settings: st, has_secret: !!sec.webhook_secret, has_key: !!sec.pull_key_hash, events: MAIL_EVENTS, auto_events: AUTO_EVENTS, expire_days: EXPIRE_DAYS, counts: Object.fromEntries(counts.map((c) => [c.status, c.n])), items, origin: url.origin });
  }
  if (path === '/api/eposta' && method === 'PUT') {
    const b = await body(req);
    const mode = ['kapali', 'webhook', 'cekme'].includes(b.mode) ? b.mode : 'kapali';
    const hook = str(b.webhook_url, 300);
    if (mode === 'webhook' && !/^https:\/\/[^\s]+$/.test(hook) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(hook)) throw new HttpError(400, 'Webhook adresi https:// ile başlamalı.');
    const auto = {};
    for (const k of AUTO_EVENTS) auto[k] = b.auto?.[k] !== false;
    const reply = str(b.reply_to, 120);
    if (reply && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reply)) throw new HttpError(400, 'Yanıt adresi geçerli bir e-posta olmalı.');
    await setSetting(env, 'eposta', { mode, webhook_url: hook, from_name: str(b.from_name, 80) || 'Gönül Elçileri', reply_to: reply, auto });
    return json({ ok: true });
  }
  if (path === '/api/eposta/gizli' && method === 'POST') {
    const s = randomId(24), sec = await secrets(env);
    await setSetting(env, 'eposta_gizli', { ...sec, webhook_secret: s });
    return json({ secret: s });
  }
  if (path === '/api/eposta/anahtar' && method === 'POST') {
    const k = randomId(24), sec = await secrets(env);
    await setSetting(env, 'eposta_gizli', { ...sec, pull_key_hash: await sha256('ge-mail:' + k) });
    return json({ key: k });
  }
  if (path === '/api/eposta/deneme' && method === 'POST') {
    const b = await body(req);
    const to = str(b.to, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new HttpError(400, 'Geçerli bir e-posta adresi yazın.');
    const id = await queueMail(env, { template: 'deneme', user: { email: to, name: user.name }, force: true });
    const r = await processOutbox(env, 5);
    const row = await env.DB.prepare(`SELECT status, last_error FROM email_outbox WHERE id=?`).bind(id).first();
    return json({ id, ...r, status: row.status, last_error: row.last_error });
  }
  if (path === '/api/eposta/isle' && method === 'POST') {
    await queueReminders(env, url.origin);
    const r = await processOutbox(env, 25);
    const left = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM email_outbox WHERE status='bekliyor' AND attempts<?`).bind(MAX_ATTEMPTS).first()).n;
    return json({ ...r, remaining: left });
  }
  if (path === '/api/eposta/hatirlat' && method === 'POST') return json({ queued: await queueReminders(env, url.origin) });
  if ((m = path.match(/^\/api\/eposta\/sablon\/([a-z]+)$/)) && method === 'GET') {
    const ex = { sertifika: { title: 'Bir Kalem Bir Tebessüm – Katılım Sertifikası' }, odul: { title: 'Ayın Gönüllüsü – Aralık 2026' }, kayit: { status: url.searchParams.get('yedek') ? 'yedek' : 'kayitli' } }[m[1]] || {};
    try { return json(renderMail(m[1], { ...SAMPLE, ...ex })); } catch { throw new HttpError(404, 'Şablon bulunamadı.'); }
  }
  if ((m = path.match(/^\/api\/eposta\/(\d+)$/)) && method === 'GET') {
    const r = await env.DB.prepare(`SELECT * FROM email_outbox WHERE id=?`).bind(+m[1]).first();
    if (!r) throw new HttpError(404, 'E-posta bulunamadı.');
    return json({ mail: r });
  }
  if ((m = path.match(/^\/api\/eposta\/(\d+)\/(tekrar|iptal)$/)) && method === 'POST') {
    if (m[2] === 'tekrar') await env.DB.prepare(`UPDATE email_outbox SET status='bekliyor', attempts=0, last_error=NULL, locked_until=NULL WHERE id=?`).bind(+m[1]).run();
    else await env.DB.prepare(`UPDATE email_outbox SET status='iptal', locked_until=NULL WHERE id=? AND status<>'gonderildi'`).bind(+m[1]).run();
    return json({ ok: true });
  }
  if (path === '/api/eposta/toplu' && method === 'POST') {
    const b = await body(req);
    if (b.action === 'tekrar') await env.DB.prepare(`UPDATE email_outbox SET status='bekliyor', attempts=0, last_error=NULL WHERE status='hata'`).run();
    if (b.action === 'iptal') await env.DB.prepare(`UPDATE email_outbox SET status='iptal' WHERE status='bekliyor'`).run();
    return json({ ok: true });
  }
  throw new HttpError(404, 'Bulunamadı.');
}
