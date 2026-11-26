import { esc, trDate, fmt, paragraphs, safeUrl, safeLink, HttpError } from './util.js';
import { getSetting, listProjects, rowToProject, rowToEvent, DEFAULT_NUMBERS } from './db.js';
import { themeVars, DEFAULT_THEME } from './theme.js';

const H = "font-family: 'Plus Jakarta Sans', Inter, sans-serif";
const MU = '#4B5B54';
const LN = '#E3EAE6';
const media = (id) => (id ? '/media/' + id : '');

async function template(env, req, name) {
  const r = await env.ASSETS.fetch(new Request(new URL(`/_t/${name}.html`, req.url)));
  if (!r.ok) throw new HttpError(500, 'Şablon bulunamadı: ' + name);
  return r.text();
}

function fill(html, { title, theme, slots = {} }) {
  html = html.replace('<!--TITLE-->', esc(title)).replace('<!--THEME-->', `<style id="tema">${themeVars(theme)}</style>`);
  for (const [k, v] of Object.entries(slots)) {
    if (v === null || v === undefined) continue; // tasarımdaki içerik kalsın
    const re = new RegExp(`<!--S:${k}-->[\\s\\S]*?<!--/S:${k}-->`);
    html = html.replace(re, () => v);
  }
  return html.replace(/<!--\/?S:\w+-->/g, '');
}

const page = (html, status = 200) =>
  new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' } });

async function publishedEvents(env, limit = 200, project = null) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM events WHERE status='published' ${project ? 'AND project=?1' : ''} ORDER BY date DESC, id DESC LIMIT ${limit | 0}`
  ).bind(...(project ? [project] : [])).all();
  return results.map(rowToEvent);
}

// ---------- parçalar ----------
function numbersHtml(list) {
  return list.filter((n) => n.value).map((n) => `<div style="flex: 1 1 160px; display: flex; flex-direction: column; gap: 6px">
<span style="${H}; font-size: 48px; font-weight: 800">${esc(n.value)}</span>
<span style="font-size: 15px; color: var(--onp)">${esc(n.label)}</span>
</div>`).join('\n');
}

const MARKS = ['<circle cx="20" cy="20" r="14"></circle>', '<rect x="7" y="7" width="26" height="26" rx="6"></rect>', '<path d="M20 5 35 33H5Z"></path>', '<path d="M6 20a14 14 0 0 1 28 0v14H6Z"></path>'];
function placeholderLogo(k, label, sub, big) {
  return `<div style="flex: 1 1 ${big ? '100%' : '230px'}; min-height: ${big ? 140 : 110}px; border: 1px dashed #B9CBC2; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 18px; box-sizing: border-box">
