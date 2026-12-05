{
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const S = { user: null, perms: {}, roles: {}, projects: null, counts: {} };

// ---------- yardımcılar ----------
async function api(path, { method = 'GET', body, raw, type } = {}) {
  const headers = { 'x-panel': '1' };
  if (body !== undefined && !raw) headers['content-type'] = 'application/json';
  if (raw) headers['content-type'] = type;
  const r = await fetch('/api' + path, { method, headers, body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { S.user = null; boot(); throw new Error(d.error || 'Oturum kapandı.'); }
  if (r.status === 403 && /açık rıza/.test(d.error || '') && S.user) { S.user.consent = { needed: true }; boot(); }
  if (!r.ok) throw new Error(d.error || 'Bir sorun oluştu.');
  return d;
}
let toastT;
function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), 3200);
}
const can = (p) => S.user && S.user.perms.includes(p);
const SITE_PERMS = ['content', 'photos', 'projects', 'numbers', 'forms', 'appearance', 'users', 'sunum'];
const isStaff = () => SITE_PERMS.some(can);
const TR_M = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
function d8(iso) { if (!iso) return '–'; const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso); return `${d.getDate()} ${TR_M[d.getMonth()]} ${d.getFullYear()}`; }
function ago(iso) {
  if (!iso) return 'hiç';
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 2) return 'şimdi'; if (m < 60) return m + ' dk önce';
  const h = Math.round(m / 60); if (h < 24) return h + ' saat önce';
  const d = Math.round(h / 24); if (d < 30) return d + ' gün önce';
  return d8(iso);
}
function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else o[el.name] = el.value;
  }
  return o;
}
async function busy(btn, fn) {
  const b = btn instanceof HTMLElement ? btn : null;
  if (b) b.disabled = true;
  try { return await fn(); } catch (e) { toast(e.message, true); } finally { if (b) b.disabled = false; }
}
const STATUS = { published: ['Yayında', 'b-pub'], pending: ['Onay bekliyor', 'b-pend'], draft: ['Taslak', 'b-draft'] };
const badge = (s) => `<span class="badge ${STATUS[s]?.[1] || 'b-draft'}">${STATUS[s]?.[0] || esc(s)}</span>`;
const ROLE_NAME = (r) => S.roles[r]?.name || r;

// küçük stroke ikonlar
const I = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
  hash: '<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11Z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20 2 2 0 0 0 2-2v-1a2 2 0 0 1 2-2h2a4 4 0 0 0 4-4c0-6-4.5-11-10-11Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  bag: '<path d="M5 8h14l-1 13H6Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-7 8-7s8 3 8 7"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/>',
  check: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v7h-7M17 21v-3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
  at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  present: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4M7 12l3-3 3 2 4-4"/>',
  img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
};
const ic = (k, size = 20, color = 'currentColor') => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[k]}</svg>`;

// İngilizce alanlar için açılır bölüm
const enBox = (inner, open) => `<details class="card en" ${open ? 'open' : ''}><summary><b>İngilizce</b> <span class="hint">(isteğe bağlı · boş bırakılan alanda Türkçesi görünür)</span></summary><div class="enin">${inner}</div></details>`;
function pickEn(d, keys) { const o = {}; for (const k of keys) o[k] = d['en_' + k] || ''; return o; }

// ---------- fotoğraf hazırlama ----------
async function shrink(file, { max = 1600, type = 'image/jpeg', q = 0.82 } = {}) {
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic)$/i.test(file.name)) throw new Error(`${file.name}: fotoğraf dosyası değil.`);
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error(`${file.name}: bu fotoğraf açılamadı. JPG veya PNG olarak deneyin.`); }
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  const x = c.getContext('2d');
  if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); }
  x.drawImage(bmp, 0, 0, c.width, c.height);
  let blob = await new Promise((r) => c.toBlob(r, type, q));
  if (blob.size > 1_700_000 && type === 'image/jpeg') blob = await new Promise((r) => c.toBlob(r, type, 0.65));
  return blob;
}
async function upload(file, opts) {
  const blob = await shrink(file, opts);
  return api('/media', { method: 'POST', raw: true, type: blob.type, body: blob });
}
function dropzone(el, input, onFiles) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('over'); onFiles([...e.dataTransfer.files]); });
  input.addEventListener('change', () => { onFiles([...input.files]); input.value = ''; });
}

// ---------- açılış ----------
async function boot() {
  if (/^#davet\/[a-f0-9]{48}$/.test(location.hash) && window.GE_DAVET) return window.GE_DAVET(location.hash.slice(7));
  try {
    const me = await api('/me');
    if (me.user) {
      S.user = me.user; S.perms = me.perms; S.roles = me.roles;
      if (S.user.must_change) return viewForcePassword();
      if (S.user.consent?.needed) return viewConsent();
      window.onhashchange = route;
      return route();
    }
    const st = await api('/setup');
    if (st.needed) return viewSetup();
    viewLogin();
  } catch (e) {
    app.innerHTML = `<p class="boot">Bağlantı kurulamadı. Sayfayı yenileyin.<br><small>${esc(e.message)}</small></p>`;
  }
}

function authShell(title, sub, inner) {
  app.innerHTML = `<div class="auth"><div class="art"><p>Gençlerin gönlünden, toplumun her köşesine.</p></div>
  <div class="box"><form novalidate>
  <a class="brand" href="/" style="padding:0"><span class="dot" style="background:var(--p)">${ic('heart', 22, '#fff')}</span><span><b style="color:var(--ink)">Gönül Elçileri</b><small style="color:var(--mu)">Yönetim paneli</small></span></a>
  <div><h1>${title}</h1><p style="margin:6px 0 0;color:var(--mu)">${sub}</p></div>
  <div class="msg"></div>${inner}</form></div></div>`;
  return $('.auth form');
}
const showErr = (form, msg) => { $('.msg', form).innerHTML = msg ? `<div class="err" role="alert">${esc(msg)}</div>` : ''; };

function viewLogin() {
  const f = authShell('Giriş yap', 'Hesabınızı yöneticiniz açar.', `
    <label class="field"><span>E-posta veya kullanıcı adı</span><input type="text" name="login" autocomplete="username" required></label>
    <label class="field"><span>Şifre</span><input type="password" name="password" autocomplete="current-password" required></label>
    <button class="btn" type="submit">Giriş yap</button>
    <p class="hint">Şifrenizi unuttuysanız yöneticinizden sıfırlamasını isteyin.</p>`);
  $('input', f).focus();
  f.onsubmit = (e) => { e.preventDefault(); busy($('button', f), async () => {
    try { await api('/login', { method: 'POST', body: formData(f) }); if (!/^#(yoklama|sertifika)\//.test(location.hash)) location.hash = ''; boot(); }
    catch (err) { showErr(f, err.message); }
  }); };
}

function viewSetup() {
  const f = authShell('İlk kurulum', 'Panelin ilk yönetici hesabını oluşturun. Bu ekran yalnızca bir kez görünür.', `
    <label class="field"><span>Kurulum kodu</span><input type="text" name="code" autocomplete="off" required><small>Size ayrıca iletilen kod.</small></label>
    <label class="field"><span>Ad soyad</span><input type="text" name="name" autocomplete="name" required></label>
    <label class="field"><span>E-posta (giriş adınız olur)</span><input type="email" name="login" autocomplete="username" required></label>
    <label class="field"><span>Şifre</span><input type="password" name="password" autocomplete="new-password" minlength="8" required><small>En az 8 karakter.</small></label>
    <label class="field"><span>Şifre (tekrar)</span><input type="password" name="password2" autocomplete="new-password" required></label>
    <button class="btn" type="submit">Yönetici hesabını oluştur</button>`);
  f.onsubmit = (e) => { e.preventDefault(); const d = formData(f);
    if (d.password !== d.password2) return showErr(f, 'Şifreler aynı değil.');
    busy($('button', f), async () => {
      try { await api('/setup', { method: 'POST', body: d }); toast('Hoş geldiniz! Hesabınız hazır.'); boot(); }
      catch (err) { showErr(f, err.message); }
    });
  };
}

function viewForcePassword() {
  const f = authShell('Yeni şifrenizi belirleyin', 'Hesabınız geçici bir şifreyle açıldı. Devam etmek için kendi şifrenizi belirleyin.', passwordFields() + `<button class="btn" type="submit">Şifremi kaydet</button>
    <button class="btn ghost" type="button" id="lo">Çıkış yap</button>`);
  $('#lo', f).onclick = logout;
  f.onsubmit = (e) => { e.preventDefault(); savePassword(f, () => { S.user.must_change = false; location.hash = ''; boot(); }); };
}
const passwordFields = () => `
  <label class="field"><span>Mevcut şifre</span><input type="password" name="current" autocomplete="current-password" required></label>
  <label class="field"><span>Yeni şifre</span><input type="password" name="password" autocomplete="new-password" minlength="8" required><small>En az 8 karakter.</small></label>
  <label class="field"><span>Yeni şifre (tekrar)</span><input type="password" name="password2" autocomplete="new-password" required></label>`;
function savePassword(f, done) {
  const d = formData(f);
  if (d.password !== d.password2) return showErr(f, 'Yeni şifreler aynı değil.');
  busy($('button[type=submit]', f), async () => {
    try { await api('/password', { method: 'POST', body: d }); toast('Şifreniz değişti.'); done(); }
    catch (err) { showErr(f, err.message); }
  });
}
async function logout() {
  try { await api('/logout', { method: 'POST', body: {} }); } catch {}
  S.user = null; location.hash = ''; boot();
}

// ---------- kabuk ----------
const MENU = [
  ['#', 'Benim'],
  ['profil', 'Profilim ve karnem', 'user', null],
  ['faaliyetlerim', 'Faaliyetler', 'check', null],
  ['sertifikalarim', 'Sertifikalarım', 'award', null],
  ['tesekkur', 'Teşekkür et', 'heart', null],
  ['#', 'Gönüllü yönetimi'],
  ['uyeler', 'Üyeler', 'users', 'uyeler'],
  ['faaliyetler', 'Faaliyet ve yoklama', 'qr', 'faaliyet'],
  ['sertifikalar', 'Sertifikalar', 'award', 'takdir'],
  ['takdir', 'Puan ve takdir', 'star', 'takdir'],
  ['raporlar', 'Raporlar', 'chart', ['uyeler', 'faaliyet']],
  ['#', 'Site yönetimi'],
  ['', 'Ana panel', 'home', 'admin'],
  ['etkinlikler', 'Etkinlikler', 'cal', 'content'],
  ['projeler', 'Projeler', 'folder', 'projects'],
  ['ortaklar', 'Sponsor ve ortaklar', 'star', 'projects'],
  ['destek', 'Destek Ol (ürünler)', 'bag', 'projects'],
  ['rakamlar', 'Rakamlar', 'hash', 'numbers'],
  ['formlar', 'Gelen formlar', 'inbox', 'forms'],
  ['sunumlar', 'Sponsor sunumları', 'present', 'sunum'],
  ['kullanicilar', 'Kullanıcılar', 'users', 'users'],
  ['riza', 'Üye açık rızası', 'shield', 'users'],
  ['eposta', 'E-posta', 'mail', 'users'],
  ['yedek', 'Yedek', 'download', 'users'],
  ['gorunum', 'Görünüm', 'palette', 'appearance'],
  ['iletisim', 'İletişim ve alt bilgi', 'at', 'appearance'],
  ['kvkk', 'KVKK metni', 'shield', 'appearance'],
];
function shell(active, title, sub, content, extra = '') {
  const visible = (p) => !p || (p === 'admin' ? isStaff() : Array.isArray(p) ? p.some(can) : can(p));
  const rows = MENU.filter(([h, , , p]) => h === '#' || visible(p));
  const items = rows.filter((r, i) => r[0] !== '#' || (rows[i + 1] && rows[i + 1][0] !== '#')).map(([h, t, k]) => {
    if (h === '#') return `<span class="navh">${t}</span>`;
    const count = h === 'formlar' && S.counts.newForms ? `<span class="count">${S.counts.newForms}</span>` : h === 'etkinlikler' && S.counts.pending && can('publish') ? `<span class="count">${S.counts.pending}</span>` : '';
    return `<a href="#${h}" ${active === h ? 'aria-current="page"' : ''}>${ic(k, 20, active === h ? '#fff' : '#A9C2B6')}${t}${count}</a>`;
  }).join('');
  document.title = 'Yönetim paneli – Gönül Elçileri';
  app.innerHTML = `<div class="topbar"><b>Gönül Elçileri</b><button type="button" id="mopen" aria-expanded="false" aria-controls="side">Menü</button></div>
  <div class="shell"><aside class="side" id="side">
    <a class="brand" href="#"><span class="dot">${ic('heart', 22, 'var(--pd)')}</span><span><b>Gönül Elçileri</b><small>Yönetim paneli</small></span></a>
    <nav class="nav" aria-label="Panel menüsü">${items}</nav>
    <div class="me"><div><b>${esc(S.user.name)}</b><br>${esc(ROLE_NAME(S.user.role))}</div>
    <div class="row"><a href="/" target="_blank" rel="noopener">Siteyi aç</a><a href="#hesabim">Hesabım</a><button type="button" id="logout">Çıkış yap</button></div></div>
  </aside>
  <main class="main" id="main"><div class="head"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="actions">${extra}</div></div>${content}</main></div>`;
  $('#logout').onclick = logout;
  const side = $('#side'), mo = $('#mopen');
  mo.onclick = () => { const o = side.classList.toggle('open'); mo.setAttribute('aria-expanded', String(o)); };
  $$('.nav a', side).forEach((a) => a.addEventListener('click', () => side.classList.remove('open')));
  window.scrollTo(0, 0);
  return $('#main');
}

async function route() {
  if (S.leave) { S.leave(); S.leave = null; }
  window.onbeforeunload = null;
  const h = decodeURIComponent(location.hash.slice(1));
  const [a, b, c] = h.split('/');
  try {
    if (a === '') return isStaff() ? await viewDashboard() : await window.GE_ROUTE('profil');
    if (a === 'etkinlikler' && can('content')) return await viewEvents();
    if (a === 'etkinlik' && can('content')) return await viewEventEdit(b);
    if (a === 'projeler' && can('projects')) return await viewProjects();
    if (a === 'proje' && can('projects')) return await viewProjectEdit(b);
    if (a === 'ortaklar' && can('projects')) return await viewPartners();
    if (a === 'destek' && can('projects')) return await viewShop(b);
    if (a === 'rakamlar' && can('numbers')) return await viewNumbers();
    if (a === 'formlar' && can('forms')) return await viewForms(b);
    if (a === 'kullanicilar' && can('users')) return await viewUsers(b);
    if (a === 'riza' && can('users')) return await viewRiza();
    if (a === 'yedek' && can('users')) return await viewYedek();
    if (a === 'sunumlar' && can('sunum')) return await viewSunumlar();
    if (a === 'sunum' && can('sunum') && b) return c === 'pdf' ? await viewSunumPdf(b) : await viewSunumEdit(b);
    if (a === 'gorunum' && can('appearance')) return await viewTheme();
    if (a === 'iletisim' && can('appearance')) return await viewContact();
    if (a === 'kvkk' && can('appearance')) return await viewKvkk();
    if (a === 'hesabim') return viewAccount();
    if (window.GE_ROUTE && (await window.GE_ROUTE(a, b, c)) !== false) return;
    shell('', 'Bu sayfaya erişiminiz yok', '', `<div class="card"><p style="margin:0">Bu bölüm için yetkiniz bulunmuyor. Gerekirse yöneticinizden yetki isteyin.</p><a class="btn" href="#" style="align-self:flex-start">Ana panele dön</a></div>`);
  } catch (e) { toast(e.message, true); }
}
async function projects() { if (!S.projects) S.projects = (await api('/projects')).projects; return S.projects; }

// ---------- ana panel ----------
async function viewDashboard() {
  const d = await api('/dashboard');
  S.counts = { newForms: d.newForms, pending: d.pending };
  const T = (href, k, title, sub) => `<a class="tile" href="#${href}"><span class="ic">${ic(k, 22, 'var(--p)')}</span><b>${title}</b><span>${sub}</span></a>`;
  const tiles = [
    can('content') && T('etkinlik/yeni', 'plus', 'Yeni etkinlik ekle', 'Fotoğraf, metin ve rakamlarla'),
    can('content') && T('etkinlikler', 'cal', 'Etkinliklerim', d.mine ? `${d.mine} taslak / onay bekleyen` : `${d.published} yayında etkinlik`),
    can('projects') && T('projeler', 'folder', 'Proje düzenle', 'Proje sayfalarını güncelle'),
    can('numbers') && T('rakamlar', 'hash', 'Rakamları güncelle', 'Ana sayfadaki sayaçlar'),
    can('projects') && T('ortaklar', 'star', 'Sponsor / ortak logosu', 'Ana sayfadaki logolar'),
    can('forms') && T('formlar', 'inbox', 'Gelen formlar', d.newForms ? `${d.newForms} yeni başvuru` : 'Yeni başvuru yok'),
    can('appearance') && T('gorunum', 'palette', 'Görünüm', 'Renkler ve tema'),
    can('users') && T('kullanicilar', 'users', 'Kullanıcılar', `${d.users} aktif hesap`),
  ].filter(Boolean).join('');
  const pend = can('publish') ? `<div class="card"><div class="head"><h2>Onay bekleyenler</h2><span class="badge b-pend">${d.pending}</span></div>
    ${d.pendingList.length ? `<div class="scroll"><table class="stack"><tbody>${d.pendingList.map((e) => `<tr><td><b>${esc(e.title)}</b><br><small class="hint">${esc(e.author_name || '')} · ${ago(e.updated_at)}</small></td><td style="text-align:right"><a class="btn sm" href="#etkinlik/${e.id}">İncele ve yayınla</a></td></tr>`).join('')}</tbody></table></div>`
    : `<p class="hint" style="margin:0">Onay bekleyen içerik yok. Gönüllülerin gönderdikleri burada görünür.</p>`}</div>` : '';
  const first = S.user.name.split(' ')[0];
  shell('', `Merhaba, ${esc(first)}`, 'Bugün ne eklemek istersiniz?', `<div class="grid">${tiles}</div>${pend}`, `<a class="btn line" href="/" target="_blank" rel="noopener">${ic('eye', 18)}Siteyi görüntüle</a>`);
}

// ---------- etkinlikler ----------
let evFilter = 'all';
async function viewEvents() {
  const [{ events }, prj] = await Promise.all([api('/events'), projects()]);
  const pname = (s) => prj.find((p) => p.slug === s)?.name || '–';
  const draw = () => {
    const list = events.filter((e) => evFilter === 'all' || e.status === evFilter || (evFilter === 'mine' && e.author === S.user.id));
    $('#evlist').innerHTML = list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>BAŞLIK</th><th>PROJE</th><th>TARİH</th><th>DURUM</th><th>EKLEYEN</th></tr></thead><tbody>
      ${list.map((e) => `<tr class="click" data-id="${e.id}" tabindex="0"><td><b>${esc(e.title)}</b></td><td>${esc(pname(e.project))}</td><td>${d8(e.date)}</td><td>${badge(e.status)}</td><td>${esc(e.author_name || '')}</td></tr>`).join('')}
      </tbody></table></div>` : `<div class="empty">Bu görünümde etkinlik yok.</div>`;
    $$('#evlist tr.click').forEach((tr) => {
      const go = () => (location.hash = 'etkinlik/' + tr.dataset.id);
      tr.onclick = go; tr.onkeydown = (e) => e.key === 'Enter' && go();
    });
    $$('.tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === evFilter)));
  };
  const tabs = [['all', 'Tümü'], ['pending', 'Onay bekleyen'], ['draft', 'Taslak'], ['published', 'Yayında'], ['mine', 'Benim eklediklerim']];
  shell('etkinlikler', 'Etkinlikler', can('publish') ? 'Gönüllülerin gönderdiklerini inceleyip yayınlayın.' : 'Eklediğiniz etkinlikler, onaylanınca sitede yayınlanır.',
    `<div class="card"><div class="tabs" role="group" aria-label="Duruma göre">${tabs.map(([k, t]) => `<button type="button" data-f="${k}">${t}</button>`).join('')}</div><div id="evlist"></div></div>`,
    `<a class="btn acc" href="#etkinlik/yeni">${ic('plus', 18, '#fff')}Yeni etkinlik</a>`);
  $$('.tabs button').forEach((b) => (b.onclick = () => { evFilter = b.dataset.f; draw(); }));
  draw();
}

