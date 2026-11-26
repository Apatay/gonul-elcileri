export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

export const now = () => new Date().toISOString();

export function str(v, max = 500) {
  return String(v ?? '').trim().slice(0, max);
}

export function int(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseInt(String(v).replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : null;
}

export function num(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function randomId(bytes = 16) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const b64e = (u8) => btoa(String.fromCharCode(...u8));
export const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export function trDate(iso, withDay = true) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return withDay ? `${d} ${TR_MONTHS[m - 1]} ${y}` : `${TR_MONTHS[m - 1]} ${y}`;
}

export const fmt = (n) => (n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('tr-TR'));

export function paragraphs(text, style) {
  return String(text || '')
    .split(/\n\s*\n|\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="${style}">${esc(p)}</p>`)
    .join('\n');
}

export function safeUrl(u) {
  const s = String(u || '').trim();
  if (/^\/(img|media)\/[\w.\-]+$/.test(s)) return s;
  return '';
}

export function safeLink(u) {
  const s = String(u || '').trim();
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
  return '';
}