<span style="display: flex; align-items: center; gap: 10px"><svg aria-hidden="true" width="${big ? 44 : 34}" height="${big ? 44 : 34}" viewBox="0 0 40 40" fill="#C9D6CF">${MARKS[k % 4]}</svg><span style="${H}; font-weight: 800; font-size: ${big ? 24 : 18}px; color: #9DB5A9">${label}</span></span>
<span style="font-size: 13px; color: ${MU}">${sub}</span></div>`;
}
function logoCard(p, big) {
  const inner = p.logo
    ? `<img src="${esc(p.logo)}" alt="${esc(p.name)}" style="max-width: 100%; max-height: ${big ? 90 : 64}px; object-fit: contain; display: block">`
    : `<span style="${H}; font-weight: 800; font-size: ${big ? 26 : 19}px; color: #2F3F38; text-align: center">${esc(p.name)}</span>`;
  const sub = p.note ? `<span style="font-size: 13px; color: ${MU}">${esc(p.note)}</span>` : '';
  const tag = p.url ? 'a' : 'div';
  const href = p.url ? ` href="${esc(p.url)}" target="_blank" rel="noopener"` : '';
  return `<${tag}${href} style="flex: 1 1 ${big ? '100%' : '230px'}; min-height: ${big ? 140 : 110}px; border: 1px solid ${LN}; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 18px; box-sizing: border-box; text-decoration: none">${inner}${sub}</${tag}>`;
}
function partnerTile(p) {
  if (p.logo) return logoCard(p, false).replace('flex: 1 1 230px; min-height: 110px', 'flex: 1 1 180px; min-height: 90px');
  const tag = p.url ? 'a' : 'span';
  const href = p.url ? ` href="${esc(p.url)}" target="_blank" rel="noopener"` : '';
  return `<${tag}${href} style="flex: 1 1 180px; text-align: center; border: 1px solid ${LN}; border-radius: 16px; padding: 22px 18px; font-weight: 700; color: #2F3F38; background: #FFFFFF; text-decoration: none">${esc(p.name)}</${tag}>`;
}
function partnersSection(all) {
  const vis = all.filter((p) => p.visible);
  const main = vis.filter((p) => p.tier === 'main');
  const proj = vis.filter((p) => p.tier === 'project');
  const part = vis.filter((p) => p.tier === 'partner');
  const label = (t) => `<span style="font-size: 13px; font-weight: 700; color: ${MU}; letter-spacing: 0.06em">${t}</span>`;
  const mainHtml = main.length ? main.map((p) => logoCard(p, true)).join('') : placeholderLogo(0, 'Ana sponsorumuz olun', 'Yıllık ana ortaklık · tüm projeler', true);
  const projHtml = proj.length ? proj.map((p) => logoCard(p, false)).join('')
    : ['Bir Kalem Bir Tebessüm', 'Gençler Çocuklarımızla', 'Yeşeren Umutlar', 'Ayni destek · kırtasiye'].map((s, i) => placeholderLogo(i + 1, 'Logonuz burada', s, false)).join('');
  return `<section style="background: #FFFFFF">
