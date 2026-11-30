import { esc, paragraphs, safeUrl, HttpError } from './util.js';
function trDate(iso, withDay = true) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return '';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const M = t('months')[m - 1];
  return withDay ? `${d} ${M} ${y}` : `${M} ${y}`;
}
const fmt = (n) => (n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString(t('locale')));
import { getSetting, listProjects, rowToProject, rowToEvent, DEFAULT_NUMBERS } from './db.js';
import { themeVars, DEFAULT_THEME } from './theme.js';
import { currentUser } from './auth.js';
import { DEFAULT_SHOP, SHOP_ICONS, SHOP_STATUS } from './shop-data.js';
import { DEFAULT_KVKK, kvkkHtml } from './kvkk.js';
import { DEFAULT_CONTACT, normalizeContact } from './contact.js';

const H = "font-family: 'Plus Jakarta Sans', Inter, sans-serif";

// ---------- dil ----------
const T = {
  tr: {
    supporters: 'DESTEKÇİLERİMİZ VE ORTAKLARIMIZ', together: 'Birlikte daha güçlüyüz.', togetherSub: 'Projelerimizi mümkün kılan şirketler ve birlikte çalıştığımız kurumlar.',
    logoHere: 'Logonuz burada olsun', mainSponsor: 'ANA SPONSOR', projectSponsors: 'PROJE SPONSORLARI', partners: 'KURUMSAL ORTAKLARIMIZ',
    beMain: 'Ana sponsorumuz olun', mainSub: 'Yıllık ana ortaklık · tüm projeler', yourLogo: 'Logonuz burada',
    phProjects: ['Bir Kalem Bir Tebessüm', 'Gençler Çocuklarımızla', 'Yeşeren Umutlar', 'Ayni destek · kırtasiye'],
    volunteers: 'gönüllü', people: 'kişi', hours: 'saat', read: 'Oku', latestEvent: 'SON ETKİNLİK', readEvent: 'Etkinliği oku',
    fromField: 'SAHADAN', latest: 'Son etkinlikler', allEvents: 'Tüm etkinlikler', allProjects: 'Tüm projeler', moreSoon: 'Yeni etkinlikler eklendikçe burada görünecek.',
    view: 'İncele', home: 'Ana sayfa', projects: 'Projeler', events: 'Etkinlikler',
    problem: 'Sorun', did: 'Ne yaptık?', results: 'Sonuçlar', projEvents: 'Bu projeden etkinlikler', photos: 'Fotoğraflar', next: 'Sıradaki hedef',
    card: 'Proje künyesi', area: 'ALAN', region: 'BÖLGE', runBy: 'YÜRÜTEN', vol: 'GÖNÜLLÜ', volHours: 'GÖNÜLLÜLÜK SAATİ', backers: 'DESTEKÇİLER', sdg: 'BM AMACI',
    supportThis: 'Bu projeye destek olun', supportDefault: 'Kurumunuz bu projenin bir dönemini üstlenebilir; birlikte planlayalım.', corpSupport: 'Kurumsal destek', joinVol: 'Gönüllü olarak katıl',
    projectLink: (n) => `${n} projesi`, volunteerToo: 'Sen de gönüllü ol',
    shopNav: 'Destek Ol', shopTitle: 'Destek Ol – Gönül Elçileri', shopEyebrow: 'DESTEK OL', shopHow: 'Nasıl işliyor?',
    shopSteps: [['Ürününü seç', 'Maskotumuz ve logomuzla hazırladığımız ürünlerden beğendiğini seç.'], ['Ön talebini bırak', 'Formu doldur; satış başladığında seninle iletişime geçelim.'], ['Gelir projelere gitsin', 'Elde edilen gelir sosyal sorumluluk projelerimize aktarılır.']],
    shopProducts: 'Ürünlerimiz', shopProductsSub: 'Ürünlerimiz hazırlık aşamasında. Fiyatlar satış başladığında açıklanacak.', priceSoon: 'Fiyat yakında', request: 'Ön talep bırak',
    formTitle: 'Ön talep bırak', formSub: 'Satış başladığında ilk sen haberdar ol. Ödeme alınmaz; bu yalnızca bir ilgi bildirimidir.',
    fName: 'Ad soyad', fEmail: 'E-posta', fPhone: 'Telefon', fProduct: 'İlgilendiğin ürün', fAny: 'Birden fazla / henüz karar vermedim', fQty: 'Adet', fMsg: 'Notun', fMsgPh: 'Beden, renk ya da başka bir isteğin varsa yaz.',
    fKvkk: ['', 'Kişisel Verilerin Korunması Aydınlatma Metni', '’ni okudum.'], kvkkTitle: 'KVKK Aydınlatma Metni – Gönül Elçileri', fSend: 'Ön talebimi gönder', fHoney: 'Bu alanı boş bırakın',
    preview: 'Önizleme: Bu sayfa şu anda gizli. Yalnızca panele giriş yapmış kişiler görebilir; menüde görünmez. Yayınlamak için panelde “Destek Ol” bölümünü kullanın.',
    nf: 'Sayfa bulunamadı', nfSub: 'Aradığınız sayfa taşınmış ya da kaldırılmış olabilir.', backHome: 'Ana sayfaya dön', nfTitle: 'Bulunamadı – Gönül Elçileri',
    months: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], locale: 'tr-TR',
  },
  en: {
    supporters: 'OUR SUPPORTERS AND PARTNERS', together: 'Stronger together.', togetherSub: 'The companies that make our projects possible and the institutions we work with.',
    logoHere: 'Put your logo here', mainSponsor: 'MAIN SPONSOR', projectSponsors: 'PROJECT SPONSORS', partners: 'INSTITUTIONAL PARTNERS',
    beMain: 'Become our main sponsor', mainSub: 'Annual main partnership · all projects', yourLogo: 'Your logo here',
    phProjects: ['One Pencil, One Smile', 'Youth Meet Our Children', 'Growing Hopes', 'In-kind support · stationery'],
    volunteers: 'volunteers', people: 'people', hours: 'hours', read: 'Read', latestEvent: 'LATEST EVENT', readEvent: 'Read more',
    fromField: 'FROM THE FIELD', latest: 'Latest events', allEvents: 'All events', allProjects: 'All projects', moreSoon: 'New events will appear here as they are added.',
    view: 'View', home: 'Home', projects: 'Projects', events: 'Events',
    problem: 'The challenge', did: 'What we did', results: 'Results', projEvents: 'Events from this project', photos: 'Photos', next: 'Next goal',
    card: 'Project details', area: 'AREA', region: 'REGION', runBy: 'RUN BY', vol: 'VOLUNTEERS', volHours: 'VOLUNTEER HOURS', backers: 'SUPPORTERS', sdg: 'UN GOAL',
    supportThis: 'Support this project', supportDefault: 'Your company can take on a term of this project; let us plan it together.', corpSupport: 'Corporate support', joinVol: 'Join as a volunteer',
    projectLink: (n) => `Project: ${n}`, volunteerToo: 'Volunteer with us',
    shopNav: 'Support Us', shopTitle: 'Support Us – Gönül Elçileri', shopEyebrow: 'SUPPORT US', shopHow: 'How it works',
    shopSteps: [['Choose a product', 'Pick your favourite from the products we design with our mascot and logo.'], ['Leave a pre-order request', 'Fill in the form and we will contact you when sales begin.'], ['Income goes to our projects', 'The income is transferred to our social responsibility projects.']],
    shopProducts: 'Our products', shopProductsSub: 'Our products are still being prepared. Prices will be announced when sales begin.', priceSoon: 'Price coming soon', request: 'Leave a request',
    formTitle: 'Leave a pre-order request', formSub: 'Be the first to know when sales begin. No payment is taken; this is only a notice of interest.',
    fName: 'Full name', fEmail: 'Email', fPhone: 'Phone', fProduct: 'Product you are interested in', fAny: 'More than one / not sure yet', fQty: 'Quantity', fMsg: 'Your note', fMsgPh: 'Let us know your size, colour or any other request.',
    fKvkk: ['I have read the ', 'Privacy Notice', '.'], kvkkTitle: 'Privacy Notice – Gönül Elçileri', fSend: 'Send my request', fHoney: 'Leave this field empty',
    preview: 'Preview: this page is currently hidden. Only people signed in to the panel can see it, and it is not in the menu. Publish it from the “Destek Ol” section of the panel.',
    nf: 'Page not found', nfSub: 'The page you are looking for may have moved or been removed.', backHome: 'Back to home', nfTitle: 'Not found – Gönül Elçileri',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], locale: 'en-GB',
  },
};
const AREA_EN = { 'Eğitim': 'Education', 'Çocuk': 'Children', 'Çevre': 'Environment', 'Kuşaklar arası': 'Intergenerational', 'Kapsayıcılık': 'Inclusion', 'Yardımlaşma': 'Mutual aid', 'Hayvan dostları': 'Animal friends' };
const SDG_EN = ['No Poverty', 'Zero Hunger', 'Good Health and Well-being', 'Quality Education', 'Gender Equality', 'Clean Water and Sanitation', 'Affordable and Clean Energy', 'Decent Work and Economic Growth', 'Industry, Innovation and Infrastructure', 'Reduced Inequalities', 'Sustainable Cities and Communities', 'Responsible Consumption and Production', 'Climate Action', 'Life Below Water', 'Life on Land', 'Peace, Justice and Strong Institutions', 'Partnerships for the Goals'];
let L = 'tr';
const t = (k) => T[L][k];
const loc = (o, k) => (L === 'en' && o?.en?.[k] ? o.en[k] : o?.[k]) || '';
const area = (a) => (L === 'en' ? AREA_EN[a] || a : a) || '';
function sdgText(p, long) {
  if (L === 'en' && p.en?.sdg) return p.en.sdg;
  if (L !== 'en') return p.sdg || '';
  const m = String(p.sdg || '').match(/(\d+)/);
  if (!m) return p.sdg || '';
  const n = +m[1];
  return long && SDG_EN[n - 1] ? `SDG ${n} – ${SDG_EN[n - 1]}` : `SDG ${n}`;
}
const P = {
  tr: { kvkk: '/kvkk', shop: '/destek', home: '/', projects: '/projeler', events: '/etkinlikler', corp: '/kurumlar', vol: '/gonullu-ol', project: (s) => `/proje/${s}`, event: (i) => `/etkinlik/${i}` },
  en: { kvkk: '/en/privacy', shop: '/en/support', home: '/en', projects: '/en/projects', events: '/en/events', corp: '/en/corporate', vol: '/en/volunteer', project: (s) => `/en/project/${s}`, event: (i) => `/en/event/${i}` },
};
const u = (k, x) => (typeof P[L][k] === 'function' ? P[L][k](x) : P[L][k]);
const PAIRS = [['/', '/en'], ['/projeler', '/en/projects'], ['/etkinlikler', '/en/events'], ['/kurumlar', '/en/corporate'], ['/hakkimizda', '/en/about'], ['/gonullu-ol', '/en/volunteer'], ['/destek', '/en/support'], ['/kvkk', '/en/privacy']];
function altPath(path) {
  for (const [tr, en] of PAIRS) { if (path === tr) return en; if (path === en) return tr; }
  let m = path.match(/^\/proje\/(.+)$/); if (m) return `/en/project/${m[1]}`;
  m = path.match(/^\/en\/project\/(.+)$/); if (m) return `/proje/${m[1]}`;
  m = path.match(/^\/etkinlik\/(\d+)$/); if (m) return `/en/event/${m[1]}`;
  m = path.match(/^\/en\/event\/(\d+)$/); if (m) return `/etkinlik/${m[1]}`;
  return L === 'en' ? '/' : '/en';
}
function langSwitch(path) {
  const other = altPath(path);
  const a = (code, href, cur) => cur
    ? `<span aria-current="true" style="color: #13221C; font-weight: 800">${code}</span>`
    : `<a href="${href}" lang="${code.toLowerCase()}" hreflang="${code.toLowerCase()}" style="color: #4B5B54; text-decoration: none; font-weight: 600">${code}<span class="sr">${code === 'EN' ? ' – English' : ' – Türkçe'}</span></a>`;
  return `<span style="display: inline-flex; gap: 6px; align-items: center; font-size: 15px" aria-label="${L === 'en' ? 'Language' : 'Dil'}">${a('TR', L === 'tr' ? path : other, L === 'tr')}<span aria-hidden="true" style="color: #C9D6CF">|</span>${a('EN', L === 'en' ? path : other, L === 'en')}</span>`;
}
const MU = '#4B5B54';
const LN = '#E3EAE6';
const media = (id) => (id ? '/media/' + id : '');