async function viewEventEdit(id) {
  const prj = await projects();
  let ev = { title: '', project: '', date: new Date().toISOString().slice(0, 10), place: '', summary: '', body: '', hook: '', volunteers: '', beneficiaries: '', beneficiary_label: 'çocuk', hours: '', photos: [], consent: false, status: 'draft' };
  if (id && id !== 'yeni') {
    const { events } = await api('/events');
    const found = events.find((e) => String(e.id) === id);
    if (!found) throw new Error('Etkinlik bulunamadı.');
    ev = found;
  }
  const isNew = !ev.id;
  const editable = isNew || can('publish') || (ev.author === S.user.id && can('edit_own') && ev.status !== 'published');
  const photos = [...ev.photos];
  const v = (x) => esc(x ?? '');
  const content = `<form id="evf" class="cols" novalidate>
  <div style="display:flex;flex-direction:column;gap:20px">
   <div class="card"><h2>Etkinlik bilgileri</h2>
    <label class="field"><span>Başlık</span><input type="text" name="title" value="${v(ev.title)}" maxlength="140" required></label>
    <div class="row2">
     <label class="field"><span>Proje</span><select name="project"><option value="">Seçiniz</option>${prj.map((p) => `<option value="${esc(p.slug)}" ${p.slug === ev.project ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
     <label class="field"><span>Tarih</span><input type="date" name="date" value="${v(ev.date)}"></label>
    </div>
    <label class="field"><span>Yer</span><input type="text" name="place" value="${v(ev.place)}" maxlength="120" placeholder="Örn. Karamürsel, Kocaeli"></label>
    <label class="field"><span>Kısa anlatım</span><textarea name="summary" rows="3" maxlength="1200" placeholder="Bu hafta çocuklarımızla…">${v(ev.summary)}</textarea><small>2–4 cümle yeterli. Duyguyla başlayın, rakamla bitirin.</small></label>
    <label class="field"><span>Ayrıntılı yazı <small>(isteğe bağlı)</small></span><textarea name="body" rows="6" maxlength="8000">${v(ev.body)}</textarea><small>Her paragrafı ayrı satıra yazın.</small></label>
    <label class="field"><span>Kısa kanca <small>(isteğe bağlı · sosyal medya için)</small></span><input type="text" name="hook" value="${v(ev.hook)}" maxlength="200"></label>
   </div>
   <div class="card"><h2>Rakamlar</h2>
    <div class="row2">
     <label class="field"><span>Gönüllü sayısı</span><input type="number" min="0" name="volunteers" value="${v(ev.volunteers)}"></label>
     <label class="field"><span>Faydalanıcı sayısı</span><input type="number" min="0" name="beneficiaries" value="${v(ev.beneficiaries)}"></label>
     <label class="field"><span>Faydalanıcı kim?</span><input type="text" name="beneficiary_label" value="${v(ev.beneficiary_label)}" maxlength="40" placeholder="çocuk, büyük, öğrenci…"></label>
     <label class="field"><span>Süre (saat)</span><input type="number" min="0" step="0.5" name="hours" value="${v(ev.hours)}"></label>
    </div>
   </div>
   ${enBox(`
    <label class="field"><span>Title</span><input type="text" name="en_title" value="${v(ev.en?.title)}" maxlength="140"></label>
    <label class="field"><span>Short summary</span><textarea name="en_summary" rows="3" maxlength="1200">${v(ev.en?.summary)}</textarea></label>
    <label class="field"><span>Full text</span><textarea name="en_body" rows="5" maxlength="8000">${v(ev.en?.body)}</textarea></label>
    <label class="field"><span>Faydalanıcı kim? (İngilizce)</span><input type="text" name="en_beneficiary_label" value="${v(ev.en?.beneficiary_label)}" maxlength="40" placeholder="children, elders, students…"></label>`, ev.en && (ev.en.title || ev.en.summary))}
   <div class="card"><h2>Fotoğraflar</h2>
    ${can('photos') ? `<div class="drop" id="drop">${ic('img', 30, 'var(--p)')}<b>Fotoğrafları sürükleyin ya da seçin</b><span class="hint">İlk fotoğraf kapak olur · en fazla 20 adet · otomatik küçültülür</span>
     <label class="btn line sm" style="cursor:pointer">Bilgisayardan / telefondan seç<input type="file" accept="image/*" multiple id="pick" class="sr" style="position:absolute;width:1px;height:1px;opacity:0"></label></div>` : `<p class="hint" style="margin:0">Fotoğraf yükleme yetkiniz yok.</p>`}
    <div class="thumbs" id="thumbs"></div>
    <label class="check"><input type="checkbox" name="consent" ${ev.consent ? 'checked' : ''}><span><b>Çocuk koruma onayı:</b> Fotoğraflardaki çocukların yüzleri gizlendi ve gerekli izinler alındı.</span></label>
   </div>
  </div>
  <div style="display:flex;flex-direction:column;gap:20px;position:sticky;top:20px">
   <div class="card"><div class="head"><h2>Yayın</h2>${isNew ? '' : badge(ev.status)}</div>
    ${!editable ? `<div class="warn">Bu etkinlik yayında olduğu için yalnızca yayın yetkisi olanlar değiştirebilir.</div>` : ''}
    <div class="actions" style="flex-direction:column;align-items:stretch">
     ${editable ? `<button class="btn line" type="button" data-act="draft">Taslak kaydet</button>` : ''}
     ${editable && ev.status !== 'published' ? `<button class="btn acc" type="button" data-act="submit">${can('publish') ? 'Yayınla' : 'Onaya gönder'}</button>` : ''}
     ${can('publish') && ev.status === 'published' ? `<button class="btn" type="button" data-act="publish">Değişiklikleri yayınla</button><button class="btn line" type="button" data-act="unpublish">Yayından kaldır</button>` : ''}
     ${can('publish') && ev.status === 'pending' ? `<button class="btn ghost" type="button" data-act="reject">Taslağa geri gönder</button>` : ''}
     ${ev.status === 'published' ? `<a class="btn ghost" href="/etkinlik/${ev.id}" target="_blank" rel="noopener">${ic('eye', 18)}Sitede gör</a>` : ''}
     ${!isNew && editable ? `<button class="btn danger" type="button" data-act="delete">Sil</button>` : ''}
    </div>
    <p class="hint" style="margin:0">Yayınlanınca Etkinlikler sayfasına, proje sayfasına ve ana sayfadaki “Son etkinlikler”e kendiliğinden eklenir.</p>
   </div>
   <a class="btn ghost" href="#etkinlikler">← Etkinliklere dön</a>
  </div></form>`;
  shell('etkinlikler', isNew ? 'Yeni etkinlik ekle' : 'Etkinliği düzenle', isNew ? 'Formu doldurun; sayfa tasarıma uygun şekilde kendiliğinden oluşur.' : `${esc(ev.author_name || '')} · son değişiklik ${ago(ev.updated_at)}`, content);
  const f = $('#evf');
  if (!editable) $$('input,select,textarea', f).forEach((el) => (el.disabled = true));
  const drawThumbs = (pending = 0) => {
    $('#thumbs').innerHTML = photos.map((p, i) => `<div class="thumb"><img src="/media/${p}" alt="Fotoğraf ${i + 1}">${i === 0 ? '<span class="cov">Kapak</span>' : ''}
      ${editable ? `<div class="tb">${i ? `<button type="button" data-cover="${i}">Kapak yap</button>` : ''}<button type="button" data-del="${i}" aria-label="Fotoğraf ${i + 1} kaldır">Kaldır</button></div>` : ''}</div>`).join('')
      + Array.from({ length: pending }, () => `<div class="thumb busy">Yükleniyor…</div>`).join('');
    $$('[data-cover]').forEach((b) => (b.onclick = () => { const [x] = photos.splice(+b.dataset.cover, 1); photos.unshift(x); drawThumbs(); }));
    $$('[data-del]').forEach((b) => (b.onclick = () => { photos.splice(+b.dataset.del, 1); drawThumbs(); }));
  };
  drawThumbs();
  if ($('#drop') && editable) dropzone($('#drop'), $('#pick'), async (files) => {
    files = files.slice(0, 20 - photos.length);
    let left = files.length; drawThumbs(left);
    for (const file of files) {
      try { const r = await upload(file); photos.push(r.id); } catch (e) { toast(e.message, true); }
      left--; drawThumbs(left);
    }
  });
  $$('[data-act]', f).forEach((b) => (b.onclick = () => busy(b, async () => {
    const act = b.dataset.act;
    if (act === 'delete') {
      if (!confirm('Bu etkinlik ve fotoğrafları kalıcı olarak silinsin mi?')) return;
      await api('/events/' + ev.id, { method: 'DELETE' }); toast('Etkinlik silindi.'); location.hash = 'etkinlikler'; return;
    }
    const d = formData(f); d.photos = photos; d.action = act; d.en = pickEn(d, ['title', 'summary', 'body', 'beneficiary_label']);
    if (!d.title.trim()) { $('[name=title]', f).focus(); throw new Error('Başlık yazın.'); }
    const r = await api(isNew ? '/events' : '/events/' + ev.id, { method: isNew ? 'POST' : 'PUT', body: d });
    const msg = { draft: 'Taslak kaydedildi.', submit: r.event.status === 'published' ? 'Yayınlandı!' : 'Onaya gönderildi. Teşekkürler!', publish: 'Yayınlandı!', unpublish: 'Yayından kaldırıldı.', reject: 'Taslağa geri gönderildi.' }[act];
    toast(msg);
    location.hash = 'etkinlik/' + r.event.id;
    if (!isNew) viewEventEdit(String(r.event.id));
  })));
}

// ---------- projeler ----------
async function viewProjects() {
  S.projects = null;
  const prj = await projects();
  shell('projeler', 'Projeler', 'Proje kartları ve proje sayfaları buradan beslenir.',
    `<div class="card"><div class="scroll"><table class="stack"><thead><tr><th>PROJE</th><th>ALAN</th><th>SIRA</th><th>SİTEDE</th><th></th></tr></thead><tbody>
    ${prj.map((p) => `<tr><td><b>${esc(p.name)}</b><br><small class="hint">${esc(p.summary)}</small></td><td>${esc(p.area)}</td><td>${p.sort}</td><td>${p.visible ? '<span class="badge b-pub">Görünür</span>' : '<span class="badge b-draft">Gizli</span>'}</td><td style="text-align:right"><a class="btn sm line" href="#proje/${esc(p.slug)}">Düzenle</a></td></tr>`).join('')}
    </tbody></table></div></div>`, `<a class="btn acc" href="#proje/yeni">${ic('plus', 18, '#fff')}Yeni proje</a>`);
}

async function viewProjectEdit(slug) {
  const prj = await projects();
  const isNew = slug === 'yeni';
  const p = isNew ? { name: '', area: '', sdg: '', summary: '', visible: true, sort: prj.length, stats: [] } : prj.find((x) => x.slug === slug);
  if (!p) throw new Error('Proje bulunamadı.');
  const v = (k) => esc(p[k] ?? '');
  const E = (k) => esc(p.en?.[k] ?? '');
  const areas = [...new Set(prj.map((x) => x.area).filter(Boolean))];
  const stats = [...(p.stats || []), {}, {}, {}, {}].slice(0, 4);
  const F = (name, label, hint = '', type = 'text', max = 300) => `<label class="field"><span>${label}</span><input type="${type}" name="${name}" value="${v(name)}" maxlength="${max}">${hint ? `<small>${hint}</small>` : ''}</label>`;
  const T = (name, label, hint = '', rows = 4) => `<label class="field"><span>${label}</span><textarea name="${name}" rows="${rows}">${v(name)}</textarea>${hint ? `<small>${hint}</small>` : ''}</label>`;
  shell('projeler', isNew ? 'Yeni proje' : esc(p.name), isNew ? '' : `Sitede: <a href="/proje/${esc(p.slug)}" target="_blank" rel="noopener">/proje/${esc(p.slug)}</a>`, `<form id="pf" class="cols" novalidate>
   <div style="display:flex;flex-direction:column;gap:20px">
    <div class="card"><h2>Proje kartı</h2>
     ${F('name', 'Proje adı', '', 'text', 120)}
     <div class="row2"><label class="field"><span>Alan</span><input type="text" name="area" value="${v('area')}" list="areas" maxlength="40"><datalist id="areas">${areas.map((a) => `<option value="${esc(a)}">`).join('')}</datalist><small>Projeler sayfasındaki filtre buna göre çalışır.</small></label>
     ${F('sdg', 'BM amacı (SKA)', 'Örn. SKA 4 – Nitelikli Eğitim', 'text', 60)}</div>
     ${F('summary', 'Kısa açıklama (kartta)', 'Tek cümle.', 'text', 300)}
     ${F('card_stat', 'Karttaki rakam', 'Örn. “6 il” ya da “125 gönüllü · 3.080 saat”', 'text', 60)}
    </div>
    <div class="card"><h2>Proje sayfası</h2>
     ${F('status_line', 'Durum', 'Örn. Devam ediyor · 2019 – 2026', 'text', 80)}
     ${T('lead', 'Giriş paragrafı', 'Sayfanın en üstündeki büyük yazı.', 3)}
     ${T('problem', 'Sorun', 'Bu proje hangi ihtiyaca cevap veriyor?')}
     ${T('actions', 'Ne yaptık?', 'Her maddeyi ayrı satıra yazın.', 5)}
     <div class="field"><span class="lbl">Sonuç rakamları</span><small>Boş bıraktıklarınız görünmez.</small>
      ${stats.map((s, i) => `<div class="row2"><input type="text" name="sv${i}" value="${esc(s.value || '')}" placeholder="Rakam (örn. 640)" aria-label="Rakam ${i + 1}" maxlength="20"><input type="text" name="sl${i}" value="${esc(s.label || '')}" placeholder="Açıklama (örn. öğrenciye ulaşıldı)" aria-label="Açıklama ${i + 1}" maxlength="50"></div>`).join('')}</div>
     ${T('quote', 'Alıntı (isteğe bağlı)', 'İzinli bir söz. Çocukların tam adını yazmayın.', 3)}
     ${F('quote_by', 'Alıntının sahibi', 'Örn. “A. K., öğretmen · Van”', 'text', 120)}
     ${T('goal', 'Sıradaki hedef', '', 3)}
    </div>
    ${enBox(`
     <label class="field"><span>Project name</span><input type="text" name="en_name" value="${E('name')}" maxlength="120"></label>
     <label class="field"><span>Card summary</span><input type="text" name="en_summary" value="${E('summary')}" maxlength="300"></label>
     <div class="row2"><label class="field"><span>Card figure</span><input type="text" name="en_card_stat" value="${E('card_stat')}" maxlength="60" placeholder="e.g. 6 provinces"></label>
     <label class="field"><span>UN goal</span><input type="text" name="en_sdg" value="${E('sdg')}" maxlength="60" placeholder="Boşsa SKA numarasından otomatik"></label></div>
     <label class="field"><span>Status</span><input type="text" name="en_status_line" value="${E('status_line')}" maxlength="80" placeholder="e.g. Ongoing"></label>
     <label class="field"><span>Intro paragraph</span><textarea name="en_lead" rows="3">${E('lead')}</textarea></label>
     <label class="field"><span>The challenge</span><textarea name="en_problem" rows="3">${E('problem')}</textarea></label>
     <label class="field"><span>What we did</span><textarea name="en_actions" rows="4">${E('actions')}</textarea><small>Her maddeyi ayrı satıra yazın.</small></label>
     <div class="field"><span class="lbl">Result labels</span>${stats.map((s, i) => `<input type="text" name="sle${i}" value="${esc((p.en?.stat_labels || [])[i] || '')}" placeholder="${esc(s.label || 'Label ' + (i + 1))}" aria-label="Result label ${i + 1}" maxlength="50">`).join('')}</div>
     <label class="field"><span>Quote</span><textarea name="en_quote" rows="2">${E('quote')}</textarea></label>
     <label class="field"><span>Next goal</span><textarea name="en_goal" rows="2">${E('goal')}</textarea></label>
     <label class="field"><span>Support box sentence</span><input type="text" name="en_support_text" value="${E('support_text')}" maxlength="300"></label>`, false)}
   </div>
   <div style="display:flex;flex-direction:column;gap:20px">
    <div class="card"><h2>Kapak fotoğrafı</h2>
     <div id="cov"></div>
     <label class="btn line sm" style="cursor:pointer;align-self:flex-start">Fotoğraf seç<input type="file" accept="image/*" id="covpick" style="position:absolute;width:1px;height:1px;opacity:0"></label>
     <input type="hidden" name="cover" value="${v('cover')}">
    </div>
    <div class="card"><h2>Künye</h2>
     ${F('region', 'Bölge', '', 'text', 300)}
     <div class="row2">${F('volunteers', 'Gönüllü sayısı', '', 'text', 30)}${F('hours', 'Gönüllülük saati', '', 'text', 30)}</div>
     ${F('supporters', 'Destekçiler', 'Kurum / sponsor adları', 'text', 300)}
     ${F('support_text', 'Destek kutusundaki cümle', '', 'text', 300)}
    </div>
    <div class="card"><h2>Yayın</h2>
     <label class="toggle"><span><b>Sitede görünsün</b><small>Kapalıysa kart ve sayfa gizlenir.</small></span><span class="switch"><input type="checkbox" name="visible" ${p.visible ? 'checked' : ''} aria-label="Sitede görünsün"><span></span></span></label>
     <label class="field"><span>Sıra</span><input type="number" name="sort" value="${v('sort')}" min="0"><small>Küçük sayı önce gösterilir.</small></label>
     <div class="actions"><button class="btn" type="submit">Kaydet ve yayınla</button>${!isNew && S.user.perms.includes('users') ? `<button class="btn danger" type="button" id="pdel">Projeyi sil</button>` : ''}</div>
    </div>
    <a class="btn ghost" href="#projeler">← Projelere dön</a>
   </div></form>`);
  const f = $('#pf');
  const drawCover = () => { const c = f.cover.value; $('#cov').innerHTML = c ? `<div class="thumb" style="max-width:320px"><img src="${esc(c)}" alt="Kapak"><div class="tb"><button type="button" id="covdel">Kaldır</button></div></div>` : `<p class="hint" style="margin:0">Kapak yoksa kartta alanın simgesi görünür.</p>`; if ($('#covdel')) $('#covdel').onclick = () => { f.cover.value = ''; drawCover(); }; };
  drawCover();
  $('#covpick').onchange = (e) => busy(null, async () => { const file = e.target.files[0]; if (!file) return; const r = await upload(file); f.cover.value = r.url; drawCover(); toast('Fotoğraf yüklendi. Kaydetmeyi unutmayın.'); });
  if ($('#pdel')) $('#pdel').onclick = () => busy($('#pdel'), async () => {
    if (!confirm(`“${p.name}” projesi kalıcı olarak silinsin mi? Etkinlikler silinmez.`)) return;
    await api('/projects/' + p.slug, { method: 'DELETE' }); S.projects = null; toast('Proje silindi.'); location.hash = 'projeler';
  });
  f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => {
    const d = formData(f);
    d.stats = [0, 1, 2, 3].map((i) => ({ value: d['sv' + i], label: d['sl' + i], label_en: d['sle' + i] }));
    d.en = pickEn(d, ['name', 'summary', 'card_stat', 'sdg', 'status_line', 'lead', 'problem', 'actions', 'goal', 'support_text', 'quote']);
    const r = await api(isNew ? '/projects' : '/projects/' + p.slug, { method: isNew ? 'POST' : 'PUT', body: d });
    S.projects = null; toast('Proje kaydedildi.');
    if (isNew) location.hash = 'proje/' + r.project.slug;
  }); };
}

// ---------- ortaklar ----------
const TIERS = { main: 'Ana sponsor', project: 'Proje sponsoru', partner: 'Kurumsal ortak' };
async function viewPartners(editId) {
  const { partners } = await api('/partners');
  const cur = partners.find((p) => String(p.id) === String(editId)) || { name: '', tier: 'project', note: '', url: '', logo: '', sort: 0, visible: 1 };
  const isNew = !cur.id;
  const group = (t) => {
    const list = partners.filter((p) => p.tier === t);
    return `<div class="card"><div class="head"><h2>${TIERS[t]}</h2><span class="hint">${list.length ? list.length + ' kayıt' : 'Boşsa sitede örnek alan görünür'}</span></div>
     ${list.length ? `<div class="scroll"><table class="stack"><tbody>${list.map((p) => `<tr><td style="width:90px">${p.logo ? `<img src="${esc(p.logo)}" alt="" style="max-height:40px;max-width:80px;object-fit:contain">` : ''}</td><td><b>${esc(p.name)}</b>${p.note ? `<br><small class="hint">${esc(p.note)}</small>` : ''}</td><td>${p.visible ? '' : '<span class="badge b-draft">Gizli</span>'}</td><td style="text-align:right"><button class="btn sm line" type="button" data-edit="${p.id}">Düzenle</button></td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
  };
  shell('ortaklar', 'Sponsor ve ortaklar', 'Ana sayfadaki “Birlikte daha güçlüyüz” bölümü buradan beslenir.', `<div class="cols">
   <div style="display:flex;flex-direction:column;gap:20px">${group('main')}${group('project')}${group('partner')}</div>
   <form class="card" id="paf" novalidate style="position:sticky;top:20px"><h2>${isNew ? 'Yeni kurum ekle' : 'Kurumu düzenle'}</h2>
    <label class="field"><span>Kurum adı</span><input type="text" name="name" value="${esc(cur.name)}" maxlength="120" required></label>
    <label class="field"><span>Yeri</span><select name="tier">${Object.entries(TIERS).map(([k, t]) => `<option value="${k}" ${cur.tier === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="field"><span>Alt yazı</span><input type="text" name="note" value="${esc(cur.note || '')}" maxlength="120" placeholder="Örn. Bir Kalem Bir Tebessüm sponsoru"></label>
    <div class="row2"><label class="field"><span>Adı (İngilizce)</span><input type="text" name="name_en" value="${esc(cur.name_en || '')}" maxlength="120" placeholder="Boşsa aynısı"></label>
    <label class="field"><span>Alt yazı (İngilizce)</span><input type="text" name="note_en" value="${esc(cur.note_en || '')}" maxlength="120"></label></div>
    <label class="field"><span>Web sitesi <small>(isteğe bağlı)</small></span><input type="url" name="url" value="${esc(cur.url || '')}" placeholder="https://"></label>
    <div class="field"><span class="lbl">Logo</span><div class="logo-prev" id="lp"></div>
     <label class="btn line sm" style="cursor:pointer;align-self:flex-start">Logo yükle (PNG / JPG)<input type="file" accept="image/png,image/jpeg,image/webp" id="lpick" style="position:absolute;width:1px;height:1px;opacity:0"></label>
     <small>Logoyu kurumdan izinle alın. Şeffaf PNG en iyi sonucu verir.</small><input type="hidden" name="logo" value="${esc(cur.logo || '')}"></div>
    <div class="row2"><label class="field"><span>Sıra</span><input type="number" name="sort" value="${esc(cur.sort)}" min="0"></label>
    <label class="toggle" style="border:0"><span><b>Sitede görünsün</b></span><span class="switch"><input type="checkbox" name="visible" ${cur.visible ? 'checked' : ''} aria-label="Sitede görünsün"><span></span></span></label></div>
    <div class="actions"><button class="btn" type="submit">${isNew ? 'Ekle' : 'Kaydet'}</button>${isNew ? '' : `<button class="btn ghost" type="button" id="pnew">Vazgeç</button><button class="btn danger" type="button" id="pdel">Sil</button>`}</div>
   </form></div>`);
  $$('[data-edit]').forEach((b) => (b.onclick = () => viewPartners(b.dataset.edit)));
  const f = $('#paf');
  const drawLogo = () => { $('#lp').innerHTML = f.logo.value ? `<img src="${esc(f.logo.value)}" alt="Logo önizleme"><button class="btn ghost sm" type="button" id="ldel">Kaldır</button>` : `<span class="hint">Logo yoksa adı yazı olarak görünür.</span>`; if ($('#ldel')) $('#ldel').onclick = () => { f.logo.value = ''; drawLogo(); }; };
  drawLogo();
  $('#lpick').onchange = (e) => busy(null, async () => { const file = e.target.files[0]; if (!file) return; const r = await upload(file, { max: 800, type: file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', q: 0.9 }); f.logo.value = r.url; drawLogo(); });
  if ($('#pnew')) $('#pnew').onclick = () => viewPartners();
  if ($('#pdel')) $('#pdel').onclick = () => busy($('#pdel'), async () => { if (!confirm(`“${cur.name}” listeden kaldırılsın mı?`)) return; await api('/partners/' + cur.id, { method: 'DELETE' }); toast('Kaldırıldı.'); viewPartners(); });
  f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => {
    await api(isNew ? '/partners' : '/partners/' + cur.id, { method: isNew ? 'POST' : 'PUT', body: formData(f) });
    toast(isNew ? 'Eklendi.' : 'Kaydedildi.'); viewPartners();
  }); };
}

// ---------- destek ol (ürünler) ----------
const SHOP_ICONS = {
  sticker: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/><circle cx="9.5" cy="11" r="1"/><circle cx="14.5" cy="11" r="1"/><path d="M9 15c1.5 1.3 4.5 1.3 6 0"/>',
  badge: '<circle cx="12" cy="9" r="6"/><path d="m9 14.5-1.5 7L12 19l4.5 2.5-1.5-7"/><path d="M12 6.5c-.8-.9-2.6-.5-2.6.9 0 1.3 2.6 2.8 2.6 2.8s2.6-1.5 2.6-2.8c0-1.4-1.8-1.8-2.6-.9Z"/>',
  bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z"/><path d="M12 7v5M9.5 9.5h5"/>',
  postcard: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M12 8v8M15 8h4M15 12h4M5 9h4M5 12h3"/>',
  bag: '<path d="M5 8h14l-1 13H6Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23Z"/>',
  mug: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  notebook: '<path d="M2 6h4M2 10h4M2 14h4M2 18h4"/><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M16 2v20"/>',
  yarn: '<circle cx="12" cy="12" r="9"/><path d="M5 8c4 1 10 1 14 0M4 13c5 1.5 11 1.5 16 0M8 20.2c1.2-5 1-11-1.5-15"/>',
  plush: '<circle cx="12" cy="13" r="7"/><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="9.5" cy="12" r=".6"/><circle cx="14.5" cy="12" r=".6"/><path d="M10 15.5c1 1 3 1 4 0"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
};
const SHOP_ICON_NAMES = { sticker: 'Sticker', badge: 'Rozet', bookmark: 'Ayraç', postcard: 'Kartpostal', bag: 'Çanta', shirt: 'Tişört', mug: 'Kupa', notebook: 'Defter', yarn: 'El emeği', plush: 'Peluş', gift: 'Hediye' };
const shopIc = (k, size = 28) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="var(--p)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SHOP_ICONS[k] || SHOP_ICONS.gift}</svg>`;
async function viewShop(editId) {
  const { shop, products, statuses } = await api('/shop');
  const blank = { name: '', category: '', description: '', price: '', status: 'fikir', icon: 'gift', image: '', sort: (products.length + 1) * 10, visible: 1 };
  const cur = editId === 'yeni' ? blank : products.find((p) => String(p.id) === String(editId)) || null;
  const en = shop.en || {};
  const stBadge = (s) => `<span class="badge ${s === 'satista' ? 'b-pub' : s === 'yakinda' ? 'b-pend' : 'b-draft'}">${esc(statuses[s]?.tr || s)}</span>`;
  const list = `<div class="card"><div class="head"><h2>Ürünler</h2><button class="btn sm" type="button" id="pnew">${ic('plus', 16, '#fff')} Ürün ekle</button></div>
   <p class="hint" style="margin:0">Fotoğraf eklenmeyen üründe sitede seçtiğiniz ikon görünür. Gizli ürünler sitede görünmez.</p>
   <div class="scroll"><table class="stack"><tbody>${products.map((p) => `<tr class="click ${cur && cur.id === p.id ? 'sel' : ''}" data-id="${p.id}" tabindex="0">
    <td style="width:64px">${p.image ? `<img src="${esc(p.image)}" alt="" style="width:52px;height:52px;object-fit:cover;border-radius:10px">` : `<span style="display:flex;width:52px;height:52px;border-radius:10px;background:var(--bg);align-items:center;justify-content:center">${shopIc(p.icon)}</span>`}</td>
    <td><b>${esc(p.name)}</b><br><small class="hint">${esc([p.category, p.price || 'Fiyat yok'].filter(Boolean).join(' · '))}</small></td>
    <td>${stBadge(p.status)} ${p.visible ? '' : '<span class="badge b-draft">Gizli</span>'}</td></tr>`).join('')}</tbody></table></div></div>`;
  const form = cur ? `<form class="card" id="prf" novalidate style="position:sticky;top:20px"><h2>${cur.id ? 'Ürünü düzenle' : 'Yeni ürün'}</h2>
    <label class="field"><span>Ürün adı</span><input type="text" name="name" value="${esc(cur.name)}" maxlength="120" required></label>
    <div class="row2"><label class="field"><span>Kategori</span><input type="text" name="category" value="${esc(cur.category || '')}" maxlength="60" placeholder="Örn. Kırtasiye"></label>
    <label class="field"><span>Fiyat <small>(boşsa “Fiyat yakında”)</small></span><input type="text" name="price" value="${esc(cur.price || '')}" maxlength="40" placeholder="Örn. 75 ₺"></label></div>
    <label class="field"><span>Kısa açıklama</span><textarea name="description" rows="3" maxlength="600">${esc(cur.description || '')}</textarea></label>
    <div class="row2"><label class="field"><span>Durum</span><select name="status">${Object.entries(statuses).map(([k, v]) => `<option value="${k}" ${cur.status === k ? 'selected' : ''}>${esc(v.tr)}</option>`).join('')}</select></label>
    <label class="field"><span>İkon <small>(fotoğraf yoksa)</small></span><span style="display:flex;gap:10px;align-items:center"><span id="icp">${shopIc(cur.icon)}</span><select name="icon" style="flex:1">${Object.entries(SHOP_ICON_NAMES).map(([k, v]) => `<option value="${k}" ${cur.icon === k ? 'selected' : ''}>${v}</option>`).join('')}</select></span></label></div>
    <div class="field"><span class="lbl">Ürün fotoğrafı</span><div class="logo-prev" id="ip"></div>
     <label class="btn line sm" style="cursor:pointer;align-self:flex-start">Fotoğraf yükle<input type="file" accept="image/png,image/jpeg,image/webp" id="ipick" style="position:absolute;width:1px;height:1px;opacity:0"></label>
     <input type="hidden" name="image" value="${esc(cur.image || '')}"></div>
    <div class="row2"><label class="field"><span>Sıra</span><input type="number" name="sort" value="${esc(cur.sort)}" min="0"></label>
    <label class="toggle" style="border:0"><span><b>Sitede görünsün</b></span><span class="switch"><input type="checkbox" name="visible" ${cur.visible ? 'checked' : ''} aria-label="Sitede görünsün"><span></span></span></label></div>
    ${enBox(`<label class="field"><span>Ürün adı</span><input type="text" name="name_en" value="${esc(cur.name_en || '')}" maxlength="120"></label>
     <label class="field"><span>Kategori</span><input type="text" name="category_en" value="${esc(cur.category_en || '')}" maxlength="60"></label>
     <label class="field"><span>Kısa açıklama</span><textarea name="description_en" rows="3" maxlength="600">${esc(cur.description_en || '')}</textarea></label>`)}
    <div class="actions"><button class="btn" type="submit">${cur.id ? 'Kaydet' : 'Ekle'}</button><button class="btn ghost" type="button" id="pcancel">Vazgeç</button>${cur.id ? '<button class="btn danger" type="button" id="pdel">Sil</button>' : ''}</div>
   </form>` : `<div class="card"><p class="hint" style="margin:0">Düzenlemek için listeden bir ürün seçin ya da “Ürün ekle”ye basın.</p></div>`;
  shell('destek', 'Destek Ol (ürünler)', 'Ürün satışıyla bağış sayfası. Gelen ön talepler “Gelen formlar”da görünür.', `
   <form class="card" id="shf" novalidate>
    <div class="head"><h2>Sayfa</h2><span>${shop.published ? '<span class="badge b-pub">Yayında</span>' : '<span class="badge b-draft">Gizli</span>'}</span></div>
    <label class="toggle"><span><b>Sayfayı yayınla</b><br><small class="hint">Kapalıyken sayfa ziyaretçilere “bulunamadı” der ve menüde görünmez; panele giriş yapmış kişiler önizleyebilir. Açınca menüye “Destek Ol” eklenir.</small></span><span class="switch"><input type="checkbox" name="published" ${shop.published ? 'checked' : ''} aria-label="Sayfayı yayınla"><span></span></span></label>
    <label class="field"><span>Başlık</span><input type="text" name="title" value="${esc(shop.title)}" maxlength="120"></label>
    <label class="field"><span>Giriş metni</span><textarea name="intro" rows="3" maxlength="1200">${esc(shop.intro || '')}</textarea></label>
    <label class="field"><span>Bilgi notu <small>(ürünlerin altında)</small></span><textarea name="note" rows="2" maxlength="600">${esc(shop.note || '')}</textarea></label>
    ${enBox(`<label class="field"><span>Başlık</span><input type="text" name="en_title" value="${esc(en.title || '')}" maxlength="120"></label>
     <label class="field"><span>Giriş metni</span><textarea name="en_intro" rows="3" maxlength="1200">${esc(en.intro || '')}</textarea></label>
     <label class="field"><span>Bilgi notu</span><textarea name="en_note" rows="2" maxlength="600">${esc(en.note || '')}</textarea></label>`)}
    <div class="actions"><button class="btn" type="submit">Kaydet</button><a class="btn line" href="/destek" target="_blank" rel="noopener">${ic('eye', 16)} Önizle</a>${shop.updated ? `<span class="hint">Son güncelleme: ${d8(shop.updated.at)} · ${esc(shop.updated.by)}</span>` : ''}</div>
   </form>
   <div class="cols" style="margin-top:20px">${list}${form}</div>`);
  const sf = $('#shf');
  sf.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', sf), async () => {
    const x = formData(sf);
    if (x.published && !shop.published && !confirm('Sayfa herkese açılacak ve menüye “Destek Ol” eklenecek. Devam edilsin mi?')) return;
    await api('/shop', { method: 'PUT', body: { published: x.published, title: x.title, intro: x.intro, note: x.note, en: pickEn(x, ['title', 'intro', 'note']) } });
    toast(x.published ? 'Kaydedildi. Sayfa yayında.' : 'Kaydedildi. Sayfa gizli.'); viewShop(editId);
  }); };
  $('#pnew').onclick = () => { location.hash = 'destek/yeni'; };
  $$('tr.click').forEach((tr) => { const go = () => { location.hash = 'destek/' + tr.dataset.id; }; tr.onclick = go; tr.onkeydown = (e) => e.key === 'Enter' && go(); });
  if (!cur) return;
  const f = $('#prf');
  f.icon.onchange = () => { $('#icp').innerHTML = shopIc(f.icon.value); };
  const drawImg = () => { $('#ip').innerHTML = f.image.value ? `<img src="${esc(f.image.value)}" alt="Ürün fotoğrafı önizleme"><button class="btn ghost sm" type="button" id="idel">Kaldır</button>` : `<span class="hint">Fotoğraf yoksa ikon görünür.</span>`; if ($('#idel')) $('#idel').onclick = () => { f.image.value = ''; drawImg(); }; };
  drawImg();
  $('#ipick').onchange = (e) => busy(null, async () => { const file = e.target.files[0]; if (!file) return; const r = await upload(file, { max: 1200 }); f.image.value = r.url; drawImg(); });
  $('#pcancel').onclick = () => { location.hash = 'destek'; };
  if ($('#pdel')) $('#pdel').onclick = () => busy($('#pdel'), async () => { if (!confirm(`“${cur.name}” silinsin mi?`)) return; await api('/products/' + cur.id, { method: 'DELETE' }); toast('Silindi.'); location.hash = 'destek'; });
  f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => {
    await api(cur.id ? '/products/' + cur.id : '/products', { method: cur.id ? 'PUT' : 'POST', body: formData(f) });
    toast(cur.id ? 'Kaydedildi.' : 'Eklendi.'); if (cur.id) viewShop(cur.id); else location.hash = 'destek';
  }); };
}