<div style="max-width: 1200px; margin: 0 auto; padding: 88px 32px; display: flex; flex-direction: column; gap: 36px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 20px">
<div style="display: flex; flex-direction: column; gap: 12px; max-width: 640px"><span style="color: var(--a); font-weight: 600; font-size: 15px; letter-spacing: 0.04em">DESTEKÇİLERİMİZ VE ORTAKLARIMIZ</span><h2 style="margin: 0; font-size: 42px; line-height: 1.15; font-weight: 800">Birlikte daha güçlüyüz.</h2><p style="margin: 0; font-size: 17px; line-height: 1.6; color: ${MU}">Projelerimizi mümkün kılan şirketler ve birlikte çalıştığımız kurumlar.</p></div>
<a href="/kurumlar" style="display: inline-flex; align-items: center; gap: 8px; color: var(--p); font-weight: 700; font-size: 16px">Logonuz burada olsun <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></a></div>
<div style="display: flex; flex-direction: column; gap: 12px">${label('ANA SPONSOR')}<div style="display: flex; flex-wrap: wrap; gap: 16px">${mainHtml}</div></div>
<div style="display: flex; flex-direction: column; gap: 12px">${label('PROJE SPONSORLARI')}<div style="display: flex; flex-wrap: wrap; gap: 16px">${projHtml}</div></div>
${part.length ? `<div style="display: flex; flex-direction: column; gap: 12px">${label('KURUMSAL ORTAKLARIMIZ')}<div style="display: flex; flex-wrap: wrap; gap: 16px">${part.map(partnerTile).join('')}</div></div>` : ''}
</div>
</section>`;
}

function projectName(projects, slug) {
  return projects.find((p) => p.slug === slug)?.name || '';
}
function eventImg(e, h, extra = '') {
  const src = media(e.photos[0]);
  if (src) return `<img src="${src}" alt="${esc(e.title)}" loading="lazy" style="width: 100%; height: ${h}px; object-fit: cover; display: block${extra}">`;
  return `<div style="height: ${h}px; background: var(--soft); display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="var(--p)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M3 10h18"></path></svg></div>`;
}
function eventStatLine(e) {
  const parts = [];
  if (e.volunteers) parts.push(`${fmt(e.volunteers)} gönüllü`);
  if (e.beneficiaries) parts.push(`${fmt(e.beneficiaries)} ${esc(e.beneficiary_label || 'kişi')}`);
  if (e.hours) parts.push(`${fmt(e.hours)} saat`);
  return parts.join(' · ');
}
function eventCard(e, projects) {
  const meta = [trDate(e.date, false), projectName(projects, e.project)].filter(Boolean).map(esc).join(' · ');
  return `<article data-project="${esc(e.project || '')}" style="flex: 1 1 320px; max-width: 380px; border: 1px solid ${LN}; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column; background: #FFFFFF">
${eventImg(e, 200)}<div style="padding: 22px 24px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<span style="font-size: 13px; color: ${MU}; font-weight: 600">${meta}</span>
<h3 style="margin: 0; font-size: 20px; font-weight: 700; line-height: 1.3">${esc(e.title)}</h3>
<div style="margin-top: auto; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-top: 12px; border-top: 1px solid ${LN}"><strong style="font-size: 15px">${eventStatLine(e)}</strong><a href="/etkinlik/${e.id}" style="font-weight: 600; font-size: 15px">Oku<span class="sr"> – ${esc(e.title)}</span></a></div>
</div></article>`;
}
function featuredEvent(e, projects) {
  const meta = [trDate(e.date), projectName(projects, e.project), e.place].filter(Boolean).map(esc).join(' · ');
  const stats = [[e.volunteers, 'gönüllü'], [e.beneficiaries, e.beneficiary_label || 'kişi'], [e.hours, 'saat']].filter(([v]) => v)
    .map(([v, l]) => `<span><strong style="font-size: 26px; ${H}">${fmt(v)}</strong> ${esc(l)}</span>`).join('');
  const img = media(e.photos[0]);
  return `<article style="display: flex; flex-wrap: wrap; gap: 0; background: #FFFFFF; border-radius: 28px; overflow: hidden">
${img ? `<img src="${img}" alt="${esc(e.title)}" style="flex: 1 1 520px; min-width: 0; height: 420px; object-fit: cover; display: block">` : ''}
<div style="flex: 1 1 400px; padding: 44px; display: flex; flex-direction: column; gap: 16px; justify-content: center">
<span style="align-self: flex-start; background: var(--a); color: #FFFFFF; font-size: 13px; font-weight: 700; padding: 6px 12px; border-radius: 999px">SON ETKİNLİK</span>
<span style="font-size: 14px; color: ${MU}; font-weight: 600">${meta}</span>
<h2 style="margin: 0; font-size: 34px; line-height: 1.15; font-weight: 800">${esc(e.title)}</h2>
${e.summary ? `<p style="margin: 0; font-size: 17px; line-height: 1.6; color: ${MU}">${esc(e.summary)}</p>` : ''}
${stats ? `<div style="display: flex; flex-wrap: wrap; gap: 28px; font-size: 15px">${stats}</div>` : ''}
<a href="/etkinlik/${e.id}" style="align-self: flex-start; background: var(--p); color: #FFFFFF; text-decoration: none; padding: 14px 22px; border-radius: 999px; font-weight: 600">Etkinliği oku</a>
</div></article>`;
}
function latestSection(events, projects) {
  if (!events.length) return '';
  return `<section style="background: var(--bg)">
<div style="max-width: 1200px; margin: 0 auto; padding: 88px 32px; display: flex; flex-direction: column; gap: 32px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px"><div style="display: flex; flex-direction: column; gap: 12px"><span style="color: var(--a); font-weight: 600; font-size: 15px; letter-spacing: 0.04em">SAHADAN</span><h2 style="margin: 0; font-size: 42px; line-height: 1.15; font-weight: 800">Son etkinlikler</h2></div><a href="/etkinlikler" style="font-weight: 700; font-size: 16px">Tüm etkinlikler</a></div>
<div style="display: flex; flex-wrap: wrap; gap: 24px">${events.map((e) => eventCard(e, projects)).join('')}</div>
</div></section>`;
}