async function template(env, req, name) {
  const r = await env.ASSETS.fetch(new Request(new URL(`/_t/${L === 'en' ? 'en/' : ''}${name}.html`, req.url)));
  if (!r.ok) throw new HttpError(500, 'Şablon bulunamadı: ' + name);
  return r.text();
}

// Alt bilgi: panelde "İletişim bilgileri"nden gelir; şablonlardaki sabit footer'ın yerine konur
function footerHtml(c) {
  const en = L === 'en';
  const col = 'flex: 1 1 200px; display: flex; flex-direction: column; gap: 8px; font-size: 15px';
  const head = (x) => `<span style="color: #FFFFFF; font-weight: 600">${x}</span>`;
  const lnk = 'color: var(--onp)';
  const contact = [
    c.address && `<span>${esc(c.address)}</span>`,
    c.email && `<a href="mailto:${esc(c.email)}" style="${lnk}">${esc(c.email)}</a>`,
    c.phone && `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}" style="${lnk}">${esc(c.phone)}</a>`,
  ].filter(Boolean);
  const social = c.social.map((s) => (s.url ? `<a href="${esc(s.url)}" rel="noopener" target="_blank" style="${lnk}">${esc(s.label)}<span class="sr">${en ? ' (opens in a new tab)' : ' (yeni sekmede açılır)'}</span></a>` : `<span>${esc(s.label)}</span>`));
  const about = en ? c.about_en || c.about_tr : c.about_tr;
  return `<footer style="background: var(--deep); color: var(--onp)">
<div style="max-width: 1200px; margin: 0 auto; padding: 56px 32px 28px; display: flex; flex-direction: column; gap: 32px">
<div style="display: flex; flex-wrap: wrap; gap: 40px; justify-content: space-between">
<div style="flex: 1 1 300px; display: flex; flex-direction: column; gap: 10px"><span style="font-family: 'Plus Jakarta Sans', Inter, sans-serif; font-weight: 800; font-size: 22px; color: #FFFFFF">Gönül Elçileri</span>${about ? `<span style="font-size: 15px; line-height: 1.6">${esc(about)}</span>` : ''}</div>
${contact.length ? `<div style="${col}">${head(en ? 'Contact' : 'İletişim')}${contact.join('')}</div>` : ''}
${social.length ? `<div style="${col}">${head(en ? 'Follow us' : 'Takip edin')}${social.join('')}</div>` : ''}
</div>
<div style="border-top: 1px solid var(--deepl); padding-top: 18px; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; font-size: 13px; color: var(--onp2)"><span>© ${new Date().getFullYear()} ${esc(c.owner)}</span><span><a href="${P[L].kvkk}" style="color: inherit">${en ? 'Privacy notice (KVKK)' : 'KVKK'}</a> · ${en ? 'Child protection policy' : 'Çocuk Koruma Politikası'} · <a href="/panel" style="color: var(--onp2)">${en ? 'Admin login' : 'Yönetim girişi'}</a></span></div>
</div>
</footer>`;
}