// ---------- kvkk metni ----------
async function viewKvkk() {
  const { kvkk, defaults } = await api('/kvkk');
  const k = kvkk || defaults;
  shell('kvkk', 'KVKK aydınlatma metni', 'Formların altındaki “Aydınlatma Metni” bağlantısı ve altbilgideki “KVKK” bu metni açar.', `
   <form class="card" id="kf" novalidate>
    <p class="hint" style="margin:0">Biçim: <b># </b> sayfa başlığı, <b>## </b> ara başlık, <b>- </b> madde, boş satır yeni paragraf. Metni hukuk ekibinize kontrol ettirin; <b>[e-posta adresi]</b> yerine derneğin e-postasını yazın.</p>
    <label class="field"><span>Türkçe metin</span><textarea name="tr" rows="22" style="font-family:ui-monospace,monospace;font-size:13px">${esc(k.tr)}</textarea></label>
    <label class="field"><span>İngilizce metin</span><textarea name="en" rows="14" style="font-family:ui-monospace,monospace;font-size:13px">${esc(k.en)}</textarea></label>
    <div class="actions"><button class="btn" type="submit">Kaydet</button><a class="btn line" href="/kvkk" target="_blank" rel="noopener">${ic('eye', 16)} Sitede gör</a><button class="btn ghost" type="button" id="kreset">Varsayılan metne dön</button>${kvkk?.updated ? `<span class="hint">Son güncelleme: ${d8(kvkk.updated.at)} · ${esc(kvkk.updated.by)}</span>` : '<span class="hint">Şu an varsayılan metin gösteriliyor.</span>'}</div>
   </form>`);
  const f = $('#kf');
  $('#kreset').onclick = () => { if (confirm('Kutulardaki metin varsayılan metinle değiştirilsin mi? (Kaydet’e basana kadar sitede değişmez.)')) { f.tr.value = defaults.tr; f.en.value = defaults.en; } };
  f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => {
    await api('/kvkk', { method: 'PUT', body: { tr: f.tr.value, en: f.en.value } }); toast('Kaydedildi.'); viewKvkk();
  }); };
}