function projectCover(p, h, radius = '') {
  const src = safeUrl(p.cover);
  if (src) return `<img src="${src}" alt="${esc(p.name)}" loading="lazy" style="width: 100%; height: ${h}px; object-fit: cover; object-position: ${esc(p.cover_pos || '50% 50%')}; display: block${radius}">`;
  return `<div style="height: ${h}px; background: ${esc(/^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : 'var(--soft)')}; display: flex; align-items: center; justify-content: center${radius}">${p.icon || ''}</div>`;
}
function projectCard(p) {
  const stat = p.card_stat || [p.volunteers && `${p.volunteers} gönüllü`, p.hours && `${p.hours} saat`].filter(Boolean).join(' · ');
  return `<article data-area="${esc(p.area)}" style="flex: 1 1 320px; max-width: 380px; background: #FFFFFF; border: 1px solid ${LN}; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column">
${projectCover(p, 190)}
<div style="padding: 22px 24px 24px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<div style="display: flex; gap: 8px; flex-wrap: wrap">${p.area ? `<span style="background: var(--soft); color: var(--p); font-size: 12px; font-weight: 700; padding: 5px 10px; border-radius: 999px">${esc(p.area)}</span>` : ''}${p.sdg ? `<span style="background: var(--as); color: var(--ad); font-size: 12px; font-weight: 700; padding: 5px 10px; border-radius: 999px">${esc(p.sdg)}</span>` : ''}</div>
<h3 style="margin: 0; font-size: 20px; font-weight: 700; line-height: 1.25">${esc(p.name)}</h3>
<p style="margin: 0; font-size: 15px; line-height: 1.55; color: ${MU}">${esc(p.summary)}</p>
<div style="margin-top: auto; padding-top: 12px; border-top: 1px solid ${LN}; display: flex; justify-content: space-between; align-items: center; gap: 12px"><strong style="font-size: 15px">${esc(stat)}</strong><a href="/proje/${esc(p.slug)}" style="font-weight: 600; font-size: 15px">İncele<span class="sr"> – ${esc(p.name)}</span></a></div>
</div>
</article>`;
}

function gallery(photos, alt) {
  if (!photos.length) return '';
  return `<div style="display: flex; flex-direction: column; gap: 18px"><h2 style="margin: 0; font-size: 30px; font-weight: 800">Fotoğraflar</h2>
<div style="display: flex; flex-wrap: wrap; gap: 16px">${photos.map((id) => `<a href="${media(id)}" style="flex: 1 1 240px; display: block"><img src="${media(id)}" alt="${esc(alt)}" loading="lazy" style="width: 100%; height: 200px; object-fit: cover; border-radius: 16px; display: block"></a>`).join('')}</div></div>`;
}
const sideRow = (label, value) => (value ? `<div style="display: flex; flex-direction: column; gap: 4px"><span style="font-size: 13px; color: ${MU}; font-weight: 600">${label}</span><span style="font-size: 15px; line-height: 1.5">${esc(value)}</span></div>` : '');
const crumb = (items) => `<span style="font-size: 14px; color: ${MU}">${items.map(([t, h]) => (h ? `<a href="${h}" style="color: ${MU}">${esc(t)}</a>` : esc(t))).join(' / ')}</span>`;