function fill(html, { title, theme, slots = {}, path = '/', shop = null, contact = null, noindex = false }) {
  const other = altPath(path);
  const [trP, enP] = L === 'tr' ? [path, other] : [other, path];
  const head = `<style id="tema">${themeVars(theme)}</style>\n<link rel="alternate" hreflang="tr" href="${trP}">\n<link rel="alternate" hreflang="en" href="${enP}">${noindex ? '\n<meta name="robots" content="noindex">' : ''}`;
  // Destek Ol yayındaysa menüde görünür
  const cur = path === u('shop');
  const shopLink = shop?.published ? `<a href="${u('shop')}" ${cur ? 'aria-current="page" ' : ''}style="color: ${cur ? 'var(--p)' : '#13221C'}; text-decoration: none; font-weight: ${cur ? 700 : 500}">${t('shopNav')}</a>\n` : '';
  html = html.replace(/<footer[\s\S]*?<\/footer>/, () => footerHtml(contact || normalizeContact(DEFAULT_CONTACT)));
  html = html.replace('<!--TITLE-->', esc(title)).replace('<!--THEME-->', head).replace('<!--LANG-->', shopLink + langSwitch(path));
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
  const v = (n) => (L === 'en' ? n.value_en || n.value : n.value);
  const l = (n) => (L === 'en' ? n.label_en || n.label : n.label);
  return list.filter((n) => n.value).map((n) => `<div style="flex: 1 1 160px; display: flex; flex-direction: column; gap: 6px">
<span style="${H}; font-size: 48px; font-weight: 800">${esc(v(n))}</span>
<span style="font-size: 15px; color: var(--onp)">${esc(l(n))}</span>
</div>`).join('\n');
}

const MARKS = ['<circle cx="20" cy="20" r="14"></circle>', '<rect x="7" y="7" width="26" height="26" rx="6"></rect>', '<path d="M20 5 35 33H5Z"></path>', '<path d="M6 20a14 14 0 0 1 28 0v14H6Z"></path>'];
function placeholderLogo(k, label, sub, big) {
  return `<div style="flex: 1 1 ${big ? '100%' : '230px'}; min-height: ${big ? 140 : 110}px; border: 1px dashed #B9CBC2; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 18px; box-sizing: border-box">
<span style="display: flex; align-items: center; gap: 10px"><svg aria-hidden="true" width="${big ? 44 : 34}" height="${big ? 44 : 34}" viewBox="0 0 40 40" fill="#C9D6CF">${MARKS[k % 4]}</svg><span style="${H}; font-weight: 800; font-size: ${big ? 24 : 18}px; color: #9DB5A9">${label}</span></span>
<span style="font-size: 13px; color: ${MU}">${sub}</span></div>`;
}
const pname = (p) => (L === 'en' && p.name_en ? p.name_en : p.name);
const pnote = (p) => (L === 'en' && p.note_en ? p.note_en : p.note);
function logoCard(p, big) {
  p = { ...p, name: pname(p), note: pnote(p) };
  const inner = p.logo
    ? `<img src="${esc(p.logo)}" alt="${esc(p.name)}" style="max-width: 100%; max-height: ${big ? 90 : 64}px; object-fit: contain; display: block">`
    : `<span style="${H}; font-weight: 800; font-size: ${big ? 26 : 19}px; color: #2F3F38; text-align: center">${esc(p.name)}</span>`;
  const sub = p.note ? `<span style="font-size: 13px; color: ${MU}">${esc(p.note)}</span>` : '';
  const tag = p.url ? 'a' : 'div';
  const href = p.url ? ` href="${esc(p.url)}" target="_blank" rel="noopener"` : '';
  return `<${tag}${href} style="flex: 1 1 ${big ? '100%' : '230px'}; min-height: ${big ? 140 : 110}px; border: 1px solid ${LN}; border-radius: 18px; background: #FFFFFF; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 18px; box-sizing: border-box; text-decoration: none">${inner}${sub}</${tag}>`;
}
function partnerTile(p) {
  p = { ...p, name: pname(p), note: pnote(p) };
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
  const mainHtml = main.length ? main.map((p) => logoCard(p, true)).join('') : placeholderLogo(0, t('beMain'), t('mainSub'), true);
  const projHtml = proj.length ? proj.map((p) => logoCard(p, false)).join('')
    : t('phProjects').map((s, i) => placeholderLogo(i + 1, t('yourLogo'), s, false)).join('');
  return `<section style="background: #FFFFFF">
<div style="max-width: 1200px; margin: 0 auto; padding: 88px 32px; display: flex; flex-direction: column; gap: 36px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 20px">
<div style="display: flex; flex-direction: column; gap: 12px; max-width: 640px"><span style="color: var(--a); font-weight: 600; font-size: 15px; letter-spacing: 0.04em">${t('supporters')}</span><h2 style="margin: 0; font-size: 42px; line-height: 1.15; font-weight: 800">${t('together')}</h2><p style="margin: 0; font-size: 17px; line-height: 1.6; color: ${MU}">${t('togetherSub')}</p></div>
<a href="${u('corp')}" style="display: inline-flex; align-items: center; gap: 8px; color: var(--p); font-weight: 700; font-size: 16px">${t('logoHere')} <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></a></div>
<div style="display: flex; flex-direction: column; gap: 12px">${label(t('mainSponsor'))}<div style="display: flex; flex-wrap: wrap; gap: 16px">${mainHtml}</div></div>
<div style="display: flex; flex-direction: column; gap: 12px">${label(t('projectSponsors'))}<div style="display: flex; flex-wrap: wrap; gap: 16px">${projHtml}</div></div>
${part.length ? `<div style="display: flex; flex-direction: column; gap: 12px">${label(t('partners'))}<div style="display: flex; flex-wrap: wrap; gap: 16px">${part.map(partnerTile).join('')}</div></div>` : ''}
</div>
</section>`;
}

