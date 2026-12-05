import { HttpError, json } from './util.js';
import { ensureDb } from './db.js';
import { verifyPage } from './verify.js';
import { handleApi } from './api.js';
import { flushQueue } from './mail.js';
import { renderPage, notFoundPage, serveMedia } from './render.js';

const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'SAMEORIGIN',
};

function withHeaders(res, extra = {}) {
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...SECURITY, ...extra })) r.headers.set(k, v);
  return r;
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    // Kendi sunucumuzda (Caddy arkasında) çalışırken asıl protokol bu başlıkta gelir
    if (url.protocol === 'http:' && req.headers.get('x-forwarded-proto') === 'https') url.protocol = 'https:';
    const path = url.pathname;
    try {
      // Şablon dosyaları doğrudan açılmasın
      if (path.startsWith('/_t/')) return new Response('Bulunamadı', { status: 404 });

      // Eski .html bağlantıları temiz adreslere
      const legacy = { '/index.html': '/', '/Projeler.html': '/projeler', '/Etkinlikler.html': '/etkinlikler', '/Kurumlar.html': '/kurumlar', '/Hakkimizda.html': '/hakkimizda', '/GonulluOl.html': '/gonullu-ol' };
      if (legacy[path]) return Response.redirect(new URL(legacy[path], url).toString(), 301);

      if (path === '/panel' || path === '/panel/') {
        const r = await env.ASSETS.fetch(new Request(new URL('/panel/index.html', url)));
        return withHeaders(r, { 'cache-control': 'no-cache', 'x-frame-options': 'DENY' });
      }

      // Statik dosyalar (görseller, css, js, panel dosyaları)
      if (/\.[a-z0-9]{2,5}$/i.test(path) && !path.startsWith('/media/') && !path.startsWith('/api/')) {
        const r = await env.ASSETS.fetch(req);
        if (r.status !== 404) return withHeaders(r);
      }

      await ensureDb(env);

      if (path.startsWith('/api/')) {
        const res = withHeaders(await handleApi(req, env, url));
        // Panelde bir değişiklik olduysa (yeni e-posta kuyruğa girmiş olabilir) webhook'a arka planda gönder
        if (req.method !== 'GET' && ctx?.waitUntil && !path.startsWith('/api/eposta/')) ctx.waitUntil(flushQueue(env));
        return res;
      }

      if (/^\/dogrula(\/[A-Z0-9-]{0,14})?$/.test(path)) return withHeaders(verifyPage());

      const mm = path.match(/^\/media\/([a-f0-9]{24}\.(?:jpg|png|webp))$/);
      if (mm) return withHeaders(await serveMedia(env, mm[1]));

      if (req.method === 'GET' || req.method === 'HEAD') {
        const page = await renderPage(req, env, url);
        if (page) return withHeaders(page);
        return withHeaders(await notFoundPage(req, env));
      }
      return new Response('İzin verilmeyen yöntem', { status: 405 });
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e && e.stack ? e.stack : e);
      const message = e instanceof HttpError ? e.message : 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';
      if (path.startsWith('/api/')) return withHeaders(json({ error: message }, status));
      return new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  },
};