function projectDetail(p, events) {
  const actions = String(p.actions || '').split('\n').map((s) => s.trim()).filter(Boolean);
  const stats = (p.stats || []).filter((s) => s.value);
  const photos = events.flatMap((e) => e.photos).slice(0, 9);
  const P = `margin: 0; font-size: 17px; line-height: 1.7; color: #2F3F38`;
  const block = (title, html) => (html ? `<div style="display: flex; flex-direction: column; gap: 14px"><h2 style="margin: 0; font-size: 30px; font-weight: 800">${title}</h2>${html}</div>` : '');
  return `<section style="background: var(--bg)">
<div style="max-width: 1200px; margin: 0 auto; padding: 56px 32px 64px; display: flex; flex-direction: column; gap: 22px">
${crumb([['Ana sayfa', '/'], ['Projeler', '/projeler'], [p.area || p.name]])}
<div style="display: flex; flex-wrap: wrap; gap: 10px">${p.sdg ? `<span style="background: var(--as); color: var(--ad); font-size: 14px; font-weight: 600; padding: 7px 14px; border-radius: 999px">${esc(p.sdg)}</span>` : ''}${p.status_line ? `<span style="background: var(--soft); color: var(--p); font-size: 14px; font-weight: 600; padding: 7px 14px; border-radius: 999px">${esc(p.status_line)}</span>` : ''}</div>
<h1 style="margin: 0; font-size: 56px; line-height: 1.05; font-weight: 800; letter-spacing: -0.02em">${esc(p.name)}</h1>
<p style="margin: 0; font-size: 20px; line-height: 1.6; color: ${MU}; max-width: 760px">${esc(p.lead || p.summary)}</p>
</div></section>
<section><div style="max-width: 1200px; margin: 0 auto; padding: 56px 32px; display: flex; flex-wrap: wrap; gap: 48px; align-items: flex-start">
<div style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 48px">
${safeUrl(p.cover) || p.icon ? projectCover(p, 420, '; border-radius: 24px') : ''}
${block('Sorun', paragraphs(p.problem, P))}
${block('Ne yaptık?', actions.length ? `<ul style="margin: 0; padding-left: 22px; font-size: 17px; line-height: 1.8; color: #2F3F38">${actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '')}
${block('Sonuçlar', stats.length ? `<div style="display: flex; flex-wrap: wrap; gap: 16px">${stats.map((s) => `<div style="flex: 1 1 150px; background: var(--bg); border-radius: 18px; padding: 22px; display: flex; flex-direction: column; gap: 4px"><span style="${H}; font-size: 36px; font-weight: 800; color: var(--p)">${esc(s.value)}</span><span style="font-size: 14px; color: ${MU}">${esc(s.label)}</span></div>`).join('')}</div>` : '')}
${p.quote ? `<figure style="margin: 0; background: var(--pd); color: #FFFFFF; border-radius: 24px; padding: 36px; display: flex; flex-direction: column; gap: 16px"><blockquote style="margin: 0; ${H}; font-size: 24px; line-height: 1.45; font-weight: 600">“${esc(p.quote)}”</blockquote>${p.quote_by ? `<figcaption style="font-size: 15px; color: var(--onp)">${esc(p.quote_by)}</figcaption>` : ''}</figure>` : ''}
${events.length ? block('Bu projeden etkinlikler', `<div style="display: flex; flex-wrap: wrap; gap: 20px">${events.slice(0, 6).map((e) => eventCard(e, [p])).join('')}</div>`) : ''}
${gallery(photos, p.name)}
${block('Sıradaki hedef', paragraphs(p.goal, P))}
</div>
<aside style="flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 20px">
<div style="border: 1px solid ${LN}; border-radius: 22px; padding: 26px; display: flex; flex-direction: column; gap: 16px">
<h2 style="margin: 0; font-size: 20px; font-weight: 700">Proje künyesi</h2>
${sideRow('ALAN', p.area)}${sideRow('BÖLGE', p.region)}${sideRow('YÜRÜTEN', 'Gönül Elçileri · Anı Elinde Tutanlar')}${sideRow('GÖNÜLLÜ', p.volunteers && p.volunteers + ' kişi')}${sideRow('GÖNÜLLÜLÜK SAATİ', p.hours)}${sideRow('DESTEKÇİLER', p.supporters)}${sideRow('BM AMACI', p.sdg)}
</div>
<div style="background: var(--as); border-radius: 22px; padding: 26px; display: flex; flex-direction: column; gap: 14px">
<h2 style="margin: 0; font-size: 20px; font-weight: 700">Bu projeye destek olun</h2>
<p style="margin: 0; font-size: 15px; line-height: 1.6; color: ${MU}">${esc(p.support_text || 'Kurumunuz bu projenin bir dönemini üstlenebilir; birlikte planlayalım.')}</p>
<a href="/kurumlar" style="background: var(--a); color: #FFFFFF; text-decoration: none; padding: 14px 20px; border-radius: 999px; font-weight: 600; text-align: center">Kurumsal destek</a>
<a href="/gonullu-ol" style="background: #FFFFFF; color: var(--ad); text-decoration: none; padding: 14px 20px; border-radius: 999px; font-weight: 600; text-align: center">Gönüllü olarak katıl</a>
</div>
</aside></div></section>`;
}

function eventDetail(e, project) {
  const meta = [trDate(e.date), project?.name, e.place].filter(Boolean).map(esc).join(' · ');
  const stats = [[e.volunteers, 'gönüllü'], [e.beneficiaries, e.beneficiary_label || 'kişi'], [e.hours, 'saat']].filter(([v]) => v);
  const P = `margin: 0; font-size: 18px; line-height: 1.75; color: #2F3F38`;
  return `<section style="background: var(--bg)">
<div style="max-width: 900px; margin: 0 auto; padding: 56px 32px 48px; display: flex; flex-direction: column; gap: 18px">
${crumb([['Ana sayfa', '/'], ['Etkinlikler', '/etkinlikler'], [e.title]])}
<span style="font-size: 15px; color: ${MU}; font-weight: 600">${meta}</span>
<h1 style="margin: 0; font-size: 48px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em">${esc(e.title)}</h1>
${stats.length ? `<div style="display: flex; flex-wrap: wrap; gap: 12px">${stats.map(([v, l]) => `<span style="background: #FFFFFF; border: 1px solid ${LN}; border-radius: 999px; padding: 8px 16px; font-size: 15px"><strong style="${H}">${fmt(v)}</strong> ${esc(l)}</span>`).join('')}</div>` : ''}
</div></section>
<section><div style="max-width: 900px; margin: 0 auto; padding: 48px 32px 80px; display: flex; flex-direction: column; gap: 32px">
${e.photos[0] ? `<img src="${media(e.photos[0])}" alt="${esc(e.title)}" style="width: 100%; max-height: 560px; object-fit: cover; border-radius: 24px; display: block">` : ''}
${e.summary ? `<p style="margin: 0; font-size: 21px; line-height: 1.6; color: #13221C; font-weight: 500">${esc(e.summary)}</p>` : ''}
${paragraphs(e.body, P)}
${gallery(e.photos.slice(1), e.title)}
<div style="display: flex; flex-wrap: wrap; gap: 14px; padding-top: 12px">
${project ? `<a href="/proje/${esc(project.slug)}" style="background: var(--p); color: #FFFFFF; text-decoration: none; padding: 14px 22px; border-radius: 999px; font-weight: 600">${esc(project.name)} projesi</a>` : ''}
<a href="/gonullu-ol" style="background: #FFFFFF; color: var(--p); text-decoration: none; padding: 12px 22px; border-radius: 999px; font-weight: 600; border: 2px solid var(--p)">Sen de gönüllü ol</a>
</div></div></section>`;
}