function projectName(projects, slug) {
  const p = projects.find((x) => x.slug === slug);
  return p ? loc(p, 'name') : '';
}
const etitle = (e) => loc(e, 'title');
function eventImg(e, h, extra = '') {
  const src = media(e.photos[0]);
  if (src) return `<img src="${src}" alt="${esc(etitle(e))}" loading="lazy" style="width: 100%; height: ${h}px; object-fit: cover; display: block${extra}">`;
  return `<div style="height: ${h}px; background: var(--soft); display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="var(--p)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect x="3" y="4" width="18" height="18" rx="2"></rect><path d="M3 10h18"></path></svg></div>`;
}
function eventStatLine(e) {
  const parts = [];
  if (e.volunteers) parts.push(`${fmt(e.volunteers)} ${t('volunteers')}`);
  if (e.beneficiaries) parts.push(`${fmt(e.beneficiaries)} ${esc(loc(e, 'beneficiary_label') || t('people'))}`);
  if (e.hours) parts.push(`${fmt(e.hours)} ${t('hours')}`);
  return parts.join(' · ');
}
function eventCard(e, projects) {
  const meta = [trDate(e.date, false), projectName(projects, e.project)].filter(Boolean).map(esc).join(' · ');
  return `<article data-project="${esc(e.project || '')}" style="flex: 1 1 320px; max-width: 380px; border: 1px solid ${LN}; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column; background: #FFFFFF">
${eventImg(e, 200)}<div style="padding: 22px 24px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<span style="font-size: 13px; color: ${MU}; font-weight: 600">${meta}</span>
<h3 style="margin: 0; font-size: 20px; font-weight: 700; line-height: 1.3">${esc(etitle(e))}</h3>
<div style="margin-top: auto; display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-top: 12px; border-top: 1px solid ${LN}"><strong style="font-size: 15px">${eventStatLine(e)}</strong><a href="${u('event', e.id)}" style="font-weight: 600; font-size: 15px">${t('read')}<span class="sr"> – ${esc(etitle(e))}</span></a></div>
</div></article>`;
}
function featuredEvent(e, projects) {
  const meta = [trDate(e.date), projectName(projects, e.project), e.place].filter(Boolean).map(esc).join(' · ');
  const stats = [[e.volunteers, t('volunteers')], [e.beneficiaries, loc(e, 'beneficiary_label') || t('people')], [e.hours, t('hours')]].filter(([v]) => v)
    .map(([v, l]) => `<span><strong style="font-size: 26px; ${H}">${fmt(v)}</strong> ${esc(l)}</span>`).join('');
  const img = media(e.photos[0]);
  return `<article style="display: flex; flex-wrap: wrap; gap: 0; background: #FFFFFF; border-radius: 28px; overflow: hidden">
${img ? `<img src="${img}" alt="${esc(etitle(e))}" style="flex: 1 1 520px; min-width: 0; height: 420px; object-fit: cover; display: block">` : ''}
<div style="flex: 1 1 400px; padding: 44px; display: flex; flex-direction: column; gap: 16px; justify-content: center">
<span style="align-self: flex-start; background: var(--a); color: #FFFFFF; font-size: 13px; font-weight: 700; padding: 6px 12px; border-radius: 999px">${t('latestEvent')}</span>
<span style="font-size: 14px; color: ${MU}; font-weight: 600">${meta}</span>
<h2 style="margin: 0; font-size: 34px; line-height: 1.15; font-weight: 800">${esc(etitle(e))}</h2>
${loc(e, 'summary') ? `<p style="margin: 0; font-size: 17px; line-height: 1.6; color: ${MU}">${esc(loc(e, 'summary'))}</p>` : ''}
${stats ? `<div style="display: flex; flex-wrap: wrap; gap: 28px; font-size: 15px">${stats}</div>` : ''}
<a href="${u('event', e.id)}" style="align-self: flex-start; background: var(--p); color: #FFFFFF; text-decoration: none; padding: 14px 22px; border-radius: 999px; font-weight: 600">${t('readEvent')}</a>
</div></article>`;
}
function latestSection(events, projects) {
  if (!events.length) return '';
  return `<section style="background: var(--bg)">
<div style="max-width: 1200px; margin: 0 auto; padding: 88px 32px; display: flex; flex-direction: column; gap: 32px">
<div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px"><div style="display: flex; flex-direction: column; gap: 12px"><span style="color: var(--a); font-weight: 600; font-size: 15px; letter-spacing: 0.04em">${t('fromField')}</span><h2 style="margin: 0; font-size: 42px; line-height: 1.15; font-weight: 800">${t('latest')}</h2></div><a href="${u('events')}" style="font-weight: 700; font-size: 16px">${t('allEvents')}</a></div>
<div style="display: flex; flex-wrap: wrap; gap: 24px">${events.map((e) => eventCard(e, projects)).join('')}</div>
</div></section>`;
}

function projectCover(p, h, radius = '') {
  const src = safeUrl(p.cover);
  if (src) return `<img src="${src}" alt="${esc(loc(p, 'name'))}" loading="lazy" style="width: 100%; height: ${h}px; object-fit: cover; object-position: ${esc(p.cover_pos || '50% 50%')}; display: block${radius}">`;
  return `<div style="height: ${h}px; background: ${esc(/^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : 'var(--soft)')}; display: flex; align-items: center; justify-content: center${radius}">${p.icon || ''}</div>`;
}
function projectCard(p) {
  const stat = loc(p, 'card_stat') || [p.volunteers && `${p.volunteers} ${t('volunteers')}`, p.hours && `${p.hours} ${t('hours')}`].filter(Boolean).join(' · ');
  return `<article data-area="${esc(p.area)}" style="flex: 1 1 320px; max-width: 380px; background: #FFFFFF; border: 1px solid ${LN}; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column">
${projectCover(p, 190)}
<div style="padding: 22px 24px 24px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<div style="display: flex; gap: 8px; flex-wrap: wrap">${p.area ? `<span style="background: var(--soft); color: var(--p); font-size: 12px; font-weight: 700; padding: 5px 10px; border-radius: 999px">${esc(area(p.area))}</span>` : ''}${p.sdg ? `<span style="background: var(--as); color: var(--ad); font-size: 12px; font-weight: 700; padding: 5px 10px; border-radius: 999px">${esc(sdgText(p, false))}</span>` : ''}</div>
<h3 style="margin: 0; font-size: 20px; font-weight: 700; line-height: 1.25">${esc(loc(p, 'name'))}</h3>
<p style="margin: 0; font-size: 15px; line-height: 1.55; color: ${MU}">${esc(loc(p, 'summary'))}</p>
<div style="margin-top: auto; padding-top: 12px; border-top: 1px solid ${LN}; display: flex; justify-content: space-between; align-items: center; gap: 12px"><strong style="font-size: 15px">${esc(stat)}</strong><a href="${u('project', esc(p.slug))}" style="font-weight: 600; font-size: 15px">${t('view')}<span class="sr"> – ${esc(loc(p, 'name'))}</span></a></div>
</div>
</article>`;
}