// ---------- rakamlar ----------
async function viewNumbers() {
  const d = await api('/numbers');
  const rows = [...d.numbers, ...Array(6).fill({ value: '', label: '' })].slice(0, Math.max(5, d.numbers.length));
  shell('rakamlar', 'Rakamları güncelle', 'Ana sayfadaki rakam bandı buradan beslenir.', `<div class="cols">
   <form class="card" id="nf" novalidate><h2>Ana sayfa rakamları</h2><p class="hint" style="margin:0">Rakamı boş bırakırsanız o kutu sitede görünmez.</p>
    ${rows.map((n, i) => `<div class="numrow"><div class="row2"><label class="field"><span>Rakam ${i + 1}</span><input type="text" name="v${i}" value="${esc(n.value)}" maxlength="30" placeholder="Örn. 1.700"></label><label class="field"><span>Açıklama</span><input type="text" name="l${i}" value="${esc(n.label)}" maxlength="60"></label></div>
     <div class="row2"><label class="field"><span class="hint">İngilizce rakam</span><input type="text" name="ve${i}" value="${esc(n.value_en || '')}" maxlength="30" placeholder="Boşsa aynısı (örn. 1,700)"></label><label class="field"><span class="hint">İngilizce açıklama</span><input type="text" name="le${i}" value="${esc(n.label_en || '')}" maxlength="60"></label></div></div>`).join('')}
    <div class="actions"><button class="btn" type="submit">Kaydet ve yayınla</button>${d.meta ? `<span class="hint">Son güncelleme: ${d8(d.meta.at)} · ${esc(d.meta.by)}</span>` : ''}</div>
   </form>
   <div class="card"><h2>Etkinliklerden hesaplananlar (${esc(d.auto.year)})</h2><p class="hint" style="margin:0">Yayınlanan etkinliklerin toplamı. İsterseniz soldaki rakamlara aktarın.</p>
    <div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">
     ${[[d.auto.events, 'etkinlik'], [d.auto.volunteers, 'gönüllü katılımı'], [d.auto.beneficiaries, 'faydalanıcı'], [Math.round(d.auto.hours), 'gönüllülük saati']].map(([x, l]) => `<div style="background:var(--bg);border-radius:14px;padding:16px"><b style="font:800 28px 'Plus Jakarta Sans',sans-serif;color:var(--p)">${Number(x).toLocaleString('tr-TR')}</b><br><span class="hint">${l}</span></div>`).join('')}
    </div></div></div>`);
  const f = $('#nf');
  f.onsubmit = (e) => { e.preventDefault(); busy($('button', f), async () => {
    const x = formData(f);
    const numbers = rows.map((_, i) => ({ value: x['v' + i], label: x['l' + i], value_en: x['ve' + i], label_en: x['le' + i] })).filter((n) => n.value || n.label);
    await api('/numbers', { method: 'PUT', body: { numbers } }); toast('Rakamlar yayında.'); viewNumbers();
  }); };
}

// ---------- formlar ----------
let formKind = 'kurum';
async function viewForms(selId) {
  const { forms, statuses } = await api('/forms');
  S.counts.newForms = forms.filter((x) => x.status === 'Yeni').length;
  const list = forms.filter((x) => x.kind === formKind);
  const sel = forms.find((x) => String(x.id) === String(selId)) || null;
  const label = { ad: 'AD SOYAD', kurum: 'KURUM', gorev: 'GÖREV', eposta: 'E-POSTA', telefon: 'TELEFON', durum: 'DURUM', alan: 'ALAN', urun: 'ÜRÜN', adet: 'ADET', mesaj: 'MESAJ', dil: 'GELDİĞİ SAYFA' };
  const KIND = { kurum: 'Kurumsal talep', gonullu: 'Gönüllü başvurusu', urun: 'Ürün ön talebi' };
  const detail = sel ? `<form class="card" id="ff" style="position:sticky;top:20px"><div class="head"><h2>${KIND[sel.kind] || 'Form'}</h2><span class="hint">${d8(sel.created_at)}</span></div>
    ${Object.entries(label).filter(([k]) => sel.data[k]).map(([k, l]) => `<div class="field"><span class="hint" style="font-weight:700">${l}</span><span style="white-space:pre-wrap">${esc(sel.data[k])}</span></div>`).join('')}
    <label class="field"><span>Durum</span><select name="status">${statuses.map((s) => `<option ${s === sel.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <label class="field"><span>İç not</span><textarea name="note" rows="3" placeholder="Yalnızca panelde görünür">${esc(sel.note || '')}</textarea></label>
    <div class="actions"><button class="btn" type="submit">Kaydet</button><button class="btn danger" type="button" id="fdel">Sil</button></div>
    <p class="hint" style="margin:0">Yanıtlamak için e-posta adresini kopyalayıp kendi e-postanızdan yazın.</p></form>`
    : `<div class="card"><p class="hint" style="margin:0">Ayrıntısını görmek için listeden bir satır seçin.</p></div>`;
  const cols = formKind === 'kurum' ? [['ad', 'AD SOYAD'], ['kurum', 'KURUM'], ['alan', 'ALAN']] : formKind === 'urun' ? [['ad', 'AD SOYAD'], ['urun', 'ÜRÜN'], ['adet', 'ADET']] : [['ad', 'AD SOYAD'], ['durum', 'DURUMU'], ['alan', 'İLGİ ALANI']];
  shell('formlar', 'Gelen formlar', 'Siteden gelen talepler; durumlarını buradan takip edin. 1 yılı geçen kayıtlar KVKK gereği kendiliğinden silinir.', `<div class="cols">
   <div class="card"><div class="tabs" role="group" aria-label="Form türü"><button type="button" data-k="kurum">Kurumsal görüşme (${forms.filter((x) => x.kind === 'kurum').length})</button><button type="button" data-k="gonullu">Gönüllü başvurusu (${forms.filter((x) => x.kind === 'gonullu').length})</button><button type="button" data-k="urun">Ürün ön talebi (${forms.filter((x) => x.kind === 'urun').length})</button></div>
   ${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>TARİH</th>${cols.map(([, l]) => `<th>${l}</th>`).join('')}<th>DURUM</th></tr></thead><tbody>
    ${list.map((x) => `<tr class="click ${sel && sel.id === x.id ? 'sel' : ''}" data-id="${x.id}" tabindex="0"><td>${d8(x.created_at)}</td>${cols.map(([k]) => `<td>${esc(x.data[k] || '–')}</td>`).join('')}<td><span class="badge ${x.status === 'Yeni' ? 'b-pend' : 'b-draft'}">${esc(x.status)}</span></td></tr>`).join('')}
   </tbody></table></div>` : `<div class="empty">Henüz form gelmedi.</div>`}</div>${detail}</div>`);
  $$('.tabs button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.k === formKind)); b.onclick = () => { formKind = b.dataset.k; location.hash = 'formlar'; viewForms(); }; });
  $$('tr.click').forEach((tr) => { const go = () => { location.hash = 'formlar/' + tr.dataset.id; }; tr.onclick = go; tr.onkeydown = (e) => e.key === 'Enter' && go(); });
  if (sel) {
    const f = $('#ff');
    f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => { await api('/forms/' + sel.id, { method: 'PUT', body: formData(f) }); toast('Kaydedildi.'); viewForms(sel.id); }); };
    $('#fdel').onclick = () => busy($('#fdel'), async () => { if (!confirm('Bu form kalıcı olarak silinsin mi?')) return; await api('/forms/' + sel.id, { method: 'DELETE' }); toast('Silindi.'); location.hash = 'formlar'; });
  }
}