function notFound() {
  return `<section style="background: var(--bg)"><div style="max-width: 900px; margin: 0 auto; padding: 96px 32px; display: flex; flex-direction: column; gap: 18px; align-items: flex-start">
<h1 style="margin: 0; font-size: 48px; font-weight: 800">Sayfa bulunamadı</h1><p style="margin: 0; font-size: 18px; color: ${MU}">Aradığınız sayfa taşınmış ya da kaldırılmış olabilir.</p>
<a href="/" style="background: var(--p); color: #FFFFFF; text-decoration: none; padding: 14px 22px; border-radius: 999px; font-weight: 600">Ana sayfaya dön</a></div></section>`;
}

// ---------- rotalar ----------
const ROUTES = {
  '/': 'index', '/projeler': 'projeler', '/etkinlikler': 'etkinlikler', '/kurumlar': 'kurumlar', '/hakkimizda': 'hakkimizda', '/gonullu-ol': 'gonullu-ol',
};
const TITLES = {
  index: 'Gönül Elçileri – Gençlerin gönlünden, toplumun her köşesine', projeler: 'Projeler – Gönül Elçileri', etkinlikler: 'Etkinlikler – Gönül Elçileri',
  kurumlar: 'Kurumlar İçin – Gönül Elçileri', hakkimizda: 'Hakkımızda – Gönül Elçileri', 'gonullu-ol': 'Gönüllü Ol – Gönül Elçileri',
};