function gallery(photos, alt) {
  if (!photos.length) return '';
  return `<div style="display: flex; flex-direction: column; gap: 18px"><h2 style="margin: 0; font-size: 30px; font-weight: 800">${t('photos')}</h2>
<div style="display: flex; flex-wrap: wrap; gap: 16px">${photos.map((id) => `<a href="${media(id)}" style="flex: 1 1 240px; display: block"><img src="${media(id)}" alt="${esc(alt)}" loading="lazy" style="width: 100%; height: 200px; object-fit: cover; border-radius: 16px; display: block"></a>`).join('')}</div></div>`;
}
const sideRow = (label, value) => (value ? `<div style="display: flex; flex-direction: column; gap: 4px"><span style="font-size: 13px; color: ${MU}; font-weight: 600">${label}</span><span style="font-size: 15px; line-height: 1.5">${esc(value)}</span></div>` : '');
const crumb = (items) => `<span style="font-size: 14px; color: ${MU}">${items.map(([t, h]) => (h ? `<a href="${h}" style="color: ${MU}">${esc(t)}</a>` : esc(t))).join(' / ')}</span>`;

function projectDetail(p, events) {
  const actions = String(loc(p, 'actions')).split('\n').map((x) => x.trim()).filter(Boolean);
  const statLabels = (L === 'en' && p.en?.stat_labels) || [];
  const stats = (p.stats || []).map((x, i) => ({ value: x.value, label: statLabels[i] || x.label })).filter((x) => x.value);
  const photos = events.flatMap((e) => e.photos).slice(0, 9);
  const name = loc(p, 'name');
  const PS = `margin: 0; font-size: 17px; line-height: 1.7; color: #2F3F38`;
  const block = (title, html) => (html ? `<div style="display: flex; flex-direction: column; gap: 14px"><h2 style="margin: 0; font-size: 30px; font-weight: 800">${title}</h2>${html}</div>` : '');
  const quote = loc(p, 'quote');
  return `<section style="background: var(--bg)">
<div style="max-width: 1200px; margin: 0 auto; padding: 56px 32px 64px; display: flex; flex-direction: column; gap: 22px">
${crumb([[t('home'), u('home')], [t('projects'), u('projects')], [area(p.area) || name]])}
<div style="display: flex; flex-wrap: wrap; gap: 10px">${p.sdg ? `<span style="background: var(--as); color: var(--ad); font-size: 14px; font-weight: 600; padding: 7px 14px; border-radius: 999px">${esc(sdgText(p, true))}</span>` : ''}${loc(p, 'status_line') ? `<span style="background: var(--soft); color: var(--p); font-size: 14px; font-weight: 600; padding: 7px 14px; border-radius: 999px">${esc(loc(p, 'status_line'))}</span>` : ''}</div>
<h1 style="margin: 0; font-size: 56px; line-height: 1.05; font-weight: 800; letter-spacing: -0.02em">${esc(name)}</h1>
<p style="margin: 0; font-size: 20px; line-height: 1.6; color: ${MU}; max-width: 760px">${esc(loc(p, 'lead') || loc(p, 'summary'))}</p>
</div></section>
<section><div style="max-width: 1200px; margin: 0 auto; padding: 56px 32px; display: flex; flex-wrap: wrap; gap: 48px; align-items: flex-start">
<div style="flex: 999 1 560px; min-width: 0; display: flex; flex-direction: column; gap: 48px">
${safeUrl(p.cover) || p.icon ? projectCover(p, 420, '; border-radius: 24px') : ''}
${block(t('problem'), paragraphs(loc(p, 'problem'), PS))}
${block(t('did'), actions.length ? `<ul style="margin: 0; padding-left: 22px; font-size: 17px; line-height: 1.8; color: #2F3F38">${actions.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '')}
${block(t('results'), stats.length ? `<div style="display: flex; flex-wrap: wrap; gap: 16px">${stats.map((x) => `<div style="flex: 1 1 150px; background: var(--bg); border-radius: 18px; padding: 22px; display: flex; flex-direction: column; gap: 4px"><span style="${H}; font-size: 36px; font-weight: 800; color: var(--p)">${esc(x.value)}</span><span style="font-size: 14px; color: ${MU}">${esc(x.label)}</span></div>`).join('')}</div>` : '')}
${quote ? `<figure style="margin: 0; background: var(--pd); color: #FFFFFF; border-radius: 24px; padding: 36px; display: flex; flex-direction: column; gap: 16px"><blockquote style="margin: 0; ${H}; font-size: 24px; line-height: 1.45; font-weight: 600">“${esc(quote)}”</blockquote>${p.quote_by ? `<figcaption style="font-size: 15px; color: var(--onp)">${esc(p.quote_by)}</figcaption>` : ''}</figure>` : ''}
${events.length ? block(t('projEvents'), `<div style="display: flex; flex-wrap: wrap; gap: 20px">${events.slice(0, 6).map((e) => eventCard(e, [p])).join('')}</div>`) : ''}
${gallery(photos, name)}
${block(t('next'), paragraphs(loc(p, 'goal'), PS))}
</div>
<aside style="flex: 1 1 320px; min-width: 0; display: flex; flex-direction: column; gap: 20px">
<div style="border: 1px solid ${LN}; border-radius: 22px; padding: 26px; display: flex; flex-direction: column; gap: 16px">
<h2 style="margin: 0; font-size: 20px; font-weight: 700">${t('card')}</h2>
${sideRow(t('area'), area(p.area))}${sideRow(t('region'), p.region)}${sideRow(t('runBy'), 'Gönül Elçileri · Anı Elinde Tutanlar')}${sideRow(t('vol'), p.volunteers && p.volunteers + ' ' + t('people'))}${sideRow(t('volHours'), p.hours)}${sideRow(t('backers'), p.supporters)}${sideRow(t('sdg'), sdgText(p, true))}
</div>
<div style="background: var(--as); border-radius: 22px; padding: 26px; display: flex; flex-direction: column; gap: 14px">
<h2 style="margin: 0; font-size: 20px; font-weight: 700">${t('supportThis')}</h2>
<p style="margin: 0; font-size: 15px; line-height: 1.6; color: ${MU}">${esc(loc(p, 'support_text') || t('supportDefault'))}</p>
<a href="${u('corp')}" style="background: var(--a); color: #FFFFFF; text-decoration: none; padding: 14px 20px; border-radius: 999px; font-weight: 600; text-align: center">${t('corpSupport')}</a>
<a href="${u('vol')}" style="background: #FFFFFF; color: var(--ad); text-decoration: none; padding: 14px 20px; border-radius: 999px; font-weight: 600; text-align: center">${t('joinVol')}</a>
</div>
</aside></div></section>`;
}

function eventDetail(e, project) {
  const title = etitle(e);
  const meta = [trDate(e.date), project ? loc(project, 'name') : '', e.place].filter(Boolean).map(esc).join(' · ');
  const stats = [[e.volunteers, t('volunteers')], [e.beneficiaries, loc(e, 'beneficiary_label') || t('people')], [e.hours, t('hours')]].filter(([v]) => v);
  const PS = `margin: 0; font-size: 18px; line-height: 1.75; color: #2F3F38`;
  return `<section style="background: var(--bg)">
<div style="max-width: 900px; margin: 0 auto; padding: 56px 32px 48px; display: flex; flex-direction: column; gap: 18px">
${crumb([[t('home'), u('home')], [t('events'), u('events')], [title]])}
<span style="font-size: 15px; color: ${MU}; font-weight: 600">${meta}</span>
<h1 style="margin: 0; font-size: 48px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em">${esc(title)}</h1>
${stats.length ? `<div style="display: flex; flex-wrap: wrap; gap: 12px">${stats.map(([v, l]) => `<span style="background: #FFFFFF; border: 1px solid ${LN}; border-radius: 999px; padding: 8px 16px; font-size: 15px"><strong style="${H}">${fmt(v)}</strong> ${esc(l)}</span>`).join('')}</div>` : ''}
</div></section>
<section><div style="max-width: 900px; margin: 0 auto; padding: 48px 32px 80px; display: flex; flex-direction: column; gap: 32px">
${e.photos[0] ? `<img src="${media(e.photos[0])}" alt="${esc(title)}" style="width: 100%; max-height: 560px; object-fit: cover; border-radius: 24px; display: block">` : ''}
${loc(e, 'summary') ? `<p style="margin: 0; font-size: 21px; line-height: 1.6; color: #13221C; font-weight: 500">${esc(loc(e, 'summary'))}</p>` : ''}
${paragraphs(loc(e, 'body'), PS)}
${gallery(e.photos.slice(1), title)}
<div style="display: flex; flex-wrap: wrap; gap: 14px; padding-top: 12px">
${project ? `<a href="${u('project', esc(project.slug))}" style="background: var(--p); color: #FFFFFF; text-decoration: none; padding: 14px 22px; border-radius: 999px; font-weight: 600">${esc(t('projectLink')(loc(project, 'name')))}</a>` : ''}
<a href="${u('vol')}" style="background: #FFFFFF; color: var(--p); text-decoration: none; padding: 12px 22px; border-radius: 999px; font-weight: 600; border: 2px solid var(--p)">${t('volunteerToo')}</a>
</div></div></section>`;
}