// ---------- kullanıcılar ----------
const PERM_HINT = {
  content: 'Etkinlik ve haber taslağı oluşturabilir', photos: 'Galeriye fotoğraf ekleyebilir', edit_own: 'Gönderdiği taslakları değiştirebilir',
  publish: 'İçerik doğrudan sitede yayınlanır; başkalarının içeriğini onaylar', projects: 'Proje metinleri, sponsor logoları ve Destek Ol ürünleri', numbers: 'Ana sayfa sayaçlarını değiştirebilir',
  forms: 'Kurumsal ve gönüllü başvurularını görür', appearance: 'Renk temasını değiştirebilir', users: 'Hesap açar, yetki ve etiket verir, açık rıza durumunu görür',
  sunum: 'Kurumlara 3 seçenekli sponsor sunumu hazırlar ve PDF alır',
  uyeler: 'Üyeleri toplu ekler, davet bağlantısı oluşturur, profil ve karneleri görür',
  faaliyet: 'Faaliyet açar, listeyi yönetir, QR ile yoklama alır, saatleri onaylar',
  takdir: 'Sertifika, puan ve Haftanın/Ayın Gönüllüsü ödülünü verir; teşekkür dönemini açar',
};
function genPass() {
  const w = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = crypto.getRandomValues(new Uint32Array(12));
  return [...a].map((x) => w[x % w.length]).join('').replace(/(.{4})(?!$)/g, '$1-');
}
let userTag = '';
const RIZA_B = (x, cur) => {
  if (!cur) return '<span class="hint">–</span>';
  const c = x.consent;
  if (c && c.current && c.action === 'accept') return `<span class="badge b-pub" title="${d8(c.at)}">Onayladı</span>`;
  if (c && c.current && c.action === 'decline') return '<span class="badge b-off">Onaylamadı</span>';
  if (c && c.current && c.action === 'withdraw') return '<span class="badge b-off">Geri çekti</span>';
  return '<span class="badge b-pend">Bekliyor</span>';
};
const tagChips = (t) => (t || []).map((x) => `<span class="tag">${esc(x)}</span>`).join('');
async function viewUsers(sel) {
  const { users, riza } = await api('/users');
  const cur = users.find((u) => String(u.id) === String(sel));
  const isNew = !cur;
  const u = cur || { name: '', login: '', role: 'gonullu', perms: S.roles.gonullu.perms, active: true };
  const allTags = [...new Set(users.flatMap((x) => x.tags || []))].sort((a, b) => a.localeCompare(b, 'tr'));
  if (userTag && !allTags.includes(userTag)) userTag = '';
  const shown = userTag ? users.filter((x) => (x.tags || []).includes(userTag)) : users;
  const counts = Object.keys(S.roles).map((r) => `${users.filter((x) => x.active && x.role === r).length} ${S.roles[r].name.toLocaleLowerCase('tr-TR')}`).join(' · ');
  shell('kullanicilar', 'Kullanıcılar ve yetkiler', 'Hesapları siz açarsınız; her gönüllünün yetkisini ayrı ayrı belirlersiniz.', `<div class="cols">
   <div class="card"><div class="head"><h2>Ekip (${users.filter((x) => x.active).length})</h2><span class="hint">${counts}</span></div>
    ${allTags.length ? `<div class="tabs" role="group" aria-label="Etikete göre süz"><button type="button" data-tag="" aria-pressed="${!userTag}">Tümü</button>${allTags.map((t) => `<button type="button" data-tag="${esc(t)}" aria-pressed="${userTag === t}">${esc(t)} (${users.filter((x) => (x.tags || []).includes(t)).length})</button>`).join('')}</div>` : ''}
    <div class="scroll"><table class="stack"><thead><tr><th>AD SOYAD</th><th>ROL</th><th>AÇIK RIZA</th><th>DURUM</th><th>SON GİRİŞ</th></tr></thead><tbody>
    ${shown.map((x) => `<tr class="click ${cur && cur.id === x.id ? 'sel' : ''}" data-id="${x.id}" tabindex="0"><td><b>${esc(x.name)}</b>${x.id === S.user.id ? ' <small class="hint">(siz)</small>' : ''}<br><small class="hint">${esc(x.login)}</small>${x.tags?.length ? `<div class="tags">${tagChips(x.tags)}</div>` : ''}</td><td>${esc(ROLE_NAME(x.role))}</td><td>${RIZA_B(x, riza)}</td><td>${x.active ? '<span class="badge b-pub">Aktif</span>' : '<span class="badge b-off">Pasif</span>'}</td><td>${ago(x.last_login)}</td></tr>`).join('')}
    </tbody></table></div>
    ${isNew ? '' : `<a class="btn line" href="#kullanicilar" style="align-self:flex-start">${ic('plus', 18)}Yeni kullanıcı</a>`}</div>
   <form class="card" id="uf" novalidate style="position:sticky;top:20px"><h2>${isNew ? 'Yeni kullanıcı' : esc(u.name)}</h2>
    <label class="field"><span>Ad soyad</span><input type="text" name="name" value="${esc(u.name)}" maxlength="80" required></label>
    <label class="field"><span>E-posta veya kullanıcı adı</span><input type="text" name="login" value="${esc(u.login)}" maxlength="120" autocomplete="off" required><small>Giriş yaparken bunu yazacak.</small></label>
    <label class="field"><span>Etiketler</span><input type="text" name="tags" value="${esc((u.tags || []).join(', '))}" maxlength="400" autocomplete="off" placeholder="Örn. editör, kameraman"><small>Virgülle ayırın. Yalnızca panelde, kullanıcı yönetimi yetkisi olanlara görünür; sitede hiçbir yerde yayınlanmaz.</small>
     ${allTags.length ? `<span class="tags">${allTags.map((t) => `<button type="button" class="tag add" data-addtag="${esc(t)}">+ ${esc(t)}</button>`).join('')}</span>` : ''}</label>
    ${!isNew && riza ? `<div class="field"><span class="lbl">Açık rıza</span><span>${RIZA_B(u, riza)} ${u.consent ? `<small class="hint">${u.consent.current ? '' : 'eski sürüm · '}${d8(u.consent.at)}</small>` : ''}</span></div>` : ''}
    ${isNew ? `<label class="field"><span>Geçici şifre</span><span class="colorrow"><input type="text" name="password" autocomplete="off" minlength="8" required><button class="btn line sm" type="button" id="gen">Oluştur</button></span><small>Kişiye güvenli bir yoldan iletin.</small></label>
    <label class="check"><input type="checkbox" name="must_change" checked><span>İlk girişte şifresini değiştirsin</span></label>` : ''}
    <label class="field"><span>Rol</span><select name="role">${Object.entries(S.roles).map(([k, r]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${r.name}</option>`).join('')}</select><small>Rol seçince yetkiler hazır gelir; aşağıdan tek tek değiştirebilirsiniz.</small></label>
    <div class="field"><span class="lbl">Yetkiler</span><div id="perms">${Object.entries(S.perms).map(([k, t]) => `<label class="toggle"><span><b>${t}</b><small>${PERM_HINT[k] || ''}</small></span><span class="switch"><input type="checkbox" data-perm="${k}" ${u.perms.includes(k) ? 'checked' : ''} aria-label="${t}"><span></span></span></label>`).join('')}</div></div>
    ${isNew ? '' : `<label class="toggle"><span><b>Hesap aktif</b><small>Kapatınca kişi giriş yapamaz; eklediği içerikler kalır.</small></span><span class="switch"><input type="checkbox" name="active" ${u.active ? 'checked' : ''} aria-label="Hesap aktif"><span></span></span></label>`}
    <div class="actions"><button class="btn" type="submit">${isNew ? 'Kullanıcıyı oluştur' : 'Kaydet'}</button>${isNew ? '' : `<button class="btn line" type="button" id="reset">Şifre sıfırla</button>`}</div>
    <div id="resetbox"></div>
   </form></div>`);
  $$('tr.click').forEach((tr) => { const go = () => (location.hash = 'kullanicilar/' + tr.dataset.id); tr.onclick = go; tr.onkeydown = (e) => e.key === 'Enter' && go(); });
  $$('[data-tag]').forEach((b) => (b.onclick = () => { userTag = b.dataset.tag; viewUsers(sel); }));
  const f = $('#uf');
  $$('[data-addtag]', f).forEach((b) => (b.onclick = () => {
    const cur = f.tags.value.split(',').map((x) => x.trim()).filter(Boolean);
    if (!cur.includes(b.dataset.addtag)) cur.push(b.dataset.addtag);
    f.tags.value = cur.join(', ');
  }));
  f.role.onchange = () => { const ps = S.roles[f.role.value].perms; $$('[data-perm]', f).forEach((c) => (c.checked = ps.includes(c.dataset.perm))); };
  if ($('#gen')) $('#gen').onclick = () => { f.password.value = genPass(); f.password.select(); };
  if ($('#reset')) $('#reset').onclick = () => {
    const pw = genPass();
    $('#resetbox').innerHTML = `<div class="card" style="background:var(--bg)"><label class="field"><span>Yeni geçici şifre</span><input type="text" id="rpw" value="${pw}" autocomplete="off"></label><label class="check"><input type="checkbox" id="rmc" checked><span>İlk girişte değiştirsin</span></label><div class="actions"><button class="btn sm" type="button" id="rgo">Şifreyi değiştir</button></div></div>`;
    $('#rgo').onclick = () => busy($('#rgo'), async () => { await api(`/users/${u.id}/password`, { method: 'POST', body: { password: $('#rpw').value, must_change: $('#rmc').checked } }); toast('Şifre değişti. Kişiye iletmeyi unutmayın.'); $('#resetbox').innerHTML = `<div class="ok">Yeni şifre kaydedildi; açık oturumları kapatıldı.</div>`; });
  };
  f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => {
    const d = formData(f);
    d.perms = $$('[data-perm]', f).filter((c) => c.checked).map((c) => c.dataset.perm);
    if (isNew) { await api('/users', { method: 'POST', body: d }); toast('Kullanıcı oluşturuldu.'); location.hash = 'kullanicilar'; viewUsers(); }
    else { await api('/users/' + u.id, { method: 'PUT', body: d }); toast('Kaydedildi.'); if (u.id === S.user.id) { S.user.perms = d.perms; } viewUsers(u.id); }
  }); };
}

// ---------- görünüm ----------
function contrast(h1, h2) {
  const L = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const [a, b] = [L(h1), L(h2)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05);
}
async function viewTheme() {
  const { theme, presets } = await api('/theme');
  let t = { ...theme };
  const C = [['p', 'Ana renk'], ['a', 'Vurgu rengi (butonlar)'], ['pd', 'Koyu ton (bantlar)'], ['bg', 'Zemin']];
  shell('gorunum', 'Görünüm', 'Renkleri bir yerden değiştirin; tüm sitede aynı anda güncellenir.', `<div class="cols">
   <form class="card" id="tf" novalidate><h2>Hazır temalar</h2>
    <div class="presets">${Object.entries(presets).map(([k, p]) => `<button type="button" class="preset" data-pre="${k}"><span class="sw"><i style="background:${p.pd}"></i><i style="background:${p.p}"></i><i style="background:${p.a}"></i><i style="background:${p.bg}"></i></span><b>${esc(p.name)}</b></button>`).join('')}</div>
    <h2 style="margin-top:8px">Kendi renkleriniz</h2>
    <div class="row2">${C.map(([k, l]) => `<label class="field"><span>${l}</span><span class="colorrow"><input type="color" data-c="${k}" aria-label="${l} seçici"><input type="text" data-h="${k}" maxlength="7" aria-label="${l} kodu"></span></label>`).join('')}</div>
    <div id="cwarn"></div>
    <div class="actions"><button class="btn" type="submit">Kaydet ve yayınla</button><button class="btn ghost" type="button" id="tdef">Varsayılana dön</button></div>
    <p class="hint" style="margin:0">Özel günler için tema seçip sonra varsayılana dönebilirsiniz.</p>
   </form>
   <div class="card"><h2>Canlı önizleme</h2><div class="mini" id="mini"></div></div></div>`);
  const f = $('#tf');
  const draw = () => {
    $$('[data-pre]').forEach((b) => b.setAttribute('aria-pressed', String(t.preset === b.dataset.pre)));
    C.forEach(([k]) => { $(`[data-c="${k}"]`).value = t[k]; $(`[data-h="${k}"]`).value = t[k]; });
    const w = [];
    if (contrast(t.p, '#FFFFFF') < 4.5) w.push('Ana renk, üzerindeki beyaz yazı için biraz açık.');
    if (contrast(t.a, '#FFFFFF') < 4.5) w.push('Vurgu rengi, buton yazısı için biraz açık.');
    if (contrast(t.pd, '#FFFFFF') < 4.5) w.push('Koyu ton yeterince koyu değil.');
    if (contrast(t.bg, '#13221C') < 7) w.push('Zemin rengi metin için biraz koyu.');
    $('#cwarn').innerHTML = w.length ? `<div class="warn">${w.map(esc).join('<br>')}</div>` : `<div class="ok">Yazılar bu renklerle okunaklı (kontrast uygun).</div>`;
    $('#mini').innerHTML = `<div class="mh"><span>Gönül Elçileri</span><span class="pill" style="background:${t.a}">Gönüllü Ol</span></div>
     <div class="mb" style="background:${t.bg}"><b style="font:800 22px/1.2 'Plus Jakarta Sans',sans-serif">Gençlerin gönlünden, toplumun her köşesine.</b><span class="pill" style="background:${t.p}">Projelerimizi keşfedin</span></div>
     <div class="mn" style="background:${t.pd}"><span>14 yıl</span><span>1.700</span><span>13</span></div>`;
  };
  $$('[data-pre]').forEach((b) => (b.onclick = () => { t = { preset: b.dataset.pre, ...presets[b.dataset.pre] }; delete t.name; draw(); }));
  $$('[data-c]').forEach((el) => (el.oninput = () => { t[el.dataset.c] = el.value.toUpperCase(); t.preset = 'ozel'; draw(); }));
  $$('[data-h]').forEach((el) => (el.onchange = () => { if (/^#[0-9a-f]{6}$/i.test(el.value)) { t[el.dataset.h] = el.value.toUpperCase(); t.preset = 'ozel'; } draw(); }));
  $('#tdef').onclick = () => { t = { preset: 'yesil', ...presets.yesil }; delete t.name; draw(); };
  f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => { const r = await api('/theme', { method: 'PUT', body: { theme: t } }); t = r.theme; draw(); toast('Tema yayında.'); }); };
  draw();
}

// ---------- hesabım ----------
function viewAccount() {
  const c = S.user.consent;
  const ok = c?.last && c.last.action === 'accept' && c.last.version === c.version;
  shell('hesabim', 'Hesabım', `${esc(S.user.name)} · ${esc(S.user.login)}`, `<form class="card" id="af" novalidate style="max-width:520px"><h2>Şifremi değiştir</h2><div class="msg"></div>${passwordFields()}<div class="actions"><button class="btn" type="submit">Şifremi değiştir</button></div><p class="hint" style="margin:0">Değiştirince diğer cihazlardaki oturumlarınız kapanır.</p></form>
   ${c?.version ? `<div class="card" style="max-width:520px"><h2>Açık rıza beyanı</h2><p style="margin:0">${ok ? `Güncel metni <b>${d8(c.last.at)}</b> tarihinde onayladınız.` : 'Güncel metin için onay kaydınız yok.'}</p>
    <div class="actions"><button class="btn line sm" type="button" id="rview">${ic('eye', 16)} Metni gör</button>${ok ? '<button class="btn danger sm" type="button" id="rwd">Rızamı geri çek</button>' : ''}</div><div id="rbox"></div></div>` : ''}`);
  if ($('#rview')) $('#rview').onclick = () => busy($('#rview'), async () => { const r = await api('/riza'); $('#rbox').innerHTML = `<div class="ctext" style="background:var(--bg);border-radius:14px;padding:18px">${md(r.text)}</div>`; });
  if ($('#rwd')) $('#rwd').onclick = () => busy($('#rwd'), async () => {
    if (!confirm('Açık rızanızı geri çekerseniz yönetim paneline erişiminiz durur ve durum yöneticilere görünür. Geri çekme, bu tarihe kadar yapılmış kullanımları etkilemez. Devam edilsin mi?')) return;
    const r = await api('/riza', { method: 'POST', body: { action: 'geri' } });
    S.user.consent = r.consent; toast('Rızanız geri çekildi.'); boot();
  });
  const f = $('#af');
  f.onsubmit = (e) => { e.preventDefault(); savePassword(f, () => { f.reset(); showErr(f, ''); }); };
}

// ---------- basit metin biçimi (açık rıza metni) ----------
function md(text) {
  const out = [];
  let cur = null;
  const flush = () => {
    if (!cur) return;
    const it = cur.items;
    if (cur.t === 'box') out.push(`<div class="mdbox">${it.map((x) => `<p>${x}</p>`).join('')}</div>`);
    else out.push(`<${cur.t}>${it.map((x) => `<li>${x}</li>`).join('')}</${cur.t}>`);
    cur = null;
  };
  const push = (t, x) => { if (!cur || cur.t !== t) { flush(); cur = { t, items: [] }; } cur.items.push(x); };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    if (l.startsWith('- ')) push('ul', esc(l.slice(2)));
    else if (/^([a-zçğıöşü]\)|\d{1,2}[.)])\s/i.test(l)) push('ol', esc(l));
    else if (l.startsWith('> ')) push('box', esc(l.slice(2)));
    else {
      flush();
      if (l.startsWith('## ')) out.push(`<h3>${esc(l.slice(3))}</h3>`);
      else if (l.startsWith('# ')) out.push(`<h2>${esc(l.slice(2))}</h2>`);
      else out.push(`<p>${esc(l)}</p>`);
    }
  }
  flush();
  return `<div class="md">${out.join('')}</div>`;
}

// ---------- açık rıza: onay ekranı ----------
async function viewConsent() {
  const r = await api('/riza');
  const last = r.consent?.last;
  const why = !last ? 'Panele devam etmeden önce lütfen aşağıdaki metni okuyun ve onaylayın.'
    : last.action === 'withdraw' ? 'Açık rızanızı geri çektiniz. Panele yeniden erişmek için metni onaylamanız gerekir.'
    : last.action === 'decline' && last.version === r.version ? 'Bu metni daha önce onaylamadınız. Panele erişmek için onayınız gerekiyor.'
    : 'Açık rıza metni güncellendi. Devam etmek için güncel metni okuyup onaylayın.';
  app.innerHTML = `<div class="consent"><div class="chead"><a class="brand" href="/" style="padding:0"><span class="dot" style="background:var(--p)">${ic('heart', 22, '#fff')}</span><span><b style="color:var(--ink)">Gönül Elçileri</b><small style="color:var(--mu)">Yönetim paneli · ${esc(S.user.name)}</small></span></a></div>
   <div class="card cbox"><div class="hint noprint" style="font-size:15px">${why}</div>
    <div class="ctext" tabindex="0" aria-label="Açık rıza metni">${md(r.text)}</div>
    <div class="noprint" style="display:flex;flex-direction:column;gap:14px">
     <label class="check"><input type="checkbox" id="cok"><span>Metni okudum ve anladım; kendi özgür irademle açık rıza veriyorum.</span></label>
     <div class="actions"><button class="btn" type="button" id="cyes" disabled>Onaylıyorum</button><button class="btn line" type="button" id="cpr">Yazdır / PDF</button><button class="btn ghost" type="button" id="cno">Onaylamıyorum</button><button class="btn ghost" type="button" id="clo">Çıkış yap</button></div>
     <p class="hint" style="margin:0">Onayınız tarih ve saatiyle kaydedilir. Rızanızı dilediğiniz zaman “Hesabım” sayfasından geri çekebilirsiniz.</p>
    </div></div></div>`;
  $('#cok').onchange = (e) => { $('#cyes').disabled = !e.target.checked; };
  $('#cpr').onclick = () => window.print();
  $('#clo').onclick = logout;
  $('#cyes').onclick = () => busy($('#cyes'), async () => {
    const x = await api('/riza', { method: 'POST', body: { action: 'kabul', version: r.version } });
    S.user.consent = x.consent; toast('Teşekkürler, onayınız kaydedildi.'); location.hash = ''; boot();
  });
  $('#cno').onclick = () => busy($('#cno'), async () => {
    if (!confirm('Onaylamazsanız yönetim paneline erişemezsiniz. Gönüllülüğünüzle ilgili sorularınız için koordinatörünüzle görüşebilirsiniz. Devam edilsin mi?')) return;
    await api('/riza', { method: 'POST', body: { action: 'red' } });
    app.innerHTML = `<div class="consent"><div class="card cbox"><h2>Kaydedildi</h2><p style="margin:0">Metni onaylamadığınızı kaydettik. Fikrinizi değiştirirseniz yeniden giriş yaptığınızda metni onaylayabilirsiniz.</p><div class="actions"><button class="btn" type="button" id="clo2">Çıkış yap</button></div></div></div>`;
    $('#clo2').onclick = logout;
  });
}

// ---------- açık rıza: yönetim ----------
async function viewRiza() {
  const d = await api('/riza/yonetim');
  const st = d.stats;
  shell('riza', 'Üye açık rıza beyanı', 'Panel kullanıcıları bu metni girişte okuyup onaylar. Metni değiştirip yeniden yayınlarsanız herkesten yeniden onay istenir.', `<div class="cols">
   <form class="card" id="rf" novalidate>
    ${d.isDefault ? `<div class="warn"><b>Hukuk kontrolü:</b> Bu metin hukukçularınızın Anı Elinde Tutanlar için hazırladığı formdan aktarıldı; yalnızca “Veri Sorumlusu”, gönüllülük kutusu ve başvuru bölümü Gönül Elçileri’ne göre uyarlandı. Yayınlamadan önce hukuk ekibinize onaylatın ve <b>[e-posta adresi]</b> yerine derneğin e-postasını yazın.</div>` : ''}
    <p class="hint" style="margin:0">Biçim: <b># </b> başlık, <b>## </b> ara başlık, <b>- </b> madde, <b>a) </b> / <b>1. </b> sıralı madde, <b>&gt; </b> kutu içi metin, boş satır yeni paragraf.</p>
    <label class="field"><span>Metin</span><textarea name="text" rows="24" style="font-family:ui-monospace,monospace;font-size:13px">${esc(d.draft)}</textarea></label>
    <div class="actions"><button class="btn" type="submit">Yayınla ve onaya sun</button><button class="btn line" type="button" id="rsave">Taslak olarak kaydet</button><button class="btn ghost" type="button" id="rprev">${ic('eye', 16)} Önizle</button><button class="btn ghost" type="button" id="rreset">Varsayılan metne dön</button></div>
    ${d.updated ? `<span class="hint">Son kayıt: ${d8(d.updated.at)} · ${esc(d.updated.by)}</span>` : ''}
    <div id="rpv"></div>
   </form>
   <div class="card" style="position:sticky;top:20px"><h2>Durum</h2>
    ${d.current ? `<p style="margin:0">Onaya sunulan sürüm: <b>${esc(d.current)}</b></p>
     <div class="grid" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">${[[st.accepted, 'onayladı', 'var(--p)'], [st.waiting, 'bekliyor', 'var(--warn)'], [st.declined, 'onaylamadı', 'var(--err)']].map(([n, l, c]) => `<div style="background:var(--bg);border-radius:14px;padding:14px"><b style="font:800 26px 'Plus Jakarta Sans',sans-serif;color:${c}">${n}</b><br><span class="hint">${l}</span></div>`).join('')}</div>
     <a href="#kullanicilar">Kişi kişi görmek için Kullanıcılar sayfası</a>
     <button class="btn danger sm" type="button" id="rstop" style="align-self:flex-start">Onay istemeyi durdur</button>`
    : `<p style="margin:0">Şu an onaya sunulmuş metin yok; kullanıcılardan onay istenmiyor.</p>`}
    ${d.versions.length ? `<h3>Yayınlanan sürümler</h3><ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px">${d.versions.map((v) => `<li><code>${esc(v.version)}</code> · ${d8(v.published_at)} · ${esc(v.by || '')}${v.version === d.current ? ' <span class="badge b-pub">Yayında</span>' : ''}</li>`).join('')}</ul><p class="hint" style="margin:0">Her onay, hangi sürümün onaylandığıyla birlikte saklanır.</p>` : ''}
   </div></div>`);
  const f = $('#rf');
  const save = (publish, btn) => busy(btn, async () => {
    if (publish && !confirm('Bu metin yayınlanınca tüm kullanıcılardan (siz dahil) onay istenecek; onaylamayan panele erişemez. Devam edilsin mi?')) return;
    await api('/riza/yonetim', { method: 'PUT', body: { text: f.text.value, publish } });
    toast(publish ? 'Yayınlandı. Kullanıcılar girişte metni onaylayacak.' : 'Taslak kaydedildi.');
    if (publish) { const me = await api('/me'); S.user = me.user; if (S.user.consent?.needed) return boot(); }
    viewRiza();
  });
  f.onsubmit = (e) => { e.preventDefault(); save(true, $('button[type=submit]', f)); };
  $('#rsave').onclick = () => save(false, $('#rsave'));
  $('#rprev').onclick = () => { $('#rpv').innerHTML = `<div class="card ctext" style="background:var(--bg)">${md(f.text.value)}</div>`; $('#rpv').scrollIntoView({ behavior: 'smooth' }); };
  $('#rreset').onclick = () => { if (confirm('Kutudaki metin varsayılan metinle değiştirilsin mi? (Kaydedene kadar hiçbir şey değişmez.)')) f.text.value = d.defaults; };
  if ($('#rstop')) $('#rstop').onclick = () => busy($('#rstop'), async () => {
    if (!confirm('Onay istemek durdurulsun mu? Verilen onaylar silinmez.')) return;
    await api('/riza/yonetim/durdur', { method: 'POST', body: {} }); toast('Onay isteme durduruldu.'); viewRiza();
  });
}

// ---------- sponsor sunumları ----------
const TR_AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const ayYil = () => { const d = new Date(); return `${TR_AY[d.getMonth()]} ${d.getFullYear()}`; };
function parseAmt(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s)) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}
const fmtTL = (n) => (n === null || n === undefined || !Number.isFinite(n) ? '' : n.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' TL');
function calcAmt(calc) {
  const m = String(calc || '').match(/([\d][\d.,]*)[^\d×x*]*[×x*]\s*([\d][\d.,]*)/i);
  if (!m) return null;
  const a = parseAmt(m[1]), b = parseAmt(m[2]);
  return a !== null && b !== null ? a * b : null;
}
const lineAmt = (l) => { const a = parseAmt(l.amount); return a !== null ? a : calcAmt(l.calc); };
function optTotal(o) {
  const t = parseAmt(o.total);
  if (t !== null) return t;
  const v = (o.lines || []).map(lineAmt).filter((x) => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
}
const GEN = { A: "A'nın", B: "B'nin", C: "C'nin" };
const safeImg = (u) => (/^(\/[\w./-]+|https:\/\/[\w./%?=&-]+)$/.test(String(u || '')) ? u : '');
const newOpt = (letter, label, rec) => ({ letter, label, project: '', sdg: '', title: '', bullets: '', duration: '', photo: '', recommended: rec, lines: [{ name: '', calc: '', amount: '' }, { name: '', calc: '', amount: '' }, { name: '', calc: '', amount: '' }], total: '', budgetSlide: rec });

function sunumDefault(nums) {
  const st = (nums || []).filter((n) => n.value).slice(0, 4).map((n) => ({ value: n.value, label: n.label }));
  while (st.length < 4) st.push({ value: '', label: '' });
  const rows = (l, auto) => (auto ? { label: l, auto } : { label: l, v: ['', '', ''] });
  return {
    title: '', company: '', date: ayYil(), footer: 'Tahmini bütçeler',
    cover: { on: true, kicker: 'Sosyal etki önerisi', title: '', text: 'Çocuklar, gençler ve gelecek için: sizin desteğiniz, bizim gönüllülerimiz.', byline: '', photo: '' },
    hook: { on: true, kicker: 'Sizin hedefiniz, bizim sahamız', quote: '', stat: '', unit: 'saat gönüllülük', text: '' },
    listen: { on: true, title: 'Sizi dinledik', items: [{ kicker: 'Raporunuzdan', title: '', text: '' }, { kicker: 'Stratejinizden', title: '', text: '' }, { kicker: 'Ürününüzden', title: '', text: '' }] },
    about: { on: true, title: 'Biz kimiz?', text: 'Kocaeli Üniversitesi çatısında, 2012’den beri sahada olan bir gençlik gönüllülüğü yapısı: Gönül Elçileri ve Anı Elinde Tutanlar.', stats: st, partners: 'Birlikte çalıştıklarımız: Kocaeli Üniversitesi · Kocaeli Büyükşehir Belediyesi · Türk Kızılay · Gençlik ve Spor Bakanlığı', photo: '' },
    options: [newOpt('A', 'Başlangıç', false), newOpt('B', 'Dönemlik', true), newOpt('C', 'Yıllık ana ortaklık', false)],
    compare: { on: true, title: 'Üç seçenek yan yana', rows: [rows('Süre', 'duration'), rows('Doğrudan ulaşılan'), rows('Şirket temsili'), rows('İçerik'), rows('Rapor'), rows('Görünürlük'), rows('Tahmini bütçe', 'total'), rows('Birim maliyet')] },
    budgetNote: 'Tahmini rakamlardır, tedarikçi teklifleriyle netleşir. Bağış veya sponsorluğun vergi durumu mali müşavirle belirlenir.',
    deliver: { on: true, title: 'Her seçenekte ne alırsınız?', items: [
      { title: 'Etki raporu', text: 'Hedef ve gerçekleşen rakamlar, hikâye, fotoğraflar. Sürdürülebilirlik raporunuza hazır metin.' },
      { title: 'İçerik paketi', text: 'Profesyonel fotoğraf, Reels ve ortak paylaşımlar; kendi hesaplarınızda kullanım hakkı.' },
      { title: 'BM amaçları eşleştirmesi', text: 'Her faaliyet ilgili Sürdürülebilir Kalkınma Amaçlarıyla eşleştirilir ve raporlanır.' },
      { title: 'Temsil anları', text: 'Açılış, teslim ve kapanışta yetkilileriniz; çekimler sizin kullanımınıza. Çalışan katılımı isteğe bağlı.' }] },
    timeline: { on: true, title: '', steps: [
      { when: '', title: 'Karar', text: 'Seçenek ve bütçe onayı, protokol.', hl: false },
      { when: '', title: 'Hazırlık', text: 'Plan, malzeme, çalışan kayıtları.', hl: false },
      { when: '', title: 'Saha', text: 'Etkinlikler; açılış ve kapanışta yetkilileriniz.', hl: true },
      { when: '', title: 'Etki raporu', text: 'Rapor, film ve ortak paylaşım.', hl: false }], note: '' },
    closing: { on: true, kicker: 'Sıradaki adım', title: '', question: 'Hangisiyle başlayalım?', contact: `${S.user.name} · [e-posta] · [telefon] · gonulelciler.org`, photo: '' },
  };
}

// Slaytlar: 1440×810 HTML; önizleme ölçeklenir, PDF'te birebir basılır
function sunumSlides(D) {
  const out = [];
  const co = D.company || 'Kurumunuz';
  const opts = D.options || [];
  const rec = opts.find((o) => o.recommended);
  const p = (t, cls = 'sl-p') => (t ? `<p class="${cls}">${esc(t)}</p>` : '');
  let n = 0;
  const add = (sec, cls, inner, photo) => {
    n++;
    const ph = safeImg(photo);
    const foot = sec === 'cover' ? '' : `<div class="sl-foot">Gönül Elçileri × ${esc(co)}${D.footer ? ' · ' + esc(D.footer) : ''} · ${n}</div>`;
    out.push(`<section class="sl ${cls}${ph ? ' has-ph' : ''}" data-sec="${sec}"><div class="sl-in">${inner}${foot}</div>${ph ? `<div class="sl-ph" style="background-image:url('${ph}')"></div>` : ''}</section>`);
  };
  const c = D.cover || {};
  if (c.on !== false) add('cover', 'dark cover', `${c.kicker ? `<span class="pill">${esc(c.kicker)}</span>` : ''}<h1>${esc(c.title || `${co} için 3 sosyal etki önerisi`)}</h1>${p(c.text)}<div class="sl-by">${esc(c.byline || `Gönül Elçileri × Anı Elinde Tutanlar · ${D.date || ''}`)}</div>`, c.photo);
  const h = D.hook || {};
  if (h.on !== false) add('hook', 'dark hook', `${h.kicker ? `<div class="sl-k">${esc(h.kicker)}</div>` : ''}${h.quote ? `<h2>${esc(h.quote)}</h2>` : ''}<div class="hk">${h.stat ? `<b class="big">${esc(h.stat)}</b>` : ''}<div>${h.unit ? `<b class="unit">${esc(h.unit)}</b>` : ''}${p(h.text)}</div></div>`);
  const L = D.listen || {};
  if (L.on !== false) add('listen', '', `<h2>${esc(L.title || 'Sizi dinledik')}</h2><div class="sl-cards">${(L.items || []).filter((x) => x.title || x.text).map((x) => `<div class="sl-card">${x.kicker ? `<div class="sl-k sm">${esc(x.kicker)}</div>` : ''}<b>${esc(x.title)}</b>${p(x.text)}</div>`).join('')}</div>`);
  const A = D.about || {};
  if (A.on !== false) add('about', 'white about', `<h2>${esc(A.title || 'Biz kimiz?')}</h2>${p(A.text)}<div class="sl-stats">${(A.stats || []).filter((s) => s.value || s.label).map((s) => `<div><b>${esc(s.value)}</b><span>${esc(s.label)}</span></div>`).join('')}</div>${p(A.partners, 'sl-small')}`, A.photo);
  opts.forEach((o, i) => {
    const bl = String(o.bullets || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const tot = optTotal(o);
    add('opt' + i, 'option', `<div class="sl-tags"><span class="tg dk">${esc(o.letter)} · ${esc(o.label || '')}</span>${o.recommended ? '<span class="tg ac">Önerilen</span>' : ''}${o.sdg ? `<span class="tg pe">${esc(o.sdg)}</span>` : ''}</div>
      <h2>${esc(o.title || `Seçenek ${o.letter}`)}</h2>${bl.length ? `<ul class="sl-ul">${bl.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${tot !== null ? `<div class="sl-tot"><span>Tahmini bütçe</span><b>${fmtTL(tot)}</b></div>` : ''}`, o.photo);
  });
  const C = D.compare || {};
  if (C.on !== false && opts.length) {
    const val = (r, o, i) => (r.auto === 'duration' ? o.duration : r.auto === 'total' ? fmtTL(optTotal(o)) : (r.v || [])[i]) || '';
    add('compare', 'white', `<h2>${esc(C.title || 'Üç seçenek yan yana')}</h2><table class="sl-tb"><thead><tr><th></th>${opts.map((o) => `<th class="${o.recommended ? 'rec' : ''}">${esc(o.letter)} · ${esc(o.recommended ? 'Önerilen' : o.label)}</th>`).join('')}</tr></thead>
      <tbody>${(C.rows || []).filter((r) => r.label).map((r) => `<tr><td class="lab">${esc(r.label)}</td>${opts.map((o, i) => `<td class="${o.recommended ? 'rec' : ''}">${esc(val(r, o, i))}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
  }
  opts.forEach((o, i) => {
    const lines = (o.lines || []).filter((l) => l.name || l.amount || l.calc);
    if (!o.budgetSlide || !lines.length) return;
    add('bud' + i, 'white', `<div class="sl-row"><h2>Seçenek ${esc(GEN[o.letter] || o.letter)} bütçesi</h2>${o.recommended ? '<span class="tg ac">Önerilen</span>' : ''}</div>
      <table class="sl-tb ${lines.length > 9 ? 'dense' : ''}"><thead><tr><th>Kalem</th><th>Hesap</th><th class="num">Tutar</th></tr></thead><tbody>
      ${lines.map((l) => `<tr><td class="lab">${esc(l.name)}</td><td>${esc(l.calc)}</td><td class="num">${esc(fmtTL(lineAmt(l)))}</td></tr>`).join('')}
      <tr class="sum"><td class="lab">Toplam</td><td></td><td class="num rec">${esc(fmtTL(optTotal(o)))}</td></tr></tbody></table>${p(D.budgetNote, 'sl-small')}`);
  });
  const V = D.deliver || {};
  if (V.on !== false) add('deliver', 'white', `<h2>${esc(V.title || 'Her seçenekte ne alırsınız?')}</h2><div class="sl-grid2">${(V.items || []).filter((x) => x.title || x.text).map((x) => `<div class="sl-card soft"><b>${esc(x.title)}</b>${p(x.text)}</div>`).join('')}</div>`);
  const T = D.timeline || {};
  const steps = (T.steps || []).filter((s) => s.title || s.when || s.text);
  if (T.on !== false && steps.length) add('timeline', '', `<h2>${esc(T.title || (rec ? `Seçenek ${rec.letter} ile takvim` : 'Takvim'))}</h2><div class="sl-steps" style="grid-template-columns:repeat(${steps.length},minmax(0,1fr))">${steps.map((s) => `<div class="sl-card ${s.hl ? 'hl' : ''}">${s.when ? `<div class="sl-k sm">${esc(s.when)}</div>` : ''}<b>${esc(s.title)}</b>${p(s.text)}</div>`).join('')}</div>${T.note ? `<p class="sl-note">${esc(T.note)}</p>` : ''}`);
  const K = D.closing || {};
  if (K.on !== false) add('closing', 'dark closing', `${K.kicker ? `<div class="sl-k">${esc(K.kicker)}</div>` : ''}<h2>${esc(K.title || 'Etkinin sonraki bölümünü birlikte yazalım.')}</h2>${K.question ? `<b class="q">${esc(K.question)}</b>` : ''}
    <div class="chips">${opts.map((o) => `<span class="ch ${o.recommended ? 'rec' : ''}">${esc(o.letter)} · ${esc(o.duration || o.label)}</span>`).join('')}</div>${p(K.contact, 'sl-small')}`, K.photo);
  return out;
}

function fitSlides(root) {
  for (const f of $$('.sfit', root)) {
    const w = f.clientWidth;
    if (!w) continue;
    f.style.height = (w * 810) / 1440 + 'px';
    const s = f.firstElementChild;
    if (s) s.style.transform = `scale(${w / 1440})`;
  }
}
let fitObs = null;
function watchFit(root) {
  if (fitObs) fitObs.disconnect();
  fitObs = new ResizeObserver(() => fitSlides(root));
  fitObs.observe(root);
  fitSlides(root);
}

async function viewSunumlar() {
  const { presentations } = await api('/presentations');
  shell('sunumlar', 'Sponsor sunumları', 'Kuruma özel 3 seçenekli sunum hazırlayın; tüm metinler ve tutarlar elle değiştirilebilir, PDF olarak alınır.', `<div class="card">
    ${presentations.length ? `<div class="scroll"><table class="stack"><thead><tr><th>SUNUM</th><th>KURUM</th><th>SON DEĞİŞİKLİK</th><th></th></tr></thead><tbody>
    ${presentations.map((x) => `<tr><td><a href="#sunum/${x.id}"><b>${esc(x.title)}</b></a><br><small class="hint">${esc(x.author_name || '')} · ${d8(x.created_at)}</small></td><td>${esc(x.company || '–')}</td><td>${ago(x.updated_at)}${x.updated_by ? `<br><small class="hint">${esc(x.updated_by)}</small>` : ''}</td>
      <td><div class="actions" style="justify-content:flex-end"><a class="btn line sm" href="#sunum/${x.id}">Düzenle</a><a class="btn line sm" href="#sunum/${x.id}/pdf">PDF</a><button class="btn ghost sm" type="button" data-copy="${x.id}">Kopyala</button><button class="btn ghost sm" type="button" data-del="${x.id}" style="color:var(--err)">Sil</button></div></td></tr>`).join('')}
    </tbody></table></div>` : `<div class="empty">Henüz sunum yok. İlk sunumu oluşturun; projelerinizden seçerek 3 seçenek hazırlayacaksınız.</div>`}</div>`,
  `<button class="btn" type="button" id="snew">${ic('plus', 18, '#fff')}Yeni sunum</button>`);
  $('#snew').onclick = () => busy($('#snew'), async () => {
    const nums = (await api('/numbers')).numbers;
    const r = await api('/presentations', { method: 'POST', body: { title: 'Yeni sunum', data: sunumDefault(nums) } });
    location.hash = 'sunum/' + r.id;
  });
  $$('[data-copy]').forEach((b) => (b.onclick = () => busy(b, async () => {
    const { presentation: x } = await api('/presentations/' + b.dataset.copy);
    const r = await api('/presentations', { method: 'POST', body: { title: x.title + ' (kopya)', data: { ...x.data, title: x.title + ' (kopya)' } } });
    toast('Kopyalandı.'); location.hash = 'sunum/' + r.id;
  })));
  $$('[data-del]').forEach((b) => (b.onclick = () => busy(b, async () => {
    if (!confirm('Bu sunum kalıcı olarak silinsin mi?')) return;
    await api('/presentations/' + b.dataset.del, { method: 'DELETE' }); toast('Silindi.'); viewSunumlar();
  })));
}

// düzenleyici
const getPath = (o, k) => k.split('.').reduce((a, x) => (a == null ? a : a[x]), o);
function setPath(o, k, v) {
  const ks = k.split('.'); let a = o;
  for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null) a[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[ks[i]]; }
  a[ks[ks.length - 1]] = v;
}

async function viewSunumEdit(id) {
  const [{ presentation: P }, projectsList] = await Promise.all([api('/presentations/' + id), projects()]);
  const D = P.data && P.data.options ? P.data : sunumDefault([]);
  if (!D.title) D.title = P.title;
  let gallery = null;
  shell('sunumlar', esc(D.title || 'Sunum'), `<span id="sst" class="hint">Değişiklikler kendiliğinden kaydedilir.</span>`, `<div class="sed"><div id="sform" class="sform"></div><div class="sprev" id="sprev" aria-label="Slayt önizlemesi"></div></div>`,
    `<a class="btn line" href="#sunumlar">Tüm sunumlar</a><a class="btn" href="#sunum/${id}/pdf">PDF al</a>`);

  // kaydetme
  let saveT = null, renderT = null, saving = false, again = false;
  const st = (t, bad) => { const e = $('#sst'); if (e) { e.textContent = t; e.style.color = bad ? 'var(--err)' : ''; } };
  async function saveNow() {
    clearTimeout(saveT); saveT = null;
    if (saving) { again = true; return; }
    saving = true; st('Kaydediliyor…');
    try { await api('/presentations/' + id, { method: 'PUT', body: { title: D.title, data: D } }); st('Kaydedildi · ' + new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })); }
    catch (e) { st('Kaydedilemedi: ' + e.message, true); }
    saving = false;
    if (again) { again = false; saveNow(); }
  }
  const changed = () => {
    st('Kaydedilmemiş değişiklik var…');
    clearTimeout(saveT); saveT = setTimeout(saveNow, 1200);
    clearTimeout(renderT); renderT = setTimeout(drawPreview, 250);
  };
  S.leave = () => { if (saveT) saveNow(); };
  window.onbeforeunload = () => (saveT || saving ? true : undefined);

  function drawPreview() {
    const pv = $('#sprev');
    if (!pv) return;
    pv.innerHTML = `<p class="hint" style="margin:0">Önizleme · bir slayta tıklayınca ilgili bölüm açılır</p>` + sunumSlides(D).map((s) => `<div class="sfit" tabindex="0">${s}</div>`).join('');
    watchFit(pv);
    $$('.sfit', pv).forEach((f) => (f.onclick = () => {
      const sec = f.firstElementChild?.dataset.sec || '';
      const key = sec.replace(/^(opt|bud)(\d)$/, 'opt$2');
      const d = $(`details[data-sec="${key}"]`) || $(`details[data-sec="${sec}"]`);
      if (d) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }));
  }

  // alan üreticileri
  const v = (k) => esc(getPath(D, k) ?? '');
  const inp = (k, label, ph = '', hint = '') => `<label class="field"><span>${label}</span><input type="text" data-k="${k}" value="${v(k)}" placeholder="${esc(ph)}">${hint ? `<small>${hint}</small>` : ''}</label>`;
  const area = (k, label, rows = 3, ph = '', hint = '') => `<label class="field"><span>${label}</span><textarea data-k="${k}" rows="${rows}" placeholder="${esc(ph)}">${v(k)}</textarea>${hint ? `<small>${hint}</small>` : ''}</label>`;
  const onOff = (k) => `<label class="check"><input type="checkbox" data-k="${k}" ${getPath(D, k) !== false ? 'checked' : ''}><span>Bu slayt sunumda yer alsın</span></label>`;
  const photo = (k, extra = '') => {
    const u = safeImg(getPath(D, k));
    return `<div class="field"><span class="lbl">Fotoğraf</span><div class="pf"><div class="pfi">${u ? `<img src="${esc(u)}" alt="">` : '<span class="hint">Fotoğraf yok · slayt tam genişlik olur</span>'}</div>
      <div class="actions"><label class="btn line sm" style="cursor:pointer">Yükle<input type="file" accept="image/*" data-up="${k}" hidden></label><button class="btn ghost sm" type="button" data-gal="${k}">Fotoğraflardan seç</button>${extra}${u ? `<button class="btn ghost sm" type="button" data-clr="${k}">Kaldır</button>` : ''}</div>
      <div class="galbox" data-for="${k}"></div><small class="hint">Çocukların yüzü tanınmayacak fotoğraflar seçin.</small></div></div>`;
  };
  const sec = (key, title, inner, open) => `<details class="card ssec" data-sec="${key}" ${open ? 'open' : ''}><summary><b>${title}</b></summary><div class="ssin">${inner}</div></details>`;

  function optForm(o, i) {
    const lines = o.lines || (o.lines = []);
    const tot = optTotal(o), sum = lines.map(lineAmt).filter((x) => x !== null).reduce((a, b) => a + b, 0);
    return `<div class="row2"><label class="field"><span>Proje</span><select data-proj="${i}"><option value="">— Proje seçin —</option>${projectsList.map((p) => `<option value="${esc(p.slug)}" ${o.project === p.slug ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><small>Seçince başlık, SKA, maddeler ve fotoğraf projeden dolar; sonra istediğiniz gibi değiştirin.</small></label>
       ${inp(`options.${i}.label`, 'Seçenek etiketi', 'Örn. Başlangıç')}</div>
     <label class="check"><input type="radio" name="srec" value="${i}" ${o.recommended ? 'checked' : ''}><span>Önerilen seçenek bu</span></label>
     ${inp(`options.${i}.title`, 'Başlık', 'Örn. Bir Kalem Bir Tebessüm × Kurum Kolileri')}
     <div class="row2">${inp(`options.${i}.sdg`, 'SKA etiketi', 'Örn. SKA 4 · 12')}${inp(`options.${i}.duration`, 'Süre', 'Örn. 14 hafta', 'Karşılaştırma tablosunda ve kapanışta görünür.')}</div>
     ${area(`options.${i}.bullets`, 'Maddeler (her satır bir madde)', 5)}
     ${photo(`options.${i}.photo`, o.project ? `<button class="btn ghost sm" type="button" data-pcov="${i}">Proje kapağı</button>` : '')}
     <div class="field"><span class="lbl">Bütçe kalemleri</span>
      <div class="blines">${lines.map((l, j) => `<div class="bl"><input type="text" data-k="options.${i}.lines.${j}.name" value="${esc(l.name)}" placeholder="Kalem" aria-label="Kalem"><input type="text" data-k="options.${i}.lines.${j}.calc" value="${esc(l.calc)}" placeholder="Hesap (örn. 14 hafta × 8.000 TL)" aria-label="Hesap"><input type="text" inputmode="decimal" data-k="options.${i}.lines.${j}.amount" value="${esc(l.amount)}" placeholder="${calcAmt(l.calc) !== null ? esc(fmtTL(calcAmt(l.calc))) : 'Tutar'}" aria-label="Tutar"><button class="btn ghost sm" type="button" data-rmline="${i}.${j}" aria-label="Kalemi sil">✕</button></div>`).join('')}</div>
      <div class="actions"><button class="btn line sm" type="button" data-addline="${i}">${ic('plus', 16)}Kalem ekle</button><span class="hint">Tutarı boş bırakırsanız “Hesap”taki çarpım kullanılır.</span></div></div>
     <div class="row2"><label class="field"><span>Toplam (elle)</span><input type="text" inputmode="decimal" data-k="options.${i}.total" value="${v(`options.${i}.total`)}" placeholder="${sum ? esc(fmtTL(sum)) : 'Kalemlerden hesaplanır'}"><small>Boşsa kalemlerin toplamı: <b data-sum="${i}">${esc(fmtTL(sum) || '–')}</b></small></label>
      <label class="check" style="align-self:center"><input type="checkbox" data-k="options.${i}.budgetSlide" ${o.budgetSlide ? 'checked' : ''}><span>Ayrıntılı bütçe slaytı ekle</span></label></div>
     <p class="hint" style="margin:0">Slayttaki tahmini bütçe: <b data-tot="${i}">${esc(fmtTL(tot) || '–')}</b></p>`;
  }

  function drawForm() {
    const openSet = new Set($$('details.ssec[open]').map((d) => d.dataset.sec));
    const first = !$('details.ssec');
    const isOpen = (k) => (first ? k === 'genel' : openSet.has(k));
    const C = D.compare;
    $('#sform').innerHTML = [
      sec('genel', 'Genel bilgiler', `${inp('title', 'Sunum adı (yalnızca listede görünür)')}<div class="row2">${inp('company', 'Kurum adı', 'Örn. Yeşilkıyı Ambalaj', 'Kapakta ve alt bilgide kullanılır.')}${inp('date', 'Tarih', 'Örn. Kasım 2026')}</div>${inp('footer', 'Alt bilgi notu', 'Örn. Tahmini bütçeler')}`, isOpen('genel')),
      sec('cover', '1 · Kapak', `${onOff('cover.on')}${inp('cover.kicker', 'Üst etiket')}${inp('cover.title', 'Başlık', `${D.company || 'Kurumunuz'} için 3 sosyal etki önerisi`)}${area('cover.text', 'Alt metin', 2)}${inp('cover.byline', 'Alt satır', `Gönül Elçileri × Anı Elinde Tutanlar · ${D.date || ''}`)}${photo('cover.photo')}`, isOpen('cover')),
      sec('hook', '2 · Kanca (büyük rakam)', `${onOff('hook.on')}${inp('hook.kicker', 'Üst etiket')}${area('hook.quote', 'Kurumdan bir cümle / alıntı', 2, 'Örn. Raporunuzda “…” diyorsunuz.')}<div class="row2">${inp('hook.stat', 'Büyük rakam', 'Örn. 5.565')}${inp('hook.unit', 'Birim')}</div>${area('hook.text', 'Açıklama', 2)}`, isOpen('hook')),
      sec('listen', '3 · Sizi dinledik', `${onOff('listen.on')}${inp('listen.title', 'Başlık')}${[0, 1, 2].map((j) => `<div class="sub"><b>Kart ${j + 1}</b>${inp(`listen.items.${j}.kicker`, 'Etiket')}${inp(`listen.items.${j}.title`, 'Başlık')}${area(`listen.items.${j}.text`, 'Metin', 2)}</div>`).join('')}`, isOpen('listen')),
      sec('about', '4 · Biz kimiz?', `${onOff('about.on')}${inp('about.title', 'Başlık')}${area('about.text', 'Metin', 3)}<div class="row2">${[0, 1, 2, 3].map((j) => `<div class="sub">${inp(`about.stats.${j}.value`, `Rakam ${j + 1}`)}${inp(`about.stats.${j}.label`, 'Açıklama')}</div>`).join('')}</div>${area('about.partners', 'Alt satır', 2)}${photo('about.photo')}`, isOpen('about')),
      ...D.options.map((o, i) => sec('opt' + i, `${5 + i} · Seçenek ${esc(o.letter)}${o.recommended ? ' <span class="badge b-pend">Önerilen</span>' : ''}`, optForm(o, i), isOpen('opt' + i))),
      sec('compare', '8 · Karşılaştırma tablosu', `${onOff('compare.on')}${inp('compare.title', 'Başlık')}
        <div class="crows"><div class="cr head"><span>Satır</span>${D.options.map((o) => `<span>${esc(o.letter)}</span>`).join('')}<span></span></div>
        ${C.rows.map((r, j) => `<div class="cr"><input type="text" data-k="compare.rows.${j}.label" value="${esc(r.label)}" aria-label="Satır adı">${r.auto ? D.options.map(() => `<span class="hint">${r.auto === 'total' ? 'bütçeden' : 'süreden'}</span>`).join('') : D.options.map((o, i) => `<input type="text" data-k="compare.rows.${j}.v.${i}" value="${esc((r.v || [])[i] || '')}" aria-label="${esc(r.label)} – ${esc(o.letter)}">`).join('')}<button class="btn ghost sm" type="button" data-rmrow="${j}" aria-label="Satırı sil">✕</button></div>`).join('')}</div>
        <div class="actions"><button class="btn line sm" type="button" id="addrow">${ic('plus', 16)}Satır ekle</button></div>
        ${area('budgetNote', 'Bütçe slaytlarının altındaki not', 2)}`, isOpen('compare')),
      sec('deliver', '9 · Her seçenekte ne alırsınız?', `${onOff('deliver.on')}${inp('deliver.title', 'Başlık')}${[0, 1, 2, 3].map((j) => `<div class="sub">${inp(`deliver.items.${j}.title`, `Kart ${j + 1} başlık`)}${area(`deliver.items.${j}.text`, 'Metin', 2)}</div>`).join('')}`, isOpen('deliver')),
      sec('timeline', '10 · Takvim', `${onOff('timeline.on')}${inp('timeline.title', 'Başlık', 'Seçenek B ile takvim')}
        ${D.timeline.steps.map((s, j) => `<div class="sub"><div class="row2">${inp(`timeline.steps.${j}.when`, 'Zaman', 'Örn. Aralık')}${inp(`timeline.steps.${j}.title`, 'Başlık')}</div>${area(`timeline.steps.${j}.text`, 'Metin', 2)}<div class="actions"><label class="check"><input type="checkbox" data-k="timeline.steps.${j}.hl" ${s.hl ? 'checked' : ''}><span>Vurgulu</span></label><button class="btn ghost sm" type="button" data-rmstep="${j}">Adımı sil</button></div></div>`).join('')}
        <div class="actions"><button class="btn line sm" type="button" id="addstep" ${D.timeline.steps.length >= 6 ? 'disabled' : ''}>${ic('plus', 16)}Adım ekle</button></div>${inp('timeline.note', 'Alt cümle', 'Örn. Ocak’ta başlarsak Haziran’da ilk etki raporunuz elinizde.')}`, isOpen('timeline')),
      sec('closing', '11 · Kapanış', `${onOff('closing.on')}${inp('closing.kicker', 'Üst etiket')}${inp('closing.title', 'Başlık', 'Etkinin sonraki bölümünü birlikte yazalım.')}${inp('closing.question', 'Soru')}${inp('closing.contact', 'İletişim satırı')}${photo('closing.photo')}`, isOpen('closing')),
    ].join('');
    bindForm();
  }

  function refreshTotals() {
    D.options.forEach((o, i) => {
      const sum = (o.lines || []).map(lineAmt).filter((x) => x !== null).reduce((a, b) => a + b, 0);
      const s = $(`[data-sum="${i}"]`), t = $(`[data-tot="${i}"]`);
      if (s) s.textContent = fmtTL(sum) || '–';
      if (t) t.textContent = fmtTL(optTotal(o)) || '–';
    });
  }

  function bindForm() {
    const F = $('#sform');
    F.oninput = (e) => {
      const el = e.target;
      if (!el.dataset.k) return;
      setPath(D, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value);
      if (/\.lines\.|\.total$/.test(el.dataset.k)) refreshTotals();
      if (/\.calc$/.test(el.dataset.k)) { const a = el.nextElementSibling; const c = calcAmt(el.value); if (a) a.placeholder = c !== null ? fmtTL(c) : 'Tutar'; }
      changed();
    };
    F.onchange = (e) => {
      const el = e.target;
      if (el.name === 'srec') { D.options.forEach((o, i) => (o.recommended = i === +el.value)); changed(); drawForm(); return; }
      if (el.dataset.proj !== undefined) return pickProject(+el.dataset.proj, el.value);
      if (el.dataset.up) return busy(null, async () => { const file = el.files[0]; if (!file) return; const r = await upload(file); setPath(D, el.dataset.up, r.url); changed(); drawForm(); toast('Fotoğraf yüklendi.'); });
    };
    F.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.addline) { D.options[+d.addline].lines.push({ name: '', calc: '', amount: '' }); changed(); drawForm(); }
      else if (d.rmline) { const [i, j] = d.rmline.split('.').map(Number); D.options[i].lines.splice(j, 1); changed(); drawForm(); }
      else if (d.rmrow) { D.compare.rows.splice(+d.rmrow, 1); changed(); drawForm(); }
      else if (b.id === 'addrow') { D.compare.rows.push({ label: '', v: ['', '', ''] }); changed(); drawForm(); }
      else if (d.rmstep) { D.timeline.steps.splice(+d.rmstep, 1); changed(); drawForm(); }
      else if (b.id === 'addstep') { D.timeline.steps.push({ when: '', title: '', text: '', hl: false }); changed(); drawForm(); }
      else if (d.clr) { setPath(D, d.clr, ''); changed(); drawForm(); }
      else if (d.pcov) { const p = projectsList.find((x) => x.slug === D.options[+d.pcov].project); if (p?.cover) { D.options[+d.pcov].photo = p.cover; changed(); drawForm(); } }
      else if (d.pick) { setPath(D, d.pick, d.url); changed(); drawForm(); }
      else if (d.gal) busy(b, () => showGallery(d.gal));
    };
  }

  async function showGallery(k) {
    const box = $(`.galbox[data-for="${k}"]`);
    if (box.innerHTML) { box.innerHTML = ''; return; }
    if (!gallery) {
      const { events } = await api('/events');
      const urls = [];
      for (const p of projectsList) if (p.cover) urls.push([p.cover, p.name]);
      for (const ev of events) for (const ph of ev.photos || []) urls.push(['/media/' + ph, ev.title]);
      gallery = urls.filter(([u], i) => urls.findIndex(([x]) => x === u) === i).slice(0, 120);
    }
    box.innerHTML = gallery.length ? `<div class="gal">${gallery.map(([u, t]) => `<button type="button" data-pick="${k}" data-url="${esc(u)}" title="${esc(t)}"><img src="${esc(u)}" alt="${esc(t)}" loading="lazy"></button>`).join('')}</div>` : '<p class="hint">Henüz fotoğraf yok.</p>';
  }

  function pickProject(i, slug) {
    const o = D.options[i];
    o.project = slug;
    const p = projectsList.find((x) => x.slug === slug);
    if (p && (!o.title && !o.bullets || confirm('Başlık, SKA, maddeler ve fotoğraf bu projeden yeniden doldurulsun mu?'))) {
      o.title = p.name + (D.company ? ' × ' + D.company : '');
      o.sdg = p.sdg || '';
      o.bullets = String(p.actions || p.summary || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 4).join('\n');
      if (p.cover) o.photo = p.cover;
    }
    changed(); drawForm();
  }

  drawForm();
  drawPreview();
}

async function viewSunumPdf(id) {
  const { presentation: P } = await api('/presentations/' + id);
  const D = P.data || {};
  const slides = sunumSlides(D);
  document.title = `${D.company || P.title} – Gönül Elçileri sunumu`;
  const miss = [];
  if (!D.company) miss.push('kurum adı');
  if (D.hook?.on !== false && !D.hook?.stat) miss.push('kanca rakamı');
  if (D.listen?.on !== false && !(D.listen?.items || []).some((x) => x.title || x.text)) miss.push('“Sizi dinledik” kartları');
  for (const o of D.options || []) {
    if (!o.title || !String(o.bullets || '').trim()) miss.push(`Seçenek ${o.letter} içeriği`);
    if (optTotal(o) === null) miss.push(`Seçenek ${o.letter} bütçesi`);
  }
  if (D.closing?.on !== false && /\[(e-posta|telefon)\]/.test(D.closing?.contact || '')) miss.push('kapanıştaki iletişim bilgisi');
  app.innerHTML = `<style>@page{size:1440px 810px;margin:0}</style>
   <div class="pdfbar noprint"><a class="btn line sm" href="#sunum/${id}">← Düzenlemeye dön</a><button class="btn sm" type="button" id="pp">PDF olarak kaydet / yazdır</button>
    <span class="hint">Yazdırma penceresinde Hedef: <b>PDF olarak kaydet</b>; Kenar boşlukları: <b>Yok</b>; <b>Arka plan grafikleri</b> açık. ${slides.length} slayt.</span>${miss.length ? `<span class="warn" style="padding:6px 12px">Boş görünenler: ${esc(miss.join(', '))}</span>` : ''}</div>
   <div class="pdfwrap" id="pdfw">${slides.map((s) => `<div class="sfit">${s}</div>`).join('')}</div>`;
  watchFit($('#pdfw'));
  $('#pp').onclick = async () => { await document.fonts.ready; window.print(); };
}

// ---------- iletişim ve alt bilgi ----------
async function viewContact() {
  const { contact: c } = await api('/contact');
  const soc = c.social.length ? c.social : [{ label: '', url: '' }];
  const row = (s, i) => `<div class="bl soc"><input type="text" name="sl${i}" value="${esc(s.label)}" maxlength="80" placeholder="Görünen yazı (örn. Instagram · @hesap)" aria-label="Görünen yazı ${i + 1}"><input type="url" name="su${i}" value="${esc(s.url)}" placeholder="https://…" aria-label="Bağlantı ${i + 1}"><button class="btn ghost sm" type="button" data-rm="${i}" aria-label="Satırı sil">✕</button></div>`;
  shell('iletisim', 'İletişim ve alt bilgi', 'Sitenin en altındaki iletişim bilgileri ve sosyal medya bağlantıları. Kaydedince Türkçe ve İngilizce tüm sayfalarda hemen güncellenir.', `<div class="cols">
   <form class="card" id="cf" novalidate>
    <h2>İletişim</h2>
    <label class="field"><span>Adres / konum</span><input type="text" name="address" value="${esc(c.address)}" maxlength="160" placeholder="Örn. Karamürsel, Kocaeli"></label>
    <div class="row2"><label class="field"><span>E-posta</span><input type="email" name="email" value="${esc(c.email)}" maxlength="120" placeholder="ornek@dernek.org"><small>KVKK sayfasındaki [e-posta adresi] yerine de bu yazılır.</small></label>
     <label class="field"><span>Telefon</span><input type="text" inputmode="tel" name="phone" value="${esc(c.phone)}" maxlength="40" placeholder="0 (262) 000 00 00"></label></div>
    <p class="hint" style="margin:0">Boş bıraktığınız satır sitede görünmez.</p>
    <h2>Sosyal medya</h2>
    <div class="blines" id="socs">${soc.map(row).join('')}</div>
    <div class="actions"><button class="btn line sm" type="button" id="addsoc">${ic('plus', 16)}Bağlantı ekle</button><span class="hint">En fazla 8. Bağlantısı boş olan yazı tıklanamaz görünür.</span></div>
    <h2>Kısa tanıtım ve alt satır</h2>
    <label class="field"><span>Tanıtım cümlesi (Türkçe)</span><textarea name="about_tr" rows="2" maxlength="300">${esc(c.about_tr)}</textarea></label>
    <label class="field"><span>Tanıtım cümlesi (İngilizce)</span><textarea name="about_en" rows="2" maxlength="300">${esc(c.about_en)}</textarea></label>
    <label class="field"><span>Telif satırı</span><input type="text" name="owner" value="${esc(c.owner)}" maxlength="120"><small>Başına © ve yıl kendiliğinden eklenir.</small></label>
    <div class="msg"></div>
    <div class="actions"><button class="btn" type="submit">Kaydet</button><a class="btn line" href="/" target="_blank" rel="noopener">Siteyi aç</a></div>
   </form>
   <div class="card" style="position:sticky;top:20px"><h2>Önizleme</h2><div id="fpv"></div></div></div>`);
  const f = $('#cf');
  const read = () => {
    const d = formData(f);
    const social = $$('.soc', f).map((r) => ({ label: r.children[0].value.trim(), url: r.children[1].value.trim() })).filter((x) => x.label || x.url);
    return { address: d.address, email: d.email, phone: d.phone, about_tr: d.about_tr, about_en: d.about_en, owner: d.owner, social };
  };
  const prev = () => {
    const x = read();
    const L = (t, u) => (u ? `<a href="${esc(u)}" target="_blank" rel="noopener" style="color:#CFE0D7">${esc(t)}</a>` : `<span>${esc(t)}</span>`);
    $('#fpv').innerHTML = `<div style="background:#173B2F;color:#CFE0D7;border-radius:14px;padding:22px;display:flex;flex-direction:column;gap:16px;font-size:14px">
      <div><b style="color:#fff;font:800 18px 'Plus Jakarta Sans',sans-serif">Gönül Elçileri</b><br>${esc(x.about_tr)}</div>
      ${x.address || x.email || x.phone ? `<div style="display:flex;flex-direction:column;gap:4px"><b style="color:#fff">İletişim</b>${[x.address, x.email, x.phone].filter(Boolean).map((v) => `<span>${esc(v)}</span>`).join('')}</div>` : ''}
      ${x.social.some((s) => s.label) ? `<div style="display:flex;flex-direction:column;gap:4px"><b style="color:#fff">Takip edin</b>${x.social.filter((s) => s.label).map((s) => L(s.label, s.url)).join('')}</div>` : ''}
      <div style="border-top:1px solid #2E5A49;padding-top:10px;font-size:12px;color:#9DB8AC">© ${new Date().getFullYear()} ${esc(x.owner)}</div></div>`;
  };
  const renum = () => $$('.soc', f).forEach((r, i) => { r.children[0].name = 'sl' + i; r.children[1].name = 'su' + i; r.children[2].dataset.rm = i; });
  f.oninput = prev;
  f.onclick = (e) => {
    const b = e.target.closest('button[data-rm]');
    if (b) { b.parentElement.remove(); if (!$('.soc', f)) $('#socs').insertAdjacentHTML('beforeend', row({ label: '', url: '' }, 0)); renum(); prev(); }
  };
  $('#addsoc').onclick = () => {
    const n = $$('.soc', f).length;
    if (n >= 8) return toast('En fazla 8 bağlantı eklenebilir.');
    $('#socs').insertAdjacentHTML('beforeend', row({ label: '', url: '' }, n)); $$('.soc input', f).at(-2).focus();
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    busy($('button[type=submit]', f), async () => {
      const x = read();
      const noHttps = x.social.filter((s) => s.url && !/^https?:\/\//i.test(s.url));
      if (noHttps.length) { noHttps.forEach((s) => (s.url = 'https://' + s.url.replace(/^\/+/, ''))); }
      await api('/contact', { method: 'PUT', body: { contact: x } });
      toast('Kaydedildi. Sitenin alt bilgisi güncellendi.'); viewContact();
    });
  };
  prev();
}

// ---------- yedek al / geri yükle ----------
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
// Sıkıştırmasız ZIP (fotoğraflar zaten sıkıştırılmış): her dosya { name, data: Uint8Array }
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  const d = new Date();
  const dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  let off = 0, cdSize = 0;
  for (const f of files) {
    const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
    h.setUint32(14, crc, true); h.setUint32(18, sz, true); h.setUint32(22, sz, true); h.setUint16(26, nm.length, true);
    parts.push(h.buffer, nm, f.data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
    c.setUint32(16, crc, true); c.setUint32(20, sz, true); c.setUint32(24, sz, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(c.buffer, nm);
    off += 30 + nm.length + sz; cdSize += 46 + nm.length;
  }
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, e.buffer], { type: 'application/zip' });
}
// ZIP okuma (bizim sıkıştırmasız ZIP'imiz ya da Windows'un yeniden sıkıştırdığı hali)
async function unzip(file) {
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer), dec = new TextDecoder();
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('Bu dosya geçerli bir ZIP değil.');
  const n = dv.getUint16(e + 10, true), out = new Map();
  let p = dv.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP dosyası bozuk.');
    const method = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    const start = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true);
    let data = buf.subarray(start, start + csz);
    if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else if (method !== 0) throw new Error('Desteklenmeyen sıkıştırma türü.');
    if (!name.endsWith('/')) out.set(name.replace(/^.*?(yedek\.json|medya\/.*)$/, '$1'), data);
  }
  return out;
}
const fmtMB = (b) => (b / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' MB';
const TABLE_TR = { settings: 'Ayarlar', projects: 'Projeler', events: 'Etkinlikler', partners: 'Sponsor ve ortaklar', products: 'Ürünler', forms: 'Gelen formlar', riza_versions: 'Rıza metni sürümleri', presentations: 'Sunumlar', consents: 'Rıza kayıtları', activities: 'Faaliyetler', participations: 'Katılım kayıtları', certificates: 'Sertifikalar', points: 'Puanlar', periods: 'Teşekkür dönemleri', thanks: 'Teşekkürler', awards: 'Ödüller', users: 'Kullanıcılar ve üyeler' };
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }

async function viewYedek() {
  const d = await api('/yedek');
  const mediaBytes = d.media.reduce((a, x) => a + (x.size || 0), 0);
  const used = d.dbBytes || mediaBytes;
  const pct = Math.min(100, Math.round((used / (500 * 1048576)) * 100));
  shell('yedek', 'Yedek', 'Sitedeki tüm verinin (kullanıcılar, etkinlikler, projeler, formlar, sunumlar, fotoğraflar) yedeğini tek dosya olarak indirin ya da bir yedeği geri yükleyin.', `<div class="cols">
   <div class="card"><h2>Yedek indir</h2>
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${d.tables.map((t) => `<div style="background:var(--bg);border-radius:12px;padding:12px"><b style="font:800 22px 'Plus Jakarta Sans',sans-serif">${d.counts[t]}</b><br><span class="hint">${TABLE_TR[t] || t}</span></div>`).join('')}
     <div style="background:var(--bg);border-radius:12px;padding:12px"><b style="font:800 22px 'Plus Jakarta Sans',sans-serif">${d.media.length}</b><br><span class="hint">Fotoğraf · ${fmtMB(mediaBytes)}</span></div></div>
    <div><b>Veritabanı boyutu:</b> ${d.dbBytes ? fmtMB(d.dbBytes) : `yaklaşık ${fmtMB(mediaBytes)}`} <span class="hint">· ücretsiz planda sınır 500 MB (%${pct} dolu)</span>
     <div style="height:8px;border-radius:99px;background:var(--bg);margin-top:6px;overflow:hidden"><div style="height:100%;width:${pct}%;background:${pct > 80 ? 'var(--err)' : 'var(--p)'}"></div></div></div>
    <div class="warn">Yedek dosyası kişisel veri içerir (üye adları, e-postalar, başvuru formları, şifrelerin şifrelenmiş hali). Güvenli bir yerde saklayın, paylaşmayın.</div>
    <div class="actions"><button class="btn" type="button" id="ydl">${ic('download', 18, '#fff')}Yedek indir (ZIP)</button></div>
    <div id="yst" class="hint" aria-live="polite"></div></div>
   <div class="card"><h2>Yedekten geri yükle</h2>
    <p style="margin:0">Bu paneldeki “Yedek indir” ile alınmış bir ZIP dosyasını yükler. <b>Sitedeki mevcut verinin tamamı silinir</b> ve yerine yedektekiler gelir. Bitince yedekteki kullanıcı adı ve şifrenizle yeniden giriş yaparsınız.</p>
    <label class="field"><span>Yedek dosyası (ZIP)</span><input type="file" id="yfile" accept=".zip,application/zip"></label>
    <div id="ysum"></div></div></div>`);

  $('#ydl').onclick = () => busy($('#ydl'), async () => {
    const st = (t) => ($('#yst').textContent = t);
    const tables = {};
    for (const t of d.tables) {
      tables[t] = [];
      let off = 0;
      while (off !== null) { st(`${TABLE_TR[t] || t} alınıyor…`); const r = await api(`/yedek/tablo/${t}?offset=${off}`); tables[t].push(...r.rows); off = r.next; }
    }
    const files = [];
    let done = 0;
    await pool(d.media, 4, async (m) => {
      const r = await fetch('/media/' + m.id, { credentials: 'same-origin' });
      if (!r.ok) throw new Error(`Fotoğraf alınamadı: ${m.id}`);
      files.push({ name: 'medya/' + m.id, data: new Uint8Array(await r.arrayBuffer()) });
      st(`Fotoğraflar alınıyor… ${++done} / ${d.media.length}`);
    });
    const meta = { format: 'gonul-elcileri-yedek', version: 1, created_at: new Date().toISOString(), created_by: S.user.name, site: location.host, schema: d.schema, counts: d.counts, media: d.media, tables };
    const enc = new TextEncoder();
    files.unshift(
      { name: 'yedek.json', data: enc.encode(JSON.stringify(meta)) },
      { name: 'OKUBENI.txt', data: enc.encode(`Gönül Elçileri site yedeği\nAlınma: ${new Date().toLocaleString('tr-TR')} · ${S.user.name} · ${location.host}\n\nyedek.json: tüm tablolar (kullanıcılar, etkinlikler, projeler, formlar, sunumlar, ayarlar...)\nmedya/: yüklenen fotoğraflar\n\nGeri yüklemek için: Yönetim paneli > Yedek > Yedekten geri yükle.\nBu dosya kişisel veri içerir; güvenli saklayın ve paylaşmayın.\n`) },
    );
    st('Dosya hazırlanıyor…');
    const blob = zipStore(files);
    const p2 = (n) => String(n).padStart(2, '0'), t = new Date();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gonul-elcileri-yedek-${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}-${p2(t.getHours())}${p2(t.getMinutes())}.zip`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    st(`Hazır: ${a.download} (${fmtMB(blob.size)}) indirildi.`);
    toast('Yedek indirildi.');
  });

  $('#yfile').onchange = (e) => busy(null, async () => {
    const file = e.target.files[0];
    $('#ysum').innerHTML = '';
    if (!file) return;
    const z = await unzip(file);
    const raw = z.get('yedek.json');
    if (!raw) throw new Error('Bu ZIP bir Gönül Elçileri yedeği değil (yedek.json yok).');
    const Y = JSON.parse(new TextDecoder().decode(raw));
    if (Y.format !== 'gonul-elcileri-yedek') throw new Error('Bu dosya bir Gönül Elçileri yedeği değil.');
    const missing = (Y.media || []).filter((m) => !z.has('medya/' + m.id)).length;
    $('#ysum').innerHTML = `<div class="card" style="background:var(--bg);gap:10px"><b>${esc(file.name)}</b>
      <span class="hint">${esc(new Date(Y.created_at).toLocaleString('tr-TR'))} · ${esc(Y.created_by || '')} · ${esc(Y.site || '')}</span>
      <ul style="margin:0;padding-left:18px">${Object.keys(Y.tables).map((t) => `<li>${TABLE_TR[t] || esc(t)}: ${Y.tables[t].length}</li>`).join('')}<li>Fotoğraf: ${(Y.media || []).length}${missing ? ` <b style="color:var(--err)">(${missing} tanesi dosyada yok)</b>` : ''}</li></ul>
      <label class="field"><span>Onaylamak için <b>GERİ YÜKLE</b> yazın</span><input type="text" id="yok" autocomplete="off"></label>
      <div class="actions"><button class="btn danger" type="button" id="ygo" disabled>Mevcut veriyi sil ve geri yükle</button></div>
      <div id="yst2" class="hint" aria-live="polite"></div></div>`;
    $('#yok').oninput = (ev) => ($('#ygo').disabled = ev.target.value.trim().toLocaleUpperCase('tr-TR') !== 'GERİ YÜKLE');
    $('#ygo').onclick = () => busy($('#ygo'), async () => {
      if (!confirm('Sitedeki mevcut verinin tamamı silinip yedektekiyle değiştirilecek. Bu geri alınamaz. Devam edilsin mi?')) return;
      const st = (t) => ($('#yst2').textContent = t);
      const order = Object.keys(Y.tables).filter((t) => t !== 'users');
      const sendTable = async (t) => {
        const rows = Y.tables[t] || [];
        let chunk = [], size = 0, first = true;
        const flush = async () => { await api('/yedek/geri/tablo', { method: 'POST', body: { confirm: 'GERİ YÜKLE', table: t, rows: chunk, first } }); first = false; chunk = []; size = 0; };
        for (const r of rows) { const l = JSON.stringify(r).length; if (chunk.length && (size + l > 700000 || chunk.length >= 200)) await flush(); chunk.push(r); size += l; }
        if (chunk.length || first) await flush();
      };
      for (const t of order) { st(`${TABLE_TR[t] || t} yükleniyor…`); await sendTable(t); }
      await api('/yedek/geri/medya-temizle', { method: 'POST', body: { confirm: 'GERİ YÜKLE' } });
      let done = 0;
      const media = (Y.media || []).filter((m) => z.has('medya/' + m.id));
      await pool(media, 3, async (m) => {
        const r = await fetch('/api/yedek/geri/medya/' + m.id, { method: 'PUT', credentials: 'same-origin', body: z.get('medya/' + m.id), headers: { 'x-panel': '1', 'x-confirm': 'GERI-YUKLE', 'content-type': m.mime || 'application/octet-stream', 'x-owner': String(m.owner ?? ''), 'x-created': m.created_at || '' } });
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Fotoğraf yüklenemedi: ${m.id}`);
        st(`Fotoğraflar yükleniyor… ${++done} / ${media.length}`);
      });
      st('Kullanıcılar yükleniyor…');
      if (Y.tables.users) await sendTable('users');
      alert('Geri yükleme tamamlandı. Şimdi yedekteki kullanıcı adınız ve şifrenizle yeniden giriş yapın.');
      S.user = null; location.hash = ''; boot();
    });
  });
}

window.GE = { $, $$, esc, api, toast, can, isStaff, S, ic, d8, ago, busy, formData, shell, logout, authShell, showErr, boot, route, ROLE_NAME, app, md, upload };
// Üye ekranları (uye.js) da yüklendikten sonra başla
document.addEventListener('DOMContentLoaded', boot);
}