export async function renderPage(req, env, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const theme = await getSetting(env, 'theme', DEFAULT_THEME);
  const name = ROUTES[path];

  if (name) {
    const slots = {};
    const html = await template(env, req, name);
    if (name === 'index') {
      const [numbers, partners, events, projects] = await Promise.all([
        getSetting(env, 'numbers', DEFAULT_NUMBERS),
        env.DB.prepare(`SELECT * FROM partners ORDER BY sort, id`).all().then((r) => r.results),
        publishedEvents(env, 3),
        listProjects(env, true),
      ]);
      slots.numbers = numbersHtml(numbers);
      slots.partners = partnersSection(partners);
      slots.latest = latestSection(events, projects);
    }
    if (name === 'projeler') {
      const projects = await listProjects(env, true);
      slots.projects = projects.map(projectCard).join('');
    }
    if (name === 'etkinlikler') {
      const [events, projects] = await Promise.all([publishedEvents(env), listProjects(env, true)]);
      if (events.length) {
        slots.featured = featuredEvent(events[0], projects);
        const used = [...new Set(events.map((e) => e.project).filter(Boolean))];
        slots.filter = `<select id="proje-filtre" data-filter="project" style="border: 1px solid #C9D6CF; border-radius: 12px; padding: 10px 14px; font-size: 15px; background: #FFFFFF"><option value="">Tüm projeler</option>${used.map((s) => `<option value="${esc(s)}">${esc(projectName(projects, s) || s)}</option>`).join('')}</select>`;
        slots.events = events.length > 1 ? events.slice(1).map((e) => eventCard(e, projects)).join('') : `<p style="margin: 0; color: ${MU}">Yeni etkinlikler eklendikçe burada görünecek.</p>`;
      }
    }
    return page(fill(html, { title: TITLES[name], theme, slots }));
  }

  let m = path.match(/^\/proje\/([a-z0-9-]+)$/);
  if (m) {
    const r = await env.DB.prepare(`SELECT * FROM projects WHERE slug=? AND visible=1`).bind(m[1]).first();
    const html = await template(env, req, 'sayfa');
    if (!r) return page(fill(html, { title: 'Bulunamadı – Gönül Elçileri', theme, slots: { main: notFound() } }), 404);
    const p = rowToProject(r);
    const events = await publishedEvents(env, 30, p.slug);
    return page(fill(html, { title: `${p.name} – Gönül Elçileri`, theme, slots: { main: projectDetail(p, events) } }));
  }
  m = path.match(/^\/etkinlik\/(\d+)$/);
  if (m) {
    const r = await env.DB.prepare(`SELECT * FROM events WHERE id=? AND status='published'`).bind(+m[1]).first();
    const html = await template(env, req, 'sayfa');
    if (!r) return page(fill(html, { title: 'Bulunamadı – Gönül Elçileri', theme, slots: { main: notFound() } }), 404);
    const e = rowToEvent(r);
    const pr = e.project ? await env.DB.prepare(`SELECT * FROM projects WHERE slug=?`).bind(e.project).first() : null;
    return page(fill(html, { title: `${e.title} – Gönül Elçileri`, theme, slots: { main: eventDetail(e, pr ? rowToProject(pr) : null) } }));
  }
  return null;
}

export async function notFoundPage(req, env) {
  const theme = await getSetting(env, 'theme', DEFAULT_THEME);
  const html = await template(env, req, 'sayfa');
  return page(fill(html, { title: 'Bulunamadı – Gönül Elçileri', theme, slots: { main: notFound() } }), 404);
}

export async function serveMedia(env, id) {
  const r = await env.DB.prepare(`SELECT mime, data FROM media WHERE id=?`).bind(id).first();
  if (!r) return new Response('Bulunamadı', { status: 404 });
  const bytes = r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : Uint8Array.from(r.data);
  return new Response(bytes, { headers: { 'content-type': r.mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}