function notFound() {
  return `<section style="background: var(--bg)"><div style="max-width: 900px; margin: 0 auto; padding: 96px 32px; display: flex; flex-direction: column; gap: 18px; align-items: flex-start">
<h1 style="margin: 0; font-size: 48px; font-weight: 800">${t('nf')}</h1><p style="margin: 0; font-size: 18px; color: ${MU}">${t('nfSub')}</p>
<a href="${u('home')}" style="background: var(--p); color: #FFFFFF; text-decoration: none; padding: 14px 22px; border-radius: 999px; font-weight: 600">${t('backHome')}</a></div></section>`;
}

// ---------- destek ol (ürünler) ----------
const shopTxt = (shop, k) => (L === 'en' && shop.en?.[k] ? shop.en[k] : shop[k]) || '';
const prod = (p, k) => (L === 'en' && p[k + '_en'] ? p[k + '_en'] : p[k]) || '';
const STATUS_STYLE = { fikir: 'background: #EEF1EF; color: #4B5B54', yakinda: 'background: var(--as); color: var(--ad)', satista: 'background: var(--p); color: #FFFFFF', tukendi: 'background: #E5E7E6; color: #6B7570' };
const FIELD = 'border: 1px solid #C9D6CF; border-radius: 12px; padding: 12px 14px; font-size: 15px';
const LBL = 'font-size: 14px; font-weight: 600';
function productCard(p) {
  const name = prod(p, 'name');
  const img = safeUrl(p.image);
  const icon = SHOP_ICONS[p.icon] || SHOP_ICONS.gift;
  const visual = img
    ? `<img src="${esc(img)}" alt="${esc(name)}" loading="lazy" style="width: 100%; height: 220px; object-fit: cover; display: block">`
    : `<div style="height: 220px; background: var(--soft); display: flex; align-items: center; justify-content: center"><svg aria-hidden="true" width="84" height="84" viewBox="0 0 24 24" fill="none" stroke="var(--p)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></div>`;
  const st = SHOP_STATUS[p.status] ? p.status : 'fikir';
  const cat = prod(p, 'category');
  const price = p.price ? `<strong style="${H}; font-size: 20px">${esc(p.price)}</strong>` : `<span style="font-size: 14px; color: ${MU}; font-weight: 600">${t('priceSoon')}</span>`;
  const req = st === 'tukendi' ? '' : `<a href="#talep" data-urun="${esc(p.name)}" style="font-weight: 600; font-size: 15px">${t('request')}<span class="sr"> – ${esc(name)}</span></a>`;
  return `<article style="background: #FFFFFF; border: 1px solid ${LN}; border-radius: 22px; overflow: hidden; display: flex; flex-direction: column">
${visual}<div style="padding: 22px 24px 24px; display: flex; flex-direction: column; gap: 10px; flex-grow: 1">
<div style="display: flex; gap: 8px; flex-wrap: wrap">${cat ? `<span style="background: var(--soft); color: var(--p); font-size: 12px; font-weight: 700; padding: 5px 10px; border-radius: 999px">${esc(cat)}</span>` : ''}<span style="${STATUS_STYLE[st]}; font-size: 12px; font-weight: 700; padding: 5px 10px; border-radius: 999px">${SHOP_STATUS[st][L]}</span></div>
<h3 style="margin: 0; font-size: 20px; font-weight: 700; line-height: 1.25">${esc(name)}</h3>
${prod(p, 'description') ? `<p style="margin: 0; font-size: 15px; line-height: 1.55; color: ${MU}">${esc(prod(p, 'description'))}</p>` : ''}
<div style="margin-top: auto; padding-top: 12px; border-top: 1px solid ${LN}; display: flex; justify-content: space-between; align-items: center; gap: 12px">${price}${req}</div>
</div></article>`;
}
function shopForm(products) {
  const open = products.filter((p) => p.status !== 'tukendi');
  return `<form method="post" action="/api/form/urun" data-form="urun" style="display: flex; flex-wrap: wrap; gap: 18px" aria-label="${t('formTitle')}">
<div style="flex: 1 1 260px; display: flex; flex-direction: column; gap: 6px"><label for="u-ad" style="${LBL}">${t('fName')}</label><input id="u-ad" name="ad" type="text" autocomplete="name" style="${FIELD}"></div>
<div style="flex: 1 1 260px; display: flex; flex-direction: column; gap: 6px"><label for="u-eposta" style="${LBL}">${t('fEmail')}</label><input id="u-eposta" name="eposta" type="email" autocomplete="email" style="${FIELD}"></div>
<div style="flex: 3 1 300px; display: flex; flex-direction: column; gap: 6px"><label for="u-urun" style="${LBL}">${t('fProduct')}</label><select id="u-urun" name="urun" style="${FIELD}; background: #FFFFFF"><option value="${esc(T.tr.fAny)}">${t('fAny')}</option>${open.map((p) => `<option value="${esc(p.name)}">${esc(prod(p, 'name'))}</option>`).join('')}</select></div>
<div style="flex: 1 1 120px; display: flex; flex-direction: column; gap: 6px"><label for="u-adet" style="${LBL}">${t('fQty')}</label><input id="u-adet" name="adet" type="number" min="1" max="99" value="1" inputmode="numeric" style="${FIELD}"></div>
<div style="flex: 1 1 100%"><label for="u-kvkk" style="display: flex; gap: 10px; align-items: flex-start; font-size: 14px; color: ${MU}; line-height: 1.5"><input id="u-kvkk" name="kvkk" type="checkbox" style="width: 18px; height: 18px; margin-top: 2px; accent-color: var(--p)"><span>${t('fKvkk')[0]}<a href="${u('kvkk')}" target="_blank" rel="noopener" style="color: var(--p); font-weight: 600">${t('fKvkk')[1]}</a>${t('fKvkk')[2]}</span></label></div>
<div style="flex: 1 1 100%"><button type="submit" style="background: var(--a); color: #FFFFFF; border: none; padding: 16px 26px; border-radius: 999px; font-size: 16px; font-weight: 600; cursor: pointer">${t('fSend')}</button></div>
<input type="hidden" name="lang" value="${L}"><div aria-hidden="true" style="position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden"><label>${t('fHoney')}<input name="website" tabindex="-1" autocomplete="off"></label></div></form>`;
}
function shopPage(shop, products, preview) {
  const banner = preview ? `<div role="note" style="background: #FFF4D6; border-bottom: 1px solid #F1D48A; color: #6B4E00"><div style="max-width: 1200px; margin: 0 auto; padding: 14px 32px; font-size: 15px; font-weight: 600; line-height: 1.5">${t('preview')}</div></div>` : '';
  const steps = t('shopSteps').map(([h, p], i) => `<div style="flex: 1 1 260px; background: #FFFFFF; border: 1px solid ${LN}; border-radius: 22px; padding: 26px; display: flex; flex-direction: column; gap: 10px">
<span style="width: 40px; height: 40px; border-radius: 50%; background: var(--p); color: #FFFFFF; display: flex; align-items: center; justify-content: center; ${H}; font-weight: 800; font-size: 18px">${i + 1}</span>
<h3 style="margin: 0; font-size: 19px; font-weight: 700">${h}</h3><p style="margin: 0; font-size: 15px; line-height: 1.55; color: ${MU}">${p}</p></div>`).join('');
  const note = shopTxt(shop, 'note');
  return `${banner}<section style="background: var(--bg)">
<div style="max-width: 1200px; margin: 0 auto; padding: 72px 32px; display: flex; flex-direction: column; gap: 18px">
<span style="color: var(--a); font-weight: 600; font-size: 15px; letter-spacing: 0.04em">${t('shopEyebrow')}</span>
<h1 style="margin: 0; font-size: 56px; line-height: 1.05; font-weight: 800; letter-spacing: -0.02em; max-width: 820px">${esc(shopTxt(shop, 'title'))}</h1>
${shopTxt(shop, 'intro') ? `<p style="margin: 0; font-size: 20px; line-height: 1.6; color: ${MU}; max-width: 760px">${esc(shopTxt(shop, 'intro'))}</p>` : ''}
<div style="display: flex; flex-wrap: wrap; gap: 14px; padding-top: 8px"><a href="#urunler" style="background: var(--p); color: #FFFFFF; text-decoration: none; padding: 14px 22px; border-radius: 999px; font-weight: 600">${t('shopProducts')}</a><a href="#talep" style="background: #FFFFFF; color: var(--p); text-decoration: none; padding: 12px 22px; border-radius: 999px; font-weight: 600; border: 2px solid var(--p)">${t('request')}</a></div>
</div></section>
<section><div style="max-width: 1200px; margin: 0 auto; padding: 64px 32px 24px; display: flex; flex-direction: column; gap: 24px">
<h2 style="margin: 0; font-size: 34px; font-weight: 800">${t('shopHow')}</h2><div style="display: flex; flex-wrap: wrap; gap: 20px">${steps}</div></div></section>
<section id="urunler"><div style="max-width: 1200px; margin: 0 auto; padding: 56px 32px 72px; display: flex; flex-direction: column; gap: 24px">
<div style="display: flex; flex-direction: column; gap: 10px"><h2 style="margin: 0; font-size: 42px; line-height: 1.15; font-weight: 800">${t('shopProducts')}</h2><p style="margin: 0; font-size: 17px; line-height: 1.6; color: ${MU}">${t('shopProductsSub')}</p></div>
<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 24px">${products.map(productCard).join('')}</div>
${note ? `<p style="margin: 0; background: var(--as); color: var(--ad); border-radius: 16px; padding: 18px 22px; font-size: 15px; line-height: 1.6; font-weight: 500">${esc(note)}</p>` : ''}
</div></section>
<section id="talep" style="background: var(--bg)"><div style="max-width: 1200px; margin: 0 auto; padding: 72px 32px; display: flex; flex-wrap: wrap; gap: 40px; align-items: flex-start">
<div style="flex: 1 1 300px; display: flex; flex-direction: column; gap: 12px"><h2 style="margin: 0; font-size: 38px; line-height: 1.15; font-weight: 800">${t('formTitle')}</h2><p style="margin: 0; font-size: 17px; line-height: 1.6; color: ${MU}">${t('formSub')}</p></div>
<div style="flex: 999 1 560px; min-width: 0; background: #FFFFFF; border-radius: 28px; padding: 36px">${shopForm(products)}</div>
</div></section>`;
}

