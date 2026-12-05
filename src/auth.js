import { HttpError, b64e, b64d, sha256, parseCookies, now } from './util.js';

export const PERMS = {
  content: 'İçerik ekleme',
  photos: 'Fotoğraf yükleme',
  edit_own: 'Kendi içeriğini düzenleme',
  publish: 'Onaysız yayınlama',
  projects: 'Proje, ortak ve ürün sayfalarını düzenleme',
  numbers: 'Rakamları güncelleme',
  forms: 'Gelen formları görme',
  appearance: 'Görünüm ayarları',
  users: 'Kullanıcı yönetimi',
  sunum: 'Sponsor sunumu hazırlama',
  uyeler: 'Üye yönetimi (ekleme, davet, profiller)',
  faaliyet: 'Faaliyet ve yoklama yönetimi',
  takdir: 'Sertifika, puan ve ödül verme',
};
export const ROLES = {
  uye: { name: 'Üye', perms: [] },
  gonullu: { name: 'Gönüllü', perms: ['content', 'photos', 'edit_own'] },
  editor: { name: 'Editör', perms: ['content', 'photos', 'edit_own', 'publish', 'projects', 'numbers', 'forms'] },
  yonetici: { name: 'Yönetici', perms: Object.keys(PERMS) },
};

const COOKIE = 'ge_oturum';
const SESSION_DAYS = 14;
const ITER = 100000;

export async function hashPassword(password, saltB64) {
  const salt = saltB64 ? b64d(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, key, 256);
  return { hash: b64e(new Uint8Array(bits)), salt: b64e(salt) };
}

export async function verifyPassword(password, user) {
  const { hash } = await hashPassword(password, user.salt);
  const a = new TextEncoder().encode(hash), b = new TextEncoder().encode(user.pass);
  if (a.byteLength !== b.byteLength) return false;
  return crypto.subtle.timingSafeEqual(a, b);
}

export function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw new HttpError(400, 'Şifre en az 8 karakter olmalı.');
  if (pw.length > 200) throw new HttpError(400, 'Şifre çok uzun.');
}

export function normLogin(s) {
  const v = String(s || '').trim().toLowerCase().slice(0, 120);
  if (!/^[a-z0-9._@+\-çğıöşü]{3,120}$/.test(v)) throw new HttpError(400, 'Kullanıcı adı ya da e-posta geçersiz (en az 3 karakter; harf, rakam, nokta, @).');
  return v;
}

export function cleanPerms(list) {
  return [...new Set((Array.isArray(list) ? list : []).filter((p) => PERMS[p]))];
}

export async function createSession(env, userId) {
  const token = b64e(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));
  const id = await sha256(token);
  const expires = Date.now() + SESSION_DAYS * 864e5;
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM sessions WHERE expires < ?`).bind(Date.now()),
    env.DB.prepare(`INSERT INTO sessions(id,user_id,expires) VALUES(?,?,?)`).bind(id, userId, expires),
    env.DB.prepare(`UPDATE users SET last_login=? WHERE id=?`).bind(now(), userId),
  ]);
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}

export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export async function currentUser(req, env) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const id = await sha256(token);
  const u = await env.DB.prepare(
    `SELECT u.*, s.id AS sid FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires>? AND u.active=1`
  ).bind(id, Date.now()).first();
  if (!u) return null;
  return publicUser(u, true);
}

export function publicUser(u, withSid) {
  let perms = [];
  try { perms = JSON.parse(u.perms); } catch {}
  const out = { id: u.id, name: u.name, login: u.login, role: u.role, perms, active: !!u.active, must_change: !!u.must_change, last_login: u.last_login, created_at: u.created_at, member_status: u.member_status || 'aktif' };
  if (withSid) out.sid = u.sid;
  return out;
}

export function can(user, perm) {
  return !!user && user.perms.includes(perm);
}

export function need(user, perm) {
  if (!user) throw new HttpError(401, 'Oturum açmanız gerekiyor.');
  if (user.must_change) throw new HttpError(403, 'Önce şifrenizi değiştirmeniz gerekiyor.');
  if (user.consent?.needed) throw new HttpError(403, 'Devam etmek için önce açık rıza beyanını onaylamanız gerekiyor.');
  if (perm && !can(user, perm)) throw new HttpError(403, 'Bu işlem için yetkiniz yok.');
  return user;
}

// Basit deneme sınırı: pencere içindeki deneme sayısı limiti aşarsa 429
// Anahtarlar (IP, giriş adı) veritabanına özetlenerek yazılır
const hk = async (key) => 'h:' + (await sha256('ge-rl:' + key)).slice(0, 32);
export async function rateLimit(env, key, limit, windowMs) {
  key = await hk(key);
  const since = Date.now() - windowMs;
  const r = await env.DB.prepare(`SELECT COUNT(*) AS n FROM attempts WHERE key=? AND ts>?`).bind(key, since).first();
  if ((r?.n || 0) >= limit) throw new HttpError(429, 'Çok fazla deneme yapıldı. Lütfen biraz sonra tekrar deneyin.');
}
export async function recordAttempt(env, key) {
  key = await hk(key);
  return env.DB.batch([
    env.DB.prepare(`INSERT INTO attempts(key,ts) VALUES(?,?)`).bind(key, Date.now()),
    env.DB.prepare(`DELETE FROM attempts WHERE ts<?`).bind(Date.now() - 864e5),
  ]);
}