// ---------- rotalar ----------
const ROUTES = {
  tr: { '/': 'index', '/projeler': 'projeler', '/etkinlikler': 'etkinlikler', '/kurumlar': 'kurumlar', '/hakkimizda': 'hakkimizda', '/gonullu-ol': 'gonullu-ol' },
  en: { '/en': 'index', '/en/projects': 'projeler', '/en/events': 'etkinlikler', '/en/corporate': 'kurumlar', '/en/about': 'hakkimizda', '/en/volunteer': 'gonullu-ol' },
};
const TITLES = {
  tr: { index: 'Gönül Elçileri – Gençlerin gönlünden, toplumun her köşesine', projeler: 'Projeler – Gönül Elçileri', etkinlikler: 'Etkinlikler – Gönül Elçileri', kurumlar: 'Kurumlar İçin – Gönül Elçileri', hakkimizda: 'Hakkımızda – Gönül Elçileri', 'gonullu-ol': 'Gönüllü Ol – Gönül Elçileri' },
  en: { index: 'Gönül Elçileri – From young hearts to every corner of society', projeler: 'Projects – Gönül Elçileri', etkinlikler: 'Events – Gönül Elçileri', kurumlar: 'For companies – Gönül Elçileri', hakkimizda: 'About us – Gönül Elçileri', 'gonullu-ol': 'Volunteer – Gönül Elçileri' },
};

export async function renderPage(req, env, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  // Aynı anda gelen istekler L'yi değiştirebilir: her await sonrası yeniden sabitlenir
  const lang = path === '/en' || path.startsWith('/en/') ? 'en' : 'tr';
  L = lang;
  const [theme, shopRaw, contactRaw] = await Promise.all([getSetting(env, 'theme', DEFAULT_THEME), getSetting(env, 'shop', DEFAULT_SHOP), getSetting(env, 'contact', DEFAULT_CONTACT)]);
  const shop = { ...DEFAULT_SHOP, ...shopRaw };
  const contact = normalizeContact(contactRaw);
  L = lang;
  const name = ROUTES[L][path];

  if (name) {
    const slots = {};
    const html = await template(env, req, name);
    L = lang;
    if (name === 'index') {
      const [numbers, partners, events, projects] = await Promise.all([
        getSetting(env, 'numbers', DEFAULT_NUMBERS),
        env.DB.prepare(`SELECT * FROM partners ORDER BY sort, id`).all().then((r) => r.results),
        publishedEvents(env, 3),
        listProjects(env, true),
      ]);
      L = lang;
      slots.numbers = numbersHtml(numbers);
      slots.partners = partnersSection(partners);
      slots.latest = latestSection(events, projects);
    }
    if (name === 'projeler') {
      const projects = await listProjects(env, true);
      L = lang;
      slots.projects = projects.map(projectCard).join('');
    }
    if (name === 'etkinlikler') {
      const [events, projects] = await Promise.all([publishedEvents(env), listProjects(env, true)]);
      L = lang;
      if (events.length) {
        slots.featured = featuredEvent(events[0], projects);
        const used = [...new Set(events.map((e) => e.project).filter(Boolean))];
        slots.filter = `<select id="proje-filtre" data-filter="project" style="border: 1px solid #C9D6CF; border-radius: 12px; padding: 10px 14px; font-size: 15px; background: #FFFFFF"><option value="">${t('allProjects')}</option>${used.map((x) => `<option value="${esc(x)}">${esc(projectName(projects, x) || x)}</option>`).join('')}</select>`;
        slots.events = events.length > 1 ? events.slice(1).map((e) => eventCard(e, projects)).join('') : `<p style="margin: 0; color: ${MU}">${t('moreSoon')}</p>`;
      }
    }
    return page(fill(html, { shop, contact, title: TITLES[L][name], theme, slots, path }));
  }

  let m = path.match(L === 'en' ? /^\/en\/project\/([a-z0-9-]+)$/ : /^\/proje\/([a-z0-9-]+)$/);
  if (m) {
    const r = await env.DB.prepare(`SELECT * FROM projects WHERE slug=? AND visible=1`).bind(m[1]).first();
    L = lang;
    const html = await template(env, req, 'sayfa');
    L = lang;
    if (!r) return page(fill(html, { shop, contact, title: t('nfTitle'), theme, slots: { main: notFound() }, path }), 404);
    const p = rowToProject(r);
    const events = await publishedEvents(env, 30, p.slug);
    L = lang;
    return page(fill(html, { shop, contact, title: `${loc(p, 'name')} – Gönül Elçileri`, theme, slots: { main: projectDetail(p, events) }, path }));
  }
  m = path.match(L === 'en' ? /^\/en\/event\/(\d+)$/ : /^\/etkinlik\/(\d+)$/);
  if (m) {
    const r = await env.DB.prepare(`SELECT * FROM events WHERE id=? AND status='published'`).bind(+m[1]).first();
    L = lang;
    const html = await template(env, req, 'sayfa');
    L = lang;
    if (!r) return page(fill(html, { shop, contact, title: t('nfTitle'), theme, slots: { main: notFound() }, path }), 404);
    const e = rowToEvent(r);
    const pr = e.project ? await env.DB.prepare(`SELECT * FROM projects WHERE slug=?`).bind(e.project).first() : null;
    L = lang;
    return page(fill(html, { shop, contact, title: `${etitle(e)} – Gönül Elçileri`, theme, slots: { main: eventDetail(e, pr ? rowToProject(pr) : null) }, path }));
  }
  if (path === u('kvkk')) {
    const k = await getSetting(env, 'kvkk', DEFAULT_KVKK);
    L = lang;
    const html = await template(env, req, 'sayfa');
    L = lang;
    let body = (k && k[L]) || DEFAULT_KVKK[L];
    if (contact.email) body = body.replaceAll('[e-posta adresi]', contact.email).replaceAll('[email address]', contact.email);
    const main = `<section><div style="max-width: 820px; margin: 0 auto; padding: 64px 32px 80px; display: flex; flex-direction: column; gap: 14px">${kvkkHtml(body, MU)}${k?.updated ? `<p style="margin: 24px 0 0; font-size: 14px; color: ${MU}">${L === 'en' ? 'Last updated' : 'Son güncelleme'}: ${esc(k.updated.at.slice(0, 10))}</p>` : ''}</div></section>`;
    return page(fill(html, { shop, contact, title: t('kvkkTitle'), theme, slots: { main }, path }));
  }
  if (path === u('shop')) {
    // Gizliyken yalnızca panele giriş yapmış kişiler önizleyebilir
    const user = shop.published ? null : await currentUser(req, env);
    L = lang;
    const html = await template(env, req, 'sayfa');
    L = lang;
    if (!shop.published && !user) return page(fill(html, { shop, contact, title: t('nfTitle'), theme, slots: { main: notFound() }, path }), 404);
    const { results } = await env.DB.prepare(`SELECT * FROM products WHERE visible=1 ORDER BY sort, id`).all();
    L = lang;
    const res = page(fill(html, { shop, contact, title: t('shopTitle'), theme, slots: { main: shopPage(shop, results, !shop.published) }, path, noindex: !shop.published }));
    if (!shop.published) res.headers.set('cache-control', 'private, no-store');
    return res;
  }
  return null;
}

export async function notFoundPage(req, env) {
  const path = new URL(req.url).pathname;
  const lang = path === '/en' || path.startsWith('/en/') ? 'en' : 'tr';
  L = lang;
  const [theme, shopRaw, contactRaw] = await Promise.all([getSetting(env, 'theme', DEFAULT_THEME), getSetting(env, 'shop', DEFAULT_SHOP), getSetting(env, 'contact', DEFAULT_CONTACT)]);
  const shop = { ...DEFAULT_SHOP, ...shopRaw };
  const contact = normalizeContact(contactRaw);
  L = lang;
  const html = await template(env, req, 'sayfa');
  L = lang;
  return page(fill(html, { shop, contact, title: t('nfTitle'), theme, slots: { main: notFound() }, path: L === 'en' ? '/en' : '/' }), 404);
}

export async function serveMedia(env, id) {
  const r = await env.DB.prepare(`SELECT mime, data FROM media WHERE id=?`).bind(id).first();
  if (!r) return new Response('Bulunamadı', { status: 404 });
  const bytes = r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : Uint8Array.from(r.data);
  return new Response(bytes, { headers: { 'content-type': r.mime, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
}
