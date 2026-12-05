// Gönül Elçileri yönetim paneli — üye sistemi ekranları
// (profil ve karne, faaliyet kaydı, değişen QR ile yoklama, sertifikalar, teşekkür, üye yönetimi, takdir, raporlar)
{
'use strict';
const G = window.GE;
const { $, $$, esc, api, toast, can, S, ic, d8, ago, busy, formData, shell, authShell, showErr, boot, app } = G;

const STATUS = { kayitli: ['Kayıtlı', 'b-pub'], yedek: ['Yedek listede', 'b-pend'], geldi: ['Geldi', 'b-pub'], gelmedi: ['Gelmedi', 'b-off'], iptal: ['İptal', 'b-draft'] };
const ROLE = { gonullu: 'Gönüllü', lider: 'Ekip lideri', sorumlu: 'Sorumlu' };
const KIND = { katilim: 'Katılım', basari: 'Başarı', tesekkur: 'Teşekkür', saat: 'Gönüllülük saati' };
const MSTAT = { aktif: 'Aktif', mezun: 'Mezun', pasif: 'Pasif' };
const ASTAT = { acik: ['Açık', 'b-pub'], tamamlandi: ['Tamamlandı', 'b-draft'] };
const bdg = (map, k) => (map[k] ? `<span class="badge ${map[k][1]}">${map[k][0]}</span>` : '');
const dt = (s) => (s ? `${d8(s.slice(0, 10))}, ${s.slice(11, 16)}` : '–');
const hrs = (h) => (h === null || h === undefined || h === '' ? '–' : `${String(Math.round(h * 10) / 10).replace('.', ',')} sa`);
const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toLocaleUpperCase('tr-TR')).join('');
const verifyUrl = (code) => `${location.origin}/dogrula/${code}`;
const todayTR = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const copy = async (text, msg = 'Kopyalandı.') => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { prompt('Kopyalayın:', text); } };
const empty = (t) => `<div class="empty">${t}</div>`;
const stat = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
const linkedIn = (c) => {
  const d = new Date(c.issued_on + 'T12:00:00');
  const q = new URLSearchParams({ startTask: 'CERTIFICATION_NAME', name: c.title, organizationName: 'Gönül Elçileri', issueYear: d.getFullYear(), issueMonth: d.getMonth() + 1, certUrl: verifyUrl(c.code), certId: c.code });
  return 'https://www.linkedin.com/profile/add?' + q;
};
function downloadCSV(name, rows) {
  const csv = '﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// Kişi seçici (ada göre arama)
function picker(el, { multi = true, self = false, placeholder = 'Ad yazarak arayın…', onChange } = {}) {
  const sel = new Map();
  el.innerHTML = `<div class="pk"><div class="pk-sel"></div><input type="search" placeholder="${placeholder}" aria-label="Kişi ara" autocomplete="off"><div class="pk-res" role="listbox"></div></div>`;
  const inp = $('input', el), res = $('.pk-res', el), box = $('.pk-sel', el);
  const draw = () => { box.innerHTML = [...sel.values()].map((p) => `<span class="chip">${esc(p.name)}<button type="button" data-x="${p.id}" aria-label="${esc(p.name)} listeden çıkar">✕</button></span>`).join(''); onChange && onChange([...sel.values()]); };
  let t;
  inp.oninput = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      const q = inp.value.trim();
      if (q.length < 2) { res.innerHTML = ''; return; }
      const { items } = await api(`/uye-ara?q=${encodeURIComponent(q)}${self ? '&ben=1' : ''}`);
      res.innerHTML = items.map((p) => `<button type="button" role="option" data-id="${p.id}" data-name="${esc(p.name)}">${esc(p.name)}${p.login ? ` <small>${esc(p.login)}</small>` : ''}</button>`).join('') || '<span class="hint">Bulunamadı</span>';
    }, 250);
  };
  res.onclick = (e) => { const b = e.target.closest('button[data-id]'); if (!b) return; if (!multi) sel.clear(); sel.set(+b.dataset.id, { id: +b.dataset.id, name: b.dataset.name }); inp.value = ''; res.innerHTML = ''; draw(); inp.focus(); };
  box.onclick = (e) => { const b = e.target.closest('[data-x]'); if (b) { sel.delete(+b.dataset.x); draw(); } };
  return { get: () => [...sel.values()], set: (list) => { sel.clear(); list.forEach((p) => sel.set(p.id, p)); draw(); }, clear: () => { sel.clear(); draw(); } };
}

// ================= ÜYENİN KENDİ EKRANLARI =================

async function viewDavet(token) {
  let info;
  try { info = await api('/davet/' + token); } catch (e) {
    authShell('Davet bağlantısı', esc(e.message), `<a class="btn" href="/panel">Giriş sayfasına git</a>`);
    return;
  }
  const f = authShell(`Hoş geldin, ${esc(info.name.split(' ')[0])}`, 'Gönül Elçileri üye hesabın hazır. Kendine bir şifre belirle; sonra profilini, katıldığın faaliyetleri ve sertifikalarını buradan görebilirsin.', `
    <div class="field"><span class="lbl">Kullanıcı adın</span><b>${esc(info.login)}</b><small>Girişte bunu kullanacaksın.</small></div>
    <label class="field"><span>Yeni şifre</span><input type="password" name="password" autocomplete="new-password" minlength="8" required><small>En az 8 karakter.</small></label>
    <label class="field"><span>Şifre (tekrar)</span><input type="password" name="password2" autocomplete="new-password" required></label>
    <button class="btn" type="submit">Şifremi belirle ve giriş yap</button>`);
  $('input[name=password]', f).focus();
  f.onsubmit = (e) => {
    e.preventDefault();
    const d = formData(f);
    if (d.password !== d.password2) return showErr(f, 'İki şifre aynı değil.');
    busy($('button', f), async () => {
      try { await api('/davet', { method: 'POST', body: { token, password: d.password } }); history.replaceState(null, '', '/panel#profil'); boot(); }
      catch (er) { showErr(f, er.message); }
    });
  };
}

async function viewProfil() {
  const d = await api('/ben');
  const st = d.stats, me = d.me, p = me.profile;
  const skills = [...new Set([...d.skills, ...p.skills])];
  const pending = d.participations.filter((x) => x.status === 'geldi' && !x.approved).length;
  shell('profil', 'Profilim ve karnem', 'Katıldığın faaliyetler, onaylı gönüllülük saatlerin, rozetlerin ve teşekkürlerin.', `
  <div class="cols"><div style="display:flex;flex-direction:column;gap:20px;min-width:0">
   <div class="card prof"><div class="avatar">${esc(initials(me.name))}</div><div style="min-width:0"><h2>${esc(me.name)}</h2>
     <p class="hint" style="margin:4px 0 0">${[p.school, p.department].filter(Boolean).map(esc).join(' · ') || 'Okul ve bölüm bilgini yandan ekleyebilirsin.'}</p>
     <p class="hint" style="margin:2px 0 0">${esc(MSTAT[me.member_status] || '')} üye · ${d8(me.created_at)} tarihinden beri</p></div></div>
   <div class="stats">${stat(hrs(st.hours).replace(' sa', ''), 'onaylı saat')}${stat(st.attended, 'faaliyet')}${stat(st.projects, 'proje')}${stat(st.points, 'puan')}${stat(st.thanks, 'teşekkür')}</div>
   ${st.pending_hours ? `<p class="hint" style="margin:-8px 0 0">${hrs(st.pending_hours)} daha, faaliyet sorumlusu onaylayınca karnene eklenecek.</p>` : ''}
   <div class="card"><h2>Rozetlerim</h2>${st.badges.length ? `<div class="badges">${st.badges.map((b) => `<div class="bdg">${ic(b.key === 'odul' ? 'star' : 'award', 22, 'var(--a)')}<div><b>${esc(b.name)}</b><small>${esc(b.note)}</small></div></div>`).join('')}</div>` : empty('İlk faaliyetine katıldığında rozetlerin burada görünecek.')}</div>
   <div class="card"><h2>Karnem</h2>${d.participations.length ? `<div class="scroll"><table class="stack"><thead><tr><th>TARİH</th><th>FAALİYET</th><th>ROL</th><th>DURUM</th><th>SAAT</th></tr></thead><tbody>
     ${d.participations.map((x) => `<tr><td>${dt(x.starts_at)}</td><td><b>${esc(x.title)}</b>${x.project_name ? `<br><small class="hint">${esc(x.project_name)}</small>` : ''}</td><td>${esc(ROLE[x.role] || x.role)}</td><td>${bdg(STATUS, x.status)}</td><td>${x.status === 'geldi' ? `${hrs(x.hours)}${x.approved ? '' : '<br><small class="hint">onay bekliyor</small>'}` : '–'}</td></tr>`).join('')}
     </tbody></table></div>${pending ? `<p class="hint" style="margin:0">Onay bekleyen ${pending} katılım, faaliyet tamamlanınca karnene işlenir.</p>` : ''}` : empty('Henüz bir faaliyete katılmadın. <a href="#faaliyetlerim">Yaklaşan faaliyetlere göz at</a>.')}</div>
   <div class="card"><h2>Aldığım teşekkürler</h2>${d.thanks.length ? d.thanks.map((t) => `<blockquote class="thx">“${esc(t.message)}”<small>${esc(t.period)} · bir gönüllü arkadaşın</small></blockquote>`).join('') : empty('Gönüllü arkadaşlarının teşekkürleri burada görünecek.')}</div>
   ${d.points.length ? `<div class="card"><h2>Puan geçmişim</h2><ul class="plist">${d.points.map((x) => `<li><b class="${x.amount < 0 ? 'neg' : ''}">${x.amount > 0 ? '+' : ''}${x.amount}</b><span>${esc(x.reason)}</span><small class="hint">${d8(x.created_at)}</small></li>`).join('')}</ul></div>` : ''}
  </div>
  <form class="card" id="pf" novalidate style="position:sticky;top:20px"><h2>Profil bilgilerim</h2>
   <label class="field"><span>Okul</span><input type="text" name="school" value="${esc(p.school)}" maxlength="120"></label>
   <label class="field"><span>Bölüm</span><input type="text" name="department" value="${esc(p.department)}" maxlength="120"></label>
   <label class="field"><span>Şehir</span><input type="text" name="city" value="${esc(p.city)}" maxlength="60"></label>
   <label class="field"><span>Telefon</span><input type="text" inputmode="tel" name="phone" value="${esc(me.phone || '')}" maxlength="30"><small>Sadece yöneticiler görür.</small></label>
   <label class="field"><span>Kısaca ben</span><textarea name="bio" rows="3" maxlength="600">${esc(p.bio)}</textarea></label>
   <fieldset class="field"><legend>Yeteneklerim</legend><div class="chips">${skills.map((s) => `<label class="cb"><input type="checkbox" name="sk" value="${esc(s)}" ${p.skills.includes(s) ? 'checked' : ''}><span>${esc(s)}</span></label>`).join('')}</div>
    <input type="text" name="skill_new" placeholder="Listede yoksa yaz, virgülle ayır" maxlength="120"><small>Proje sorumluları ekip kurarken bu bilgiye bakar.</small></fieldset>
   <div class="actions"><button class="btn" type="submit">Kaydet</button></div></form></div>`);
  const f = $('#pf');
  f.onsubmit = (e) => {
    e.preventDefault();
    busy($('button[type=submit]', f), async () => {
      const sk = [...$$('input[name=sk]:checked', f).map((x) => x.value), ...f.skill_new.value.split(',').map((x) => x.trim()).filter(Boolean)];
      await api('/ben', { method: 'PUT', body: { phone: f.phone.value, profile: { school: f.school.value, department: f.department.value, city: f.city.value, bio: f.bio.value, skills: [...new Set(sk)] } } });
      toast('Profilin kaydedildi.'); viewProfil();
    });
  };
}

async function viewFaaliyetlerim() {
  const d = await api('/ben/faaliyetler');
  const card = (a) => {
    const full = a.capacity && a.taken >= a.capacity;
    const my = a.my_status && a.my_status !== 'iptal' ? a.my_status : null;
    return `<div class="card act"><div class="when"><b>${a.starts_at.slice(8, 10)}</b><span>${d8(a.starts_at.slice(0, 10)).split(' ')[1]}</span></div>
      <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><h3>${esc(a.title)}</h3>
      <span class="hint">${dt(a.starts_at)}${a.place ? ' · ' + esc(a.place) : ''}${a.project_name ? ' · ' + esc(a.project_name) : ''}</span>
      ${a.description ? `<p style="margin:4px 0 0">${esc(a.description)}</p>` : ''}
      <span class="hint">${a.capacity ? `${a.taken} / ${a.capacity} kişi` : `${a.taken} kişi kayıtlı`}${a.hours ? ` · ${hrs(a.hours)}` : ''}</span></div>
      <div class="actions" style="flex-direction:column;align-items:flex-end">${my ? bdg(STATUS, my) : ''}
      ${my ? `<button class="btn ghost sm" type="button" data-cancel="${a.id}">Kaydımı iptal et</button>` : a.self_signup ? `<button class="btn sm" type="button" data-join="${a.id}">${full ? 'Yedek listeye yazıl' : 'Katılacağım'}</button>` : '<span class="hint">Sorumlu listeye ekler</span>'}</div></div>`;
  };
  shell('faaliyetlerim', 'Faaliyetler', 'Yaklaşan faaliyetlere kaydol. Faaliyet günü sorumlunun ekranındaki QR kodu telefonunla okutarak yoklamanı verirsin.', `
   ${d.managed.length ? `<div class="card"><h2>Sorumlu olduğum faaliyetler</h2><ul class="plist">${d.managed.map((a) => `<li><a href="#faaliyet/${a.id}"><b>${esc(a.title)}</b></a><span class="hint">${dt(a.starts_at)}</span><a class="btn line sm" href="#faaliyet/${a.id}/qr">${ic('qr', 16)} QR yoklama</a></li>`).join('')}</ul></div>` : ''}
   <div class="card" style="gap:14px"><h2>Yaklaşan faaliyetler</h2>${d.upcoming.length ? d.upcoming.map(card).join('') : empty('Şu an kayıt açık bir faaliyet yok.')}</div>
   <p class="hint">Katıldığın faaliyetlerin tamamı <a href="#profil">karnende</a>.</p>`);
  $$('[data-join]').forEach((b) => (b.onclick = () => busy(b, async () => { const r = await api('/faaliyet-kayit/' + b.dataset.join, { method: 'POST', body: {} }); toast(r.status === 'yedek' ? 'Yedek listeye yazıldın; yer açılırsa kaydın kesinleşir.' : 'Kaydın alındı.'); viewFaaliyetlerim(); })));
  $$('[data-cancel]').forEach((b) => (b.onclick = () => busy(b, async () => { if (!confirm('Kaydını iptal etmek istediğine emin misin?')) return; await api('/faaliyet-kayit/' + b.dataset.cancel, { method: 'DELETE' }); toast('Kaydın iptal edildi.'); viewFaaliyetlerim(); })));
}

async function viewYoklama(a, t) {
  shell('faaliyetlerim', 'Yoklama', '', `<div class="card yk" id="yk"><p>Yoklaman alınıyor…</p></div>`);
  try {
    const r = await api('/yoklama', { method: 'POST', body: { a, t } });
    history.replaceState(null, '', '#faaliyetlerim');
    $('#yk').innerHTML = `<div class="okbig">✓</div><h2>${r.already ? 'Yoklaman zaten alınmış' : 'Yoklaman alındı'}</h2><p style="margin:0">${esc(r.title)}</p>
      ${r.walkin ? '<p class="hint" style="margin:0">Faaliyet listesinde yoktun; sorumlu onaylayınca karnene işlenecek.</p>' : ''}<a class="btn" href="#faaliyetlerim">Faaliyetlerim</a>`;
  } catch (e) {
    $('#yk').innerHTML = `<div class="okbig bad">!</div><h2>Yoklama alınamadı</h2><p style="margin:0">${esc(e.message)}</p><a class="btn line" href="#faaliyetlerim">Faaliyetlerim</a>`;
  }
}

async function viewSertifikalarim() {
  const d = await api('/ben');
  shell('sertifikalarim', 'Sertifikalarım', 'Görüntüle, PDF olarak indir, LinkedIn profiline ekle ya da doğrulama bağlantısını paylaş.', d.certificates.length ? `<div class="grid">${d.certificates.map((c) => `
   <div class="card certc ${c.revoked_at ? 'rev' : ''}">${ic('award', 28, c.revoked_at ? '#9AA8A1' : 'var(--a)')}<h3>${esc(c.title)}</h3>
    <span class="hint">${esc(KIND[c.kind] || c.kind)}${c.project_name ? ' · ' + esc(c.project_name) : ''}${c.hours ? ' · ' + hrs(c.hours) : ''}<br>${d8(c.issued_on)} · ${esc(c.code)}</span>
    ${c.revoked_at ? '<span class="badge b-off">Geri alındı</span>' : `<div class="actions"><a class="btn sm" href="#sertifika/${c.code}">Görüntüle / PDF</a><a class="btn line sm" href="${esc(linkedIn(c))}" target="_blank" rel="noopener">LinkedIn'e ekle</a><button class="btn ghost sm" type="button" data-copy="${c.code}">Doğrulama bağlantısı</button></div>`}</div>`).join('')}</div>`
    : empty('Henüz sertifikan yok. Projelerde görev aldıkça yönetim sertifikalarını buraya ekler.'));
  $$('[data-copy]').forEach((b) => (b.onclick = () => copy(verifyUrl(b.dataset.copy), 'Doğrulama bağlantısı kopyalandı.')));
}

async function viewSertifika(code) {
  const { certificate: c, template: T } = await api('/sertifika/' + code);
  const qr = window.qrcode(0, 'M');
  qr.addData(verifyUrl(c.code)); qr.make();
  const line = [c.project_name && `“${c.project_name}” projesinde`, c.hours && `${String(c.hours).replace('.', ',')} saat`, 'gönüllü olarak görev aldığı için'].filter(Boolean).join(' ');
  const text = c.description || (c.kind === 'tesekkur' ? `${c.project_name ? `“${c.project_name}” projesine ` : ''}verdiği değerli katkılar için teşekkür ederiz.` : `${line} bu sertifikayı almaya hak kazanmıştır.`);
  const back = can('takdir') && location.hash.includes('?y') ? '#sertifikalar/liste' : '#sertifikalarim';
  document.title = `${c.name} – ${c.title}`;
  app.innerHTML = `<style>@page{size:A4 landscape;margin:0}</style>
   <div class="pdfbar noprint"><a class="btn line sm" href="${back}">← Geri</a><button class="btn sm" type="button" id="cp">PDF olarak kaydet / yazdır</button>
    ${c.revoked_at ? '' : `<a class="btn line sm" href="${esc(linkedIn(c))}" target="_blank" rel="noopener">LinkedIn'e ekle</a><button class="btn ghost sm" type="button" id="cl">Doğrulama bağlantısını kopyala</button>`}
    <span class="hint">Yazdırma penceresinde Hedef: <b>PDF olarak kaydet</b>, <b>Arka plan grafikleri</b> açık.</span></div>
   <div class="pdfwrap" id="cw"><div class="cfit"><div class="cert${c.revoked_at ? ' revoked' : ''}">
    <div class="cframe"><div class="ctop"><span class="cdot">♥</span><div><b>${esc(T.org)}</b>${T.subtitle ? `<small>${esc(T.subtitle)}</small>` : ''}</div></div>
     <div class="ckind">${esc((KIND[c.kind] || 'Katılım').toLocaleUpperCase('tr-TR'))} SERTİFİKASI</div>
     <div class="cname">${esc(c.name)}</div>
     <div class="ctitle">${esc(c.title)}</div>
     <p class="cmsg">${esc(text)}</p>
     <div class="cbottom"><div class="cdate"><b>${d8(c.issued_on)}</b><small>Tarih</small></div>
      <div class="csign">${(T.signers || []).map((s) => `<div><span class="cline"></span><b>${esc(s.name)}</b><small>${esc(s.title)}</small></div>`).join('')}</div>
      <div class="cqr">${qr.createSvgTag({ cellSize: 3, margin: 0, scalable: true })}<small>${esc(c.code)}<br>${esc(location.host)}/dogrula</small></div></div>
     ${T.footer ? `<div class="cfoot">${esc(T.footer)}</div>` : ''}${c.revoked_at ? '<div class="cvoid">GERİ ALINDI</div>' : ''}</div></div></div></div>`;
  const fit = () => { const w = $('.cfit'); if (!w) return; const s = Math.min(1, w.clientWidth / 1123); w.style.height = 794 * s + 'px'; $('.cert').style.transform = `scale(${s})`; };
  fit(); window.onresize = fit;
  $('#cp').onclick = async () => { await document.fonts.ready; window.print(); };
  if ($('#cl')) $('#cl').onclick = () => copy(verifyUrl(c.code), 'Doğrulama bağlantısı kopyalandı.');
}

async function viewTesekkur() {
  const d = await api('/tesekkur');
  if (!d.period) {
    shell('tesekkur', 'Teşekkür et', '', empty('Şu an açık bir teşekkür dönemi yok. Yönetim yeni dönemi açtığında, birlikte çalıştığın gönüllülere buradan teşekkür edebileceksin.'));
    return;
  }
  const P = d.period;
  shell('tesekkur', 'Teşekkür et', `${esc(P.title)} dönemi · ${d8(P.starts_at)} – ${d8(P.ends_at)}`, `<div class="cols">
   <form class="card" id="tf" novalidate><h2>Bir gönüllü arkadaşına teşekkür et</h2>
    <p style="margin:0">Bu dönemde <b>${d.left}</b> teşekkür hakkın kaldı. Neden teşekkür ettiğini yaz; teşekkürün yönetim tarafından da görülür ve “Ayın Gönüllüsü” seçiminde dikkate alınır.</p>
    ${d.left ? `<div class="field"><span class="lbl">Kime?</span><div id="tp"></div></div>
     <label class="field"><span>Neden teşekkür ediyorsun?</span><textarea name="message" rows="4" maxlength="300" placeholder="Örn. Atölyede çocuklarla çok sabırlıydı, herkesin işini kolaylaştırdı."></textarea><small>En az bir cümle. Arkadaşın mesajı görür ama kimden geldiğini görmez.</small></label>
     <div class="actions"><button class="btn" type="submit">Teşekkürü gönder</button></div>` : '<div class="empty">Bu dönemdeki teşekkür hakkını kullandın. Teşekkürler!</div>'}</form>
   <div class="card"><h2>Bu dönem teşekkür ettiklerin</h2>${d.given.length ? d.given.map((g) => `<blockquote class="thx"><b>${esc(g.to_name)}</b><br>“${esc(g.message)}”</blockquote>`).join('') : empty('Henüz kimseye teşekkür etmedin.')}</div></div>`);
  if (!d.left) return;
  const pk = picker($('#tp'), { multi: false });
  $('#tf').onsubmit = (e) => {
    e.preventDefault();
    busy($('button[type=submit]', e.target), async () => {
      const who = pk.get()[0];
      if (!who) throw new Error('Teşekkür edeceğin kişiyi seç.');
      await api('/tesekkur', { method: 'POST', body: { to: who.id, message: e.target.message.value } });
      toast(`${who.name} için teşekkürün iletildi.`); viewTesekkur();
    });
  };
}

// ================= ÜYE YÖNETİMİ =================

const UF = { q: '', durum: '', yetenek: '', etiket: '', sayfa: 1 };
async function viewUyeler() {
  const qs = new URLSearchParams(Object.entries(UF).filter(([, v]) => v)).toString();
  const d = await api('/uyeler?' + qs);
  const pages = Math.ceil(d.total / d.per);
  shell('uyeler', 'Üyeler', `${d.counts.all} kişi · ${d.counts.aktif} aktif · ${d.counts.mezun} mezun · ${d.counts.bekleyen} kişi hesabını henüz etkinleştirmedi`, `
   <div id="imp"></div>
   <div class="card"><form class="filters" id="ff">
     <input type="search" name="q" value="${esc(UF.q)}" placeholder="Ad, e-posta, okul…" aria-label="Üye ara">
     <select name="durum" aria-label="Durum"><option value="">Tüm durumlar</option>${Object.entries(MSTAT).map(([k, v]) => `<option value="${k}" ${UF.durum === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
     <select name="yetenek" aria-label="Yetenek"><option value="">Tüm yetenekler</option>${d.skills.map((s) => `<option ${UF.yetenek === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
     ${d.tags.length ? `<select name="etiket" aria-label="Etiket"><option value="">Tüm etiketler</option>${d.tags.map((s) => `<option ${UF.etiket === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>` : ''}
     <button class="btn sm" type="submit">Süz</button></form>
    <p class="hint" style="margin:0">${d.total} sonuç</p>
    ${d.items.length ? `<div class="scroll"><table class="stack"><thead><tr><th>AD SOYAD</th><th>DURUM</th><th>YETENEKLER</th><th>SAAT</th><th>FAALİYET</th><th>PUAN</th><th>SON GİRİŞ</th></tr></thead><tbody>
     ${d.items.map((u) => `<tr class="click" data-id="${u.id}" tabindex="0"><td><b>${esc(u.name)}</b><br><small class="hint">${esc(u.login)}</small>${u.tags.length ? `<div class="tags">${u.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</td>
      <td>${esc(MSTAT[u.member_status] || u.member_status)}${u.activated ? '' : `<br><span class="badge b-pend">${u.invite_pending ? 'Davet bekliyor' : 'Etkinleştirmedi'}</span>`}</td>
      <td>${u.skills.slice(0, 3).map(esc).join(', ')}${u.skills.length > 3 ? '…' : ''}</td><td>${hrs(u.stats.hours)}</td><td>${u.stats.attended}</td><td>${u.stats.points}</td><td>${u.last_login ? ago(u.last_login) : '–'}</td></tr>`).join('')}
    </tbody></table></div>` : empty('Bu süzgece uyan üye yok.')}
    ${pages > 1 ? `<div class="actions">${UF.sayfa > 1 ? '<button class="btn line sm" type="button" id="pp">← Önceki</button>' : ''}<span class="hint">Sayfa ${UF.sayfa} / ${pages}</span>${UF.sayfa < pages ? '<button class="btn line sm" type="button" id="pn">Sonraki →</button>' : ''}</div>` : ''}</div>`,
  `<button class="btn" type="button" id="uimp">${ic('plus', 18, '#fff')}Toplu üye ekle</button>`);
  $('#ff').onsubmit = (e) => { e.preventDefault(); Object.assign(UF, formData(e.target), { sayfa: 1 }); viewUyeler(); };
  $$('#ff select').forEach((s) => (s.onchange = () => $('#ff').requestSubmit()));
  if ($('#pp')) $('#pp').onclick = () => { UF.sayfa--; viewUyeler(); };
  if ($('#pn')) $('#pn').onclick = () => { UF.sayfa++; viewUyeler(); };
  $$('tr.click').forEach((tr) => { const go = () => (location.hash = 'uye/' + tr.dataset.id); tr.onclick = go; tr.onkeydown = (e) => e.key === 'Enter' && go(); });
  $('#uimp').onclick = () => importPanel($('#imp'));
}

// CSV (Excel'den "CSV UTF-8" olarak kaydedilmiş) okuma
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = [';', '\t', ','].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
function mapRows(rows) {
  const norm = (s) => s.toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü]/g, '');
  const H = rows[0].map(norm);
  const find = (...keys) => H.findIndex((h) => keys.some((k) => h === k || h.startsWith(k)));
  const col = { full: find('adsoyad', 'adısoyadı', 'isimsoyisim', 'isim'), first: H.findIndex((h) => h === 'ad' || h === 'adı'), last: find('soyad', 'soyadı', 'soyisim'),
    email: find('eposta', 'email', 'mail', 'epostaadresi'), phone: find('telefon', 'tel', 'gsm', 'cep'), school: find('okul', 'üniversite', 'universite'), department: find('bölüm', 'bolum'),
    skills: find('yetenek'), tags: find('etiket', 'görev', 'gorev'), status: find('durum') };
  if (col.full < 0 && col.first < 0) throw new Error('İlk satırda "Ad Soyad" (ya da "Ad" ve "Soyad") başlığı bulunamadı.');
  const g = (r, i) => (i >= 0 ? String(r[i] ?? '').trim() : '');
  return rows.slice(1).map((r) => ({
    name: col.full >= 0 ? g(r, col.full) : `${g(r, col.first)} ${g(r, col.last)}`.trim(), email: g(r, col.email), phone: g(r, col.phone), school: g(r, col.school),
    department: g(r, col.department), skills: g(r, col.skills), tags: g(r, col.tags), status: g(r, col.status).toLocaleLowerCase('tr-TR'),
  }));
}
function importPanel(box) {
  box.innerHTML = `<div class="card"><h2>Toplu üye ekle</h2>
   <ol style="margin:0;padding-left:20px"><li>Excel'de ilk satır başlık olsun: <b>Ad Soyad</b>, <b>E-posta</b>, Telefon, Okul, Bölüm, Yetenekler, Etiketler (zorunlu olan sadece Ad Soyad).</li>
   <li><b>Dosya → Farklı Kaydet → CSV UTF-8</b> seçip kaydedin ve aşağıdan yükleyin. Ya da hücreleri kopyalayıp kutuya yapıştırın.</li>
   <li>Her üye için kişisel bir <b>davet bağlantısı</b> oluşur. Bağlantıyı açan üye kendi şifresini belirler.</li></ol>
   <label class="field"><span>CSV dosyası</span><input type="file" id="ifile" accept=".csv,.txt,text/csv"></label>
   <label class="field"><span>ya da buraya yapıştırın</span><textarea id="itext" rows="5" placeholder="Ad Soyad;E-posta;Telefon&#10;Ayşe Yılmaz;ayse@ornek.com;0555..."></textarea></label>
   <div id="iprev"></div><div class="actions"><button class="btn line sm" type="button" id="iread">Önizle</button><button class="btn ghost sm" type="button" id="iclose">Kapat</button></div></div>`;
  box.scrollIntoView({ behavior: 'smooth' });
  let rows = [];
  $('#iclose').onclick = () => (box.innerHTML = '');
  $('#ifile').onchange = async (e) => { const f = e.target.files[0]; if (f) { $('#itext').value = await f.text(); $('#iread').click(); } };
  $('#iread').onclick = () => {
    try { rows = mapRows(parseCSV($('#itext').value)).filter((r) => r.name || r.email); } catch (e) { toast(e.message, true); return; }
    $('#iprev').innerHTML = rows.length ? `<p style="margin:0"><b>${rows.length}</b> satır okundu. İlk satırlar:</p><div class="scroll"><table class="stack"><thead><tr><th>AD SOYAD</th><th>E-POSTA</th><th>OKUL / BÖLÜM</th><th>YETENEKLER</th></tr></thead><tbody>${rows.slice(0, 5).map((r) => `<tr><td>${esc(r.name) || '<span class="badge b-off">boş</span>'}</td><td>${esc(r.email)}</td><td>${esc([r.school, r.department].filter(Boolean).join(' / '))}</td><td>${esc(r.skills)}</td></tr>`).join('')}</tbody></table></div>
      <label class="check"><input type="checkbox" id="imail" checked> Davet bağlantılarını e-postası olanlara sistem e-postasıyla da gönder</label>
      <div class="actions"><button class="btn" type="button" id="igo">${rows.length} üyeyi ekle</button></div>` : empty('Okunacak satır bulunamadı.');
    if ($('#igo')) $('#igo').onclick = () => busy($('#igo'), async () => {
      const r = await api('/uyeler/ice-aktar', { method: 'POST', body: { rows, send_email: $('#imail').checked } });
      $('#iprev').innerHTML = `<div class="ok" role="status"><b>${r.created.length}</b> üye eklendi${r.skipped.length ? `, <b>${r.skipped.length}</b> satır atlandı` : ''}.${r.mailed ? ` <b>${r.mailed}</b> davet e-postası gönderim sırasına alındı.` : ''}</div>
        ${r.skipped.length ? `<details><summary>Atlanan satırlar</summary><ul>${r.skipped.map((s) => `<li>Satır ${s.row + 1}${s.name ? ` (${esc(s.name)})` : ''}: ${esc(s.reason)}</li>`).join('')}</ul></details>` : ''}
        ${r.created.length ? `<p style="margin:0">Davet bağlantıları <b>30 gün</b> geçerli. Listeyi indirip e-posta ya da WhatsApp ile gönderebilirsiniz.</p><div class="actions"><button class="btn" type="button" id="idl">Davet listesini indir (CSV)</button></div>` : ''}`;
      if ($('#idl')) $('#idl').onclick = () => downloadCSV(`davet-baglantilari-${todayTR()}.csv`, [['Ad Soyad', 'Kullanıcı adı', 'E-posta', 'Davet bağlantısı'], ...r.created.map((c) => [c.name, c.login, c.email, c.invite_url])]);
      toast('Üyeler eklendi.');
    });
  };
}

async function viewUye(id) {
  const d = await api('/uyeler/' + id);
  const u = d.member, st = d.stats, p = u.profile;
  shell('uyeler', esc(u.name), `${esc(u.login)}${u.email && u.email !== u.login ? ' · ' + esc(u.email) : ''}`, `<div class="cols"><div style="display:flex;flex-direction:column;gap:20px;min-width:0">
   <div class="stats">${stat(hrs(st.hours).replace(' sa', ''), 'onaylı saat')}${stat(st.attended, 'faaliyet')}${stat(st.absent, 'gelmedi')}${stat(st.points, 'puan')}${stat(st.thanks, 'teşekkür')}</div>
   <div class="card"><h2>Profil</h2><dl class="dl"><dt>Okul / bölüm</dt><dd>${esc([p.school, p.department].filter(Boolean).join(' · ') || '–')}</dd><dt>Şehir</dt><dd>${esc(p.city || '–')}</dd><dt>Telefon</dt><dd>${esc(u.phone || '–')}</dd>
    <dt>Yetenekler</dt><dd>${p.skills.map(esc).join(', ') || '–'}</dd><dt>Hakkında</dt><dd>${esc(p.bio || '–')}</dd><dt>Rozetler</dt><dd>${st.badges.map((b) => esc(b.name)).join(', ') || '–'}</dd><dt>Son giriş</dt><dd>${u.last_login ? ago(u.last_login) : 'hiç'}</dd></dl></div>
   <div class="card"><h2>Karne</h2>${d.participations.length ? `<div class="scroll"><table class="stack"><thead><tr><th>TARİH</th><th>FAALİYET</th><th>ROL</th><th>DURUM</th><th>SAAT</th></tr></thead><tbody>${d.participations.map((x) => `<tr class="click" data-href="#faaliyet/${x.activity_id}"><td>${dt(x.starts_at)}</td><td><b>${esc(x.title)}</b>${x.project_name ? `<br><small class="hint">${esc(x.project_name)}</small>` : ''}</td><td>${esc(ROLE[x.role] || x.role)}</td><td>${bdg(STATUS, x.status)}</td><td>${x.status === 'geldi' ? hrs(x.hours ?? x.ah) : '–'}</td></tr>`).join('')}</tbody></table></div>` : empty('Henüz faaliyet kaydı yok.')}</div>
   <div class="card"><h2>Sertifikalar</h2>${d.certificates.length ? `<ul class="plist">${d.certificates.map((c) => `<li><a href="#sertifika/${c.code}?y"><b>${esc(c.title)}</b></a><span class="hint">${d8(c.issued_on)} · ${esc(c.code)}</span>${c.revoked_at ? '<span class="badge b-off">Geri alındı</span>' : ''}</li>`).join('')}</ul>` : empty('Sertifika yok.')}</div>
   <div class="card"><h2>Puanlar ve teşekkürler</h2>${d.points.length ? `<ul class="plist">${d.points.map((x) => `<li><b class="${x.amount < 0 ? 'neg' : ''}">${x.amount > 0 ? '+' : ''}${x.amount}</b><span>${esc(x.reason)}</span><small class="hint">${d8(x.created_at)} · ${esc(x.given_by || '')}</small></li>`).join('')}</ul>` : '<p class="hint" style="margin:0">Puan yok.</p>'}
    ${d.thanks.map((t) => `<blockquote class="thx${t.hidden ? ' hid' : ''}">“${esc(t.message)}”<small>${esc(t.from_name)} · ${d8(t.created_at)}${t.hidden ? ' · gizlendi' : ''}</small></blockquote>`).join('')}</div>
  </div><div style="display:flex;flex-direction:column;gap:20px">
   <form class="card" id="uf" novalidate><h2>Bilgiler</h2>
    <label class="field"><span>Ad soyad</span><input type="text" name="name" value="${esc(u.name)}" maxlength="80" required></label>
    <label class="field"><span>E-posta</span><input type="email" name="email" value="${esc(u.email || '')}" maxlength="120"></label>
    <label class="field"><span>Telefon</span><input type="text" name="phone" value="${esc(u.phone || '')}" maxlength="30"></label>
    <label class="field"><span>Durum</span><select name="member_status">${Object.entries(MSTAT).map(([k, v]) => `<option value="${k}" ${u.member_status === k ? 'selected' : ''}>${v}</option>`).join('')}</select><small>Mezunların karnesi ve sertifikaları korunur.</small></label>
    <div class="actions"><button class="btn" type="submit">Kaydet</button></div></form>
   <div class="card"><h2>${u.activated ? 'Şifre sıfırlama' : 'Davet'}</h2><p style="margin:0">${u.activated ? 'Üye şifresini unuttuysa bir bağlantı oluşturup gönderin; bağlantıyla yeni şifre belirler.' : u.invite_pending ? 'Davet gönderildi, üye henüz hesabını etkinleştirmedi.' : 'Üye hesabını henüz etkinleştirmedi.'}</p>
    ${u.email || /@/.test(u.login) ? `<label class="check"><input type="checkbox" id="uinvm" checked> Bağlantıyı ${esc(u.email || u.login)} adresine e-postayla da gönder</label>` : ''}
    <div class="actions"><button class="btn line sm" type="button" id="uinv">${u.activated ? 'Sıfırlama bağlantısı oluştur' : 'Yeni davet bağlantısı oluştur'}</button></div><div id="uinvr"></div></div>
   ${can('takdir') ? `<form class="card" id="upf" novalidate><h2>Puan ver</h2><div class="row2"><label class="field"><span>Puan</span><input type="number" name="amount" value="10" step="1"></label><label class="field"><span>Gerekçe</span><input type="text" name="reason" maxlength="200" placeholder="Örn. Atölye hazırlığına destek"></label></div><div class="actions"><button class="btn line sm" type="submit">Puanı ver</button><a class="btn ghost sm" href="#sertifikalar/ver/${u.id}">Sertifika ver</a></div></form>` : ''}
  </div></div>`, `<a class="btn line" href="#uyeler">Tüm üyeler</a>`);
  $$('tr[data-href]').forEach((tr) => (tr.onclick = () => (location.hash = tr.dataset.href)));
  $('#uf').onsubmit = (e) => { e.preventDefault(); busy($('button', e.target), async () => { await api('/uyeler/' + id, { method: 'PUT', body: formData(e.target) }); toast('Kaydedildi.'); viewUye(id); }); };
  $('#uinv').onclick = () => busy($('#uinv'), async () => {
    const r = await api(`/uyeler/${id}/davet`, { method: 'POST', body: { send_email: !!$('#uinvm')?.checked } });
    const msg = `Merhaba ${u.name.split(' ')[0]}, Gönül Elçileri üye hesabın için şifreni bu bağlantıdan belirleyebilirsin: ${r.invite_url}`;
    $('#uinvr').innerHTML = `${r.mailed ? '<div class="ok" role="status">E-posta gönderim sırasına alındı.</div>' : ''}<label class="field"><span>Bağlantı (${r.days} gün geçerli)</span><input type="text" readonly value="${esc(r.invite_url)}"></label>
      <div class="actions"><button class="btn sm" type="button" id="ucp">Kopyala</button><a class="btn line sm" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">WhatsApp ile gönder</a>${u.email ? `<a class="btn ghost sm" href="mailto:${esc(u.email)}?subject=${encodeURIComponent('Gönül Elçileri üye hesabın')}&body=${encodeURIComponent(msg)}">E-posta ile gönder</a>` : ''}</div>`;
    $('#ucp').onclick = () => copy(r.invite_url);
  });
  if ($('#upf')) $('#upf').onsubmit = (e) => { e.preventDefault(); busy($('button', e.target), async () => { const f = formData(e.target); await api('/puanlar', { method: 'POST', body: { user_ids: [id], amount: f.amount, reason: f.reason } }); toast('Puan verildi.'); viewUye(id); }); };
}

// ================= FAALİYET VE YOKLAMA =================

let FTAB = 'yaklasan';
async function viewFaaliyetler() {
  const d = await api('/faaliyetler');
  const nowS = new Date(Date.now() + 3 * 3600e3 - 6 * 3600e3).toISOString().slice(0, 16);
  const list = d.items.filter((a) => (FTAB === 'yaklasan' ? a.status === 'acik' && (a.ends_at || a.starts_at) >= nowS : !(a.status === 'acik' && (a.ends_at || a.starts_at) >= nowS)));
  if (FTAB === 'yaklasan') list.reverse();
  shell('faaliyetler', 'Faaliyet ve yoklama', 'Faaliyet açın, listeyi oluşturun; faaliyet günü QR ekranıyla yoklama alın, sonunda tamamlayıp saatleri onaylayın.', `
   <div class="tabs" role="group"><button type="button" data-t="yaklasan" aria-pressed="${FTAB === 'yaklasan'}">Yaklaşan ve süren</button><button type="button" data-t="gecmis" aria-pressed="${FTAB === 'gecmis'}">Geçmiş</button></div>
   <div class="card">${list.length ? `<div class="scroll"><table class="stack"><thead><tr><th>TARİH</th><th>FAALİYET</th><th>KİŞİ</th><th>GELEN</th><th>DURUM</th><th></th></tr></thead><tbody>${list.map((a) => `
    <tr class="click" data-id="${a.id}" tabindex="0"><td>${dt(a.starts_at)}</td><td><b>${esc(a.title)}</b><br><small class="hint">${esc([a.project_name, a.place].filter(Boolean).join(' · '))}</small></td>
     <td>${a.taken}${a.capacity ? ` / ${a.capacity}` : ''}${a.waiting ? `<br><small class="hint">+${a.waiting} yedek</small>` : ''}</td><td>${a.came}</td><td>${bdg(ASTAT, a.status)}</td>
     <td>${a.status === 'acik' ? `<a class="btn line sm" href="#faaliyet/${a.id}/qr">${ic('qr', 16)} QR</a>` : ''}</td></tr>`).join('')}</tbody></table></div>` : empty(FTAB === 'yaklasan' ? 'Yaklaşan faaliyet yok.' : 'Geçmiş faaliyet yok.')}</div>`,
  d.canCreate ? `<a class="btn" href="#faaliyet/yeni">${ic('plus', 18, '#fff')}Yeni faaliyet</a>` : '');
  $$('[data-t]').forEach((b) => (b.onclick = () => { FTAB = b.dataset.t; viewFaaliyetler(); }));
  $$('tr.click').forEach((tr) => { const go = (e) => { if (e.target.closest('a')) return; location.hash = 'faaliyet/' + tr.dataset.id; }; tr.onclick = go; tr.onkeydown = (e) => e.key === 'Enter' && go(e); });
}

function activityForm(a, projects) {
  const v = (k) => esc(a[k] ?? '');
  return `<label class="field"><span>Faaliyet adı</span><input type="text" name="title" value="${v('title')}" maxlength="140" required placeholder="Örn. Kitap okuma atölyesi – 2. oturum"></label>
   <label class="field"><span>Proje</span><select name="project"><option value="">— Projesiz —</option>${Object.entries(projects).map(([k, n]) => `<option value="${esc(k)}" ${a.project === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
   <div class="row2"><label class="field"><span>Başlangıç</span><input type="datetime-local" name="starts_at" value="${v('starts_at')}" required></label><label class="field"><span>Bitiş</span><input type="datetime-local" name="ends_at" value="${v('ends_at')}"></label></div>
   <label class="field"><span>Yer</span><input type="text" name="place" value="${v('place')}" maxlength="160"></label>
   <div class="row2"><label class="field"><span>Kontenjan</span><input type="number" name="capacity" min="0" value="${v('capacity')}" placeholder="Sınırsız"><small>Dolunca yeni kayıtlar yedek listeye düşer.</small></label>
    <label class="field"><span>Gönüllülük saati</span><input type="number" name="hours" min="0" max="24" step="0.5" value="${a.hours ?? 2}"><small>Katılana yazılacak saat; kişi bazında değiştirilebilir.</small></label></div>
   <label class="field"><span>Açıklama</span><textarea name="description" rows="3" maxlength="1000">${v('description')}</textarea></label>
   <div class="field"><span class="lbl">Sorumlular</span><div id="resp"></div><small>Sorumlular bu faaliyetin listesini ve QR yoklamasını yönetebilir.</small></div>
   <label class="cb"><input type="checkbox" name="self_signup" ${a.self_signup !== false ? 'checked' : ''}><span>Üyeler kendileri kaydolabilsin</span></label>
   <label class="cb"><input type="checkbox" name="walkin" ${a.walkin !== false ? 'checked' : ''}><span>Listede olmayan ama gelen üye QR ile yoklama verebilsin (sorumlu sonra kontrol eder)</span></label>`;
}

async function viewFaaliyet(id) {
  const isNew = id === 'yeni';
  const d = isNew ? { activity: { hours: 2, self_signup: true, walkin: true, responsible: [] }, roster: [], projects: (await api('/faaliyetler')).projects, canEdit: true } : await api('/faaliyetler/' + id);
  const a = d.activity, done = a.status === 'tamamlandi';
  const came = d.roster.filter((r) => r.status === 'geldi');
  const rosterRows = d.roster.map((r) => `<tr data-uid="${r.user_id}"><td><a href="${can('uyeler') ? '#uye/' + r.user_id : '#'}"><b>${esc(r.name)}</b></a>${r.skills.length ? `<br><small class="hint">${r.skills.slice(0, 3).map(esc).join(', ')}</small>` : ''}${r.note ? `<br><small class="hint">${esc(r.note)}</small>` : ''}</td>
    <td><select data-f="role" aria-label="Rol">${Object.entries(ROLE).map(([k, v2]) => `<option value="${k}" ${r.role === k ? 'selected' : ''}>${v2}</option>`).join('')}</select></td>
    <td><select data-f="status" aria-label="Durum">${Object.entries(STATUS).map(([k, v2]) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${v2[0]}</option>`).join('')}</select>${r.checkin_method ? `<br><small class="hint">${r.checkin_method === 'qr' ? 'QR' : 'elle'} · ${r.checkin_at ? r.checkin_at.slice(11, 16) : ''}</small>` : ''}</td>
    <td><input type="number" data-f="hours" min="0" max="24" step="0.5" value="${r.hours ?? ''}" placeholder="${a.hours}" aria-label="Saat" style="width:80px" ${r.status !== 'geldi' ? 'disabled' : ''}></td>
    <td>${r.status !== 'geldi' ? `<button class="btn ghost sm" type="button" data-rm="${r.user_id}" aria-label="${esc(r.name)} listeden çıkar">✕</button>` : ''}</td></tr>`).join('');
  shell('faaliyetler', isNew ? 'Yeni faaliyet' : esc(a.title), isNew ? '' : `${dt(a.starts_at)}${a.place ? ' · ' + esc(a.place) : ''} ${bdg(ASTAT, a.status)}`, `<div class="cols">
   <div style="display:flex;flex-direction:column;gap:20px;min-width:0">${isNew ? '' : `
    <div class="stats">${stat(d.roster.filter((r) => ['kayitli', 'geldi'].includes(r.status)).length + (a.capacity ? ' / ' + a.capacity : ''), 'listede')}${stat(came.length, 'geldi')}${stat(d.roster.filter((r) => r.status === 'yedek').length, 'yedek')}${stat(d.roster.filter((r) => r.status === 'gelmedi').length, 'gelmedi')}</div>
    <div class="card"><h2>Liste ve yoklama</h2>
     ${done ? '<p class="hint" style="margin:0">Faaliyet tamamlandı; saatler üyelerin karnesine işlendi.</p>' : `<div class="actions"><a class="btn" href="#faaliyet/${a.id}/qr">${ic('qr', 18, '#fff')} QR yoklama ekranını aç</a></div>`}
     ${d.roster.length ? `<div class="scroll"><table class="stack roster"><thead><tr><th>KİŞİ</th><th>ROL</th><th>DURUM</th><th>SAAT</th><th></th></tr></thead><tbody>${rosterRows}</tbody></table></div>` : empty('Listede henüz kimse yok.')}
     ${done && !d.canEdit ? '' : `<div class="field"><span class="lbl">Listeye kişi ekle</span><div id="addp"></div><div class="actions"><select id="addrole" aria-label="Rol">${Object.entries(ROLE).map(([k, v2]) => `<option value="${k}">${v2}</option>`).join('')}</select><button class="btn line sm" type="button" id="addbtn">Listeye ekle</button></div></div>`}</div>
    <div class="card"><h2>Faaliyet sonu</h2>
     ${done ? `<p style="margin:0">Bu faaliyet tamamlandı.</p>${d.canEdit ? '<div class="actions"><button class="btn line sm" type="button" id="reopen">Yeniden aç</button></div>' : ''}`
      : `<p style="margin:0">Faaliyet bitince tamamlayın: listede olup gelmeyenler “gelmedi” sayılır, gelenlerin saatleri onaylanıp karnelerine işlenir.</p><div class="actions"><button class="btn" type="button" id="finish">Faaliyeti tamamla</button></div>`}
     ${can('takdir') && came.length ? `<hr><form id="fpt" class="row2" novalidate><label class="field"><span>Gelenlere puan</span><input type="number" name="amount" value="10"></label><label class="field"><span>Gerekçe</span><input type="text" name="reason" value="${esc(a.title)} katılımı" maxlength="200"></label></form>
      <div class="actions"><button class="btn line sm" type="button" id="givept">${came.length} kişiye puan ver</button><button class="btn line sm" type="button" id="givecert">${came.length} kişiye sertifika ver</button></div>` : ''}</div>`}
   </div>
   <form class="card" id="af" novalidate style="position:sticky;top:20px"><h2>${isNew ? 'Faaliyet bilgileri' : 'Bilgiler'}</h2>${activityForm(a, d.projects)}
    ${d.canEdit ? `<div class="actions"><button class="btn" type="submit">${isNew ? 'Faaliyeti oluştur' : 'Kaydet'}</button>${!isNew && !came.length ? '<button class="btn danger sm" type="button" id="adel">Sil</button>' : ''}</div>` : '<p class="hint" style="margin:0">Bilgileri yalnızca faaliyet yöneticileri değiştirebilir.</p>'}</form></div>`,
  `<a class="btn line" href="${can('faaliyet') ? '#faaliyetler' : '#faaliyetlerim'}">Tüm faaliyetler</a>`);
  const rp = picker($('#resp'), { self: true });
  rp.set(a.responsible_names || []);
  if (!d.canEdit) $$('#af input,#af select,#af textarea,#af button').forEach((x) => (x.disabled = true));
  $('#af').onsubmit = (e) => {
    e.preventDefault();
    busy($('button[type=submit]', e.target), async () => {
      const f = formData(e.target);
      const body = { ...f, self_signup: e.target.self_signup.checked, walkin: e.target.walkin.checked, responsible: rp.get().map((p) => p.id) };
      if (isNew) { const r = await api('/faaliyetler', { method: 'POST', body }); toast('Faaliyet oluşturuldu.'); location.hash = 'faaliyet/' + r.id; }
      else { await api('/faaliyetler/' + id, { method: 'PUT', body }); toast('Kaydedildi.'); viewFaaliyet(id); }
    });
  };
  if (isNew) return;
  if ($('#adel')) $('#adel').onclick = () => busy($('#adel'), async () => { if (!confirm('Faaliyet silinsin mi?')) return; await api('/faaliyetler/' + id, { method: 'DELETE' }); toast('Silindi.'); location.hash = 'faaliyetler'; });
  $$('.roster [data-f]').forEach((el) => (el.onchange = () => busy(null, async () => {
    const uid = el.closest('tr').dataset.uid;
    await api(`/faaliyetler/${id}/liste/${uid}`, { method: 'PUT', body: { [el.dataset.f]: el.value } });
    if (el.dataset.f === 'status') viewFaaliyet(id); else toast('Kaydedildi.');
  })));
  $$('[data-rm]').forEach((b) => (b.onclick = () => busy(b, async () => { await api(`/faaliyetler/${id}/liste/${b.dataset.rm}`, { method: 'DELETE' }); viewFaaliyet(id); })));
  if ($('#addp')) {
    const ap = picker($('#addp'), { self: true });
    $('#addbtn').onclick = () => busy($('#addbtn'), async () => {
      const list = ap.get();
      if (!list.length) throw new Error('Eklenecek kişileri seçin.');
      await api(`/faaliyetler/${id}/liste`, { method: 'POST', body: { user_ids: list.map((p) => p.id), role: $('#addrole').value } });
      toast(`${list.length} kişi listeye eklendi.`); viewFaaliyet(id);
    });
  }
  if ($('#finish')) $('#finish').onclick = () => busy($('#finish'), async () => {
    const waiting = d.roster.filter((r) => r.status === 'kayitli').length;
    if (!confirm(`Faaliyet tamamlanacak.${waiting ? ` Yoklama vermemiş ${waiting} kişi “gelmedi” olarak işaretlenecek.` : ''} ${came.length} kişinin saatleri onaylanıp karnelerine işlenecek. Devam edilsin mi?`)) return;
    await api(`/faaliyetler/${id}/tamamla`, { method: 'POST', body: {} }); toast('Faaliyet tamamlandı.'); viewFaaliyet(id);
  });
  if ($('#reopen')) $('#reopen').onclick = () => busy($('#reopen'), async () => { await api(`/faaliyetler/${id}/yeniden-ac`, { method: 'POST', body: {} }); viewFaaliyet(id); });
  if ($('#givept')) $('#givept').onclick = () => busy($('#givept'), async () => {
    const f = formData($('#fpt'));
    if (!confirm(`${came.length} kişiye ${f.amount} puan verilsin mi?`)) return;
    await api('/puanlar', { method: 'POST', body: { user_ids: came.map((r) => r.user_id), amount: f.amount, reason: f.reason, activity_id: a.id } });
    toast('Puanlar verildi.');
  });
  if ($('#givecert')) $('#givecert').onclick = () => { S.certPrefill = { users: came.map((r) => ({ id: r.user_id, name: r.name })), title: '', project: a.project || '' }; location.hash = 'sertifikalar/ver'; };
}

// Değişen QR ekranı: kod 10 saniyede bir yenilenir, ekran görüntüsüyle başkasına yoklama verdirmek işe yaramaz
async function viewQR(id) {
  const { activity: a } = await api('/faaliyetler/' + id);
  app.innerHTML = `<div class="qrs"><div class="qrbar noprint"><a class="btn line sm" href="#faaliyet/${id}">← Faaliyete dön</a><b>${esc(a.title)}</b><span class="hint">${dt(a.starts_at)}</span></div>
   <div class="qrmain"><div class="qrbox"><div id="qimg" role="img" aria-label="Yoklama QR kodu"></div><div class="qprog"><i id="qp"></i></div>
     <p>Telefon kameranızla okutun. <b>Kod her 10 saniyede değişir.</b><br><small>Gönüllünün panelde giriş yapmış olması gerekir.</small></p></div>
    <div class="qside"><div class="qcount"><b id="qc">0</b><span id="ql">kişi geldi</span></div><h3>Son gelenler</h3><ul id="qr"></ul></div></div></div>`;
  let last = '', alive = true, timer, deadline = Date.now(), lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
  const bar = setInterval(() => { const p = $('#qp'); if (p) p.style.width = Math.max(0, Math.min(100, ((deadline - Date.now()) / 10000) * 100)) + '%'; }, 200);
  S.leave = () => { alive = false; clearTimeout(timer); clearInterval(bar); try { lock?.release(); } catch {} };
  const tick = async () => {
    if (!alive) return;
    try {
      const r = await api(`/faaliyetler/${id}/qr`);
      if (r.token !== last) {
        last = r.token;
        const qr = window.qrcode(0, 'M'); qr.addData(location.origin + r.path); qr.make();
        $('#qimg').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
      }
      deadline = Date.now() + r.next_in * 1000;
      $('#qc').textContent = r.came;
      $('#ql').textContent = `kişi geldi${r.listed ? ` · listede ${r.listed}` : ''}`;
      $('#qr').innerHTML = r.recent.map((x) => `<li><b>${esc(x.name)}</b><small>${x.checkin_at ? x.checkin_at.slice(11, 16) : ''}${x.note ? ' · listede yoktu' : ''}</small></li>`).join('') || '<li class="hint">Henüz kimse okutmadı.</li>';
    } catch (e) { $('#qimg').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
    timer = setTimeout(tick, Math.max(800, Math.min(2000, deadline - Date.now() + 150)));
  };
  tick();
}

// ================= SERTİFİKALAR =================

async function viewSertifikalar(sub, uid) {
  const tab = sub || 'ver';
  const [{ items, projects }, { template: T }] = await Promise.all([api('/sertifikalar'), api('/sertifika-ayar')]);
  const tabs = `<div class="tabs" role="group">${[['ver', 'Sertifika ver'], ['liste', `Verilenler (${items.length})`], ['ayar', 'Sertifika görünümü']].map(([k, v]) => `<button type="button" data-t="${k}" aria-pressed="${tab === k}">${v}</button>`).join('')}</div>`;
  let html = '';
  if (tab === 'ver') html = `<div class="cols"><form class="card" id="cf" novalidate><h2>Sertifika bilgileri</h2>
    <label class="field"><span>Sertifika başlığı</span><input type="text" name="title" maxlength="140" required placeholder="Örn. Bir Kalem Bir Tebessüm 2026 Gönüllüsü" value="${esc(S.certPrefill?.title || '')}"></label>
    <div class="row2"><label class="field"><span>Türü</span><select name="kind">${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
     <label class="field"><span>Tarih</span><input type="date" name="issued_on" value="${todayTR()}"></label></div>
    <label class="field"><span>Proje</span><select name="project"><option value="">— Projesiz —</option>${Object.entries(projects).map(([k, n]) => `<option value="${esc(k)}" ${S.certPrefill?.project === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <div class="row2"><label class="field"><span>Sertifikada saat</span><select name="hours_mode"><option value="yok">Saat yazılmasın</option><option value="proje">Projedeki onaylı saati</option><option value="toplam">Toplam onaylı saati</option><option value="sabit">Herkese aynı saat</option></select></label>
     <label class="field" id="hfix" hidden><span>Saat</span><input type="number" name="hours" min="0" step="0.5"></label></div>
    <label class="field"><span>Metin (isteğe bağlı)</span><textarea name="description" rows="3" maxlength="400" placeholder="Boş bırakılırsa proje ve saate göre kendiliğinden yazılır."></textarea></label>
    <div class="field"><span class="lbl">Kimlere?</span><div id="cp"></div></div>
    <div class="actions"><button class="btn" type="submit">Sertifikaları ver</button></div><div id="cres"></div></form>
   <div class="card"><h2>Adaylardan seç</h2><p class="hint" style="margin:0">Onaylı gönüllülük saatine göre listeler.</p>
    <div class="row2"><label class="field"><span>Proje</span><select id="cap"><option value="">Tüm projeler</option>${Object.entries(projects).map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('')}</select></label><label class="field"><span>En az saat</span><input type="number" id="cah" value="0" min="0"></label></div>
    <div class="actions"><button class="btn line sm" type="button" id="cal">Listele</button></div><div id="calist"></div></div></div>`;
  if (tab === 'liste') html = `<div class="card"><input type="search" id="cq" placeholder="Ad, başlık ya da kod ara…" aria-label="Sertifika ara">
    ${items.length ? `<div class="scroll"><table class="stack"><thead><tr><th>KOD</th><th>KİŞİ</th><th>SERTİFİKA</th><th>TARİH</th><th></th></tr></thead><tbody>${items.map((c) => `<tr data-s="${esc((c.name + ' ' + c.title + ' ' + c.code).toLocaleLowerCase('tr-TR'))}"><td><code>${esc(c.code)}</code></td><td>${esc(c.name)}</td><td>${esc(c.title)}<br><small class="hint">${esc(KIND[c.kind] || '')}${c.project_name ? ' · ' + esc(c.project_name) : ''}${c.hours ? ' · ' + hrs(c.hours) : ''}</small></td><td>${d8(c.issued_on)}${c.revoked_at ? '<br><span class="badge b-off">Geri alındı</span>' : ''}</td>
     <td><div class="actions" style="justify-content:flex-end"><a class="btn line sm" href="#sertifika/${c.code}?y">Görüntüle</a>${c.revoked_at ? `<button class="btn ghost sm" type="button" data-un="${c.id}">Geçerli yap</button>` : `<button class="btn ghost sm" type="button" data-rv="${c.id}" style="color:var(--err)">Geri al</button>`}</div></td></tr>`).join('')}</tbody></table></div>` : empty('Henüz sertifika verilmedi.')}</div>`;
  if (tab === 'ayar') html = `<form class="card" id="tf" novalidate style="max-width:720px"><h2>Sertifika görünümü</h2>
    <label class="field"><span>Kurum adı</span><input type="text" name="org" value="${esc(T.org)}" maxlength="80"></label>
    <label class="field"><span>Alt satır</span><input type="text" name="subtitle" value="${esc(T.subtitle || '')}" maxlength="160"></label>
    ${[0, 1, 2].map((i) => `<div class="row2"><label class="field"><span>İmza ${i + 1} – ad soyad</span><input type="text" name="sn${i}" value="${esc(T.signers?.[i]?.name || '')}" maxlength="80"></label><label class="field"><span>Unvan</span><input type="text" name="st${i}" value="${esc(T.signers?.[i]?.title || '')}" maxlength="80" placeholder="Örn. Proje Koordinatörü"></label></div>`).join('')}
    <label class="field"><span>Alt not</span><input type="text" name="footer" value="${esc(T.footer || '')}" maxlength="200"></label>
    <div class="actions"><button class="btn" type="submit">Kaydet</button></div></form>`;
  shell('sertifikalar', 'Sertifikalar', 'Sertifikaları yönetim verir. Her sertifikada QR kodlu doğrulama bağlantısı bulunur.', tabs + html);
  $$('[data-t]').forEach((b) => (b.onclick = () => (location.hash = 'sertifikalar/' + b.dataset.t)));
  if (tab === 'ver') {
    const cp = picker($('#cp'));
    if (S.certPrefill?.users) cp.set(S.certPrefill.users);
    if (uid) { const u = await api('/uyeler/' + uid); cp.set([{ id: u.member.id, name: u.member.name }]); }
    S.certPrefill = null;
    const f = $('#cf');
    f.hours_mode.onchange = () => ($('#hfix').hidden = f.hours_mode.value !== 'sabit');
    $('#cal').onclick = () => busy($('#cal'), async () => {
      const r = await api(`/sertifikalar/adaylar?proje=${encodeURIComponent($('#cap').value)}&saat=${$('#cah').value || 0}`);
      $('#calist').innerHTML = r.items.length ? `<ul class="plist">${r.items.map((x) => `<li><label class="cb"><input type="checkbox" value="${x.id}" data-name="${esc(x.name)}"><span><b>${esc(x.name)}</b></span></label><span class="hint">${hrs(x.hours)} · ${x.n} faaliyet</span></li>`).join('')}</ul><div class="actions"><button class="btn line sm" type="button" id="caadd">Seçilenleri ekle</button><button class="btn ghost sm" type="button" id="caall">Tümünü seç</button></div>` : empty('Bu ölçüte uyan kimse yok.');
      if ($('#caall')) $('#caall').onclick = () => $$('#calist input').forEach((x) => (x.checked = true));
      if ($('#caadd')) $('#caadd').onclick = () => { cp.set([...cp.get(), ...$$('#calist input:checked').map((x) => ({ id: +x.value, name: x.dataset.name }))]); toast('Listeye eklendi.'); };
    });
    f.onsubmit = (e) => {
      e.preventDefault();
      busy($('button[type=submit]', f), async () => {
        const people = cp.get();
        if (!people.length) throw new Error('Sertifika verilecek kişileri seçin.');
        if (!confirm(`${people.length} kişiye “${f.title.value}” sertifikası verilecek. Devam edilsin mi?`)) return;
        const r = await api('/sertifikalar', { method: 'POST', body: { ...formData(f), user_ids: people.map((p) => p.id) } });
        cp.clear();
        $('#cres').innerHTML = `<div class="ok" role="status"><b>${r.issued.length}</b> sertifika verildi. Üyeler “Sertifikalarım” sayfasında görebilir.</div><ul class="plist">${r.issued.map((c) => `<li><a href="#sertifika/${c.code}?y">${esc(c.name)}</a><code>${esc(c.code)}</code></li>`).join('')}</ul>`;
      });
    };
  }
  if (tab === 'liste') {
    $('#cq').oninput = (e) => { const q = e.target.value.toLocaleLowerCase('tr-TR'); $$('tr[data-s]').forEach((tr) => (tr.hidden = q && !tr.dataset.s.includes(q))); };
    $$('[data-rv]').forEach((b) => (b.onclick = () => busy(b, async () => { const reason = prompt('Geri alma gerekçesi (doğrulama sayfasında “geri alındı” görünecek):'); if (reason === null) return; await api(`/sertifikalar/${b.dataset.rv}/iptal`, { method: 'POST', body: { reason } }); viewSertifikalar('liste'); })));
    $$('[data-un]').forEach((b) => (b.onclick = () => busy(b, async () => { await api(`/sertifikalar/${b.dataset.un}/geri-al`, { method: 'POST', body: {} }); viewSertifikalar('liste'); })));
  }
  if (tab === 'ayar') $('#tf').onsubmit = (e) => {
    e.preventDefault();
    busy($('button', e.target), async () => {
      const f = formData(e.target);
      await api('/sertifika-ayar', { method: 'PUT', body: { org: f.org, subtitle: f.subtitle, footer: f.footer, signers: [0, 1, 2].map((i) => ({ name: f['sn' + i], title: f['st' + i] })) } });
      toast('Kaydedildi.');
    });
  };
}

// ================= PUAN VE TAKDİR =================

async function viewTakdir(sub, pid) {
  if (sub === 'donem' && pid) return viewDonem(pid);
  const tab = sub || 'puan';
  const tabs = `<div class="tabs" role="group">${[['puan', 'Puan ver'], ['donem', 'Teşekkür dönemleri'], ['odul', 'Ödüller']].map(([k, v]) => `<button type="button" data-t="${k}" aria-pressed="${tab === k}">${v}</button>`).join('')}</div>`;
  let html = '';
  if (tab === 'puan') {
    const { items } = await api('/puanlar');
    html = `<div class="cols"><form class="card" id="pf" novalidate><h2>Puan ver</h2><p class="hint" style="margin:0">Puanları yönetim verir; gerekçe üyenin puan geçmişinde görünür.</p>
      <div class="field"><span class="lbl">Kimlere?</span><div id="pp"></div></div>
      <div class="row2"><label class="field"><span>Puan</span><input type="number" name="amount" value="10" step="1"><small>Eksi puan da verilebilir.</small></label><label class="field"><span>Gerekçe</span><input type="text" name="reason" maxlength="200" placeholder="Örn. Etkinlik hazırlığında sorumluluk aldı"></label></div>
      <div class="actions"><button class="btn" type="submit">Puanı ver</button></div></form>
     <div class="card"><h2>Son verilen puanlar</h2>${items.length ? `<ul class="plist">${items.map((x) => `<li><b class="${x.amount < 0 ? 'neg' : ''}">${x.amount > 0 ? '+' : ''}${x.amount}</b><span><b>${esc(x.name)}</b> · ${esc(x.reason)}<br><small class="hint">${d8(x.created_at)} · ${esc(x.given_by_name || '')}</small></span><button class="btn ghost sm" type="button" data-del="${x.id}" aria-label="Puanı sil">✕</button></li>`).join('')}</ul>` : empty('Henüz puan verilmedi.')}</div></div>`;
  }
  if (tab === 'donem') {
    const { items } = await api('/donemler');
    const t = new Date(Date.now() + 3 * 3600e3), y = t.getUTCFullYear(), mo = t.getUTCMonth();
    const ay = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][mo];
    html = `<div class="cols"><div class="card"><h2>Dönemler</h2><p class="hint" style="margin:0">Dönem açıkken üyeler birbirine gerekçeli teşekkür verebilir. Dönem sonunda adaylara bakıp Haftanın / Ayın Gönüllüsü'nü seçersiniz.</p>
      ${items.length ? `<ul class="plist">${items.map((p) => `<li><a href="#takdir/donem/${p.id}"><b>${esc(p.title)}</b></a><span class="hint">${d8(p.starts_at)} – ${d8(p.ends_at)} · ${p.thanks_count} teşekkür${p.award_count ? ' · ödül verildi' : ''}</span>${p.status === 'acik' ? '<span class="badge b-pub">Açık</span>' : '<span class="badge b-draft">Kapalı</span>'}</li>`).join('')}</ul>` : empty('Henüz dönem açılmadı.')}</div>
     <form class="card" id="df" novalidate><h2>Yeni dönem aç</h2>
      <div class="actions"><button class="btn ghost sm" type="button" id="dmonth">Bu ay</button><button class="btn ghost sm" type="button" id="dweek">Bu hafta</button></div>
      <label class="field"><span>Dönem adı</span><input type="text" name="title" value="${ay} ${y}" maxlength="100"></label>
      <div class="row2"><label class="field"><span>Başlangıç</span><input type="date" name="starts_at" value="${y}-${String(mo + 1).padStart(2, '0')}-01"></label><label class="field"><span>Bitiş</span><input type="date" name="ends_at" value="${new Date(Date.UTC(y, mo + 1, 0)).toISOString().slice(0, 10)}"></label></div>
      <div class="row2"><label class="field"><span>Tür</span><select name="kind"><option value="ay">Aylık</option><option value="hafta">Haftalık</option></select></label><label class="field"><span>Kişi başı teşekkür hakkı</span><input type="number" name="thanks_limit" value="3" min="1" max="10"></label></div>
      <div class="actions"><button class="btn" type="submit">Dönemi aç</button></div></form></div>`;
  }
  if (tab === 'odul') {
    const { items } = await api('/oduller');
    html = `<div class="card"><h2>Verilen ödüller</h2>${items.length ? `<ul class="plist">${items.map((w) => `<li>${ic('star', 18, 'var(--a)')}<span><b>${esc(w.title)}</b> · ${esc(w.name)}${w.note ? `<br><small class="hint">${esc(w.note)}</small>` : ''}</span><small class="hint">${d8(w.created_at)}</small><button class="btn ghost sm" type="button" data-aw="${w.id}" aria-label="Ödülü sil">✕</button></li>`).join('')}</ul>` : empty('Henüz ödül verilmedi. Bir teşekkür dönemini açıp adaylardan seçebilirsiniz.')}</div>`;
  }
  shell('takdir', 'Puan ve takdir', 'Puanlar ve ödüller yönetim tarafından verilir; üyeler açık dönemde birbirine teşekkür eder.', tabs + html);
  $$('[data-t]').forEach((b) => (b.onclick = () => (location.hash = 'takdir/' + b.dataset.t)));
  if (tab === 'puan') {
    const pk = picker($('#pp'), { self: true });
    $('#pf').onsubmit = (e) => { e.preventDefault(); busy($('button', e.target), async () => { const f = formData(e.target); const people = pk.get(); if (!people.length) throw new Error('Kişi seçin.'); await api('/puanlar', { method: 'POST', body: { ...f, user_ids: people.map((p) => p.id) } }); toast(`${people.length} kişiye puan verildi.`); viewTakdir('puan'); }); };
    $$('[data-del]').forEach((b) => (b.onclick = () => busy(b, async () => { if (!confirm('Bu puan kaydı silinsin mi?')) return; await api('/puanlar/' + b.dataset.del, { method: 'DELETE' }); viewTakdir('puan'); })));
  }
  if (tab === 'donem') {
    const f = $('#df');
    $('#dweek').onclick = () => {
      const t = new Date(Date.now() + 3 * 3600e3); const day = (t.getUTCDay() + 6) % 7;
      const s = new Date(t - day * 864e5), e2 = new Date(s.getTime() + 6 * 864e5);
      const wk = Math.ceil(((s - Date.UTC(s.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
      f.starts_at.value = s.toISOString().slice(0, 10); f.ends_at.value = e2.toISOString().slice(0, 10); f.kind.value = 'hafta'; f.title.value = `${s.getUTCFullYear()} – ${wk}. hafta`;
    };
    $('#dmonth').onclick = () => viewTakdir('donem');
    f.onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', f), async () => { const r = await api('/donemler', { method: 'POST', body: formData(f) }); toast('Dönem açıldı; üyeler teşekkür verebilir.'); location.hash = 'takdir/donem/' + r.id; }); };
  }
  if (tab === 'odul') $$('[data-aw]').forEach((b) => (b.onclick = () => busy(b, async () => { if (!confirm('Ödül silinsin mi?')) return; await api('/oduller/' + b.dataset.aw, { method: 'DELETE' }); viewTakdir('odul'); })));
}

async function viewDonem(pid) {
  const d = await api('/donemler/' + pid);
  const P = d.period;
  const awardTitle = `${P.kind === 'hafta' ? 'Haftanın' : 'Ayın'} Gönüllüsü – ${P.title}`;
  shell('takdir', esc(P.title), `${d8(P.starts_at)} – ${d8(P.ends_at)} · ${P.status === 'acik' ? 'teşekkürlere açık' : 'kapalı'}`, `<div class="cols"><div style="display:flex;flex-direction:column;gap:20px;min-width:0">
   <div class="card"><h2>Adaylar</h2><p class="hint" style="margin:0">Dönem içindeki puan, görünür teşekkür, katılım ve saate göre sıralanır. Seçimi siz yaparsınız.</p>
    ${d.candidates.length ? `<div class="scroll"><table class="stack"><thead><tr><th>KİŞİ</th><th>PUAN</th><th>TEŞEKKÜR</th><th>FAALİYET</th><th>SAAT</th><th></th></tr></thead><tbody>${d.candidates.map((c) => `<tr><td><b>${esc(c.name)}</b></td><td>${c.points}</td><td>${c.thanks}</td><td>${c.attended}</td><td>${hrs(c.hours)}</td><td><button class="btn line sm" type="button" data-pick="${c.id}" data-name="${esc(c.name)}">Seç</button></td></tr>`).join('')}</tbody></table></div>` : empty('Bu dönemde henüz puan, teşekkür ya da katılım yok.')}</div>
   <div class="card"><h2>Teşekkürler (${d.thanks.length})</h2><p class="hint" style="margin:0">Uygunsuz bir mesajı gizleyebilirsiniz; gizlenen teşekkür sayılmaz ve üyeye görünmez.</p>
    ${d.thanks.length ? d.thanks.map((t) => `<blockquote class="thx${t.hidden ? ' hid' : ''}"><b>${esc(t.from_name)}</b> → <b>${esc(t.to_name)}</b><br>“${esc(t.message)}”<small>${d8(t.created_at)}${t.hidden ? ' · gizlendi' : ''} <button class="btn ghost sm" type="button" data-hide="${t.id}" data-h="${t.hidden ? 0 : 1}">${t.hidden ? 'Göster' : 'Gizle'}</button></small></blockquote>`).join('') : empty('Henüz teşekkür yok.')}</div></div>
  <div style="display:flex;flex-direction:column;gap:20px"><div class="card"><h2>Dönem</h2><p style="margin:0">Kişi başı ${P.thanks_limit} teşekkür hakkı.</p>
    <div class="actions"><button class="btn ${P.status === 'acik' ? 'danger' : 'line'} sm" type="button" id="ptog">${P.status === 'acik' ? 'Dönemi kapat' : 'Dönemi yeniden aç'}</button></div></div>
   <div class="card"><h2>Seçilenler</h2>${d.awards.length ? `<ul class="plist">${d.awards.map((w) => `<li>${ic('star', 18, 'var(--a)')}<span><b>${esc(w.name)}</b><br><small class="hint">${esc(w.title)}</small></span><button class="btn ghost sm" type="button" data-aw="${w.id}" aria-label="Ödülü sil">✕</button></li>`).join('')}</ul>` : empty('Henüz seçim yapılmadı.')}</div></div></div>`,
  `<a class="btn line" href="#takdir/donem">Tüm dönemler</a>`);
  $('#ptog').onclick = () => busy($('#ptog'), async () => { await api('/donemler/' + pid, { method: 'PUT', body: { status: P.status === 'acik' ? 'kapali' : 'acik' } }); viewDonem(pid); });
  $$('[data-pick]').forEach((b) => (b.onclick = () => busy(b, async () => {
    const title = prompt(`${b.dataset.name} için ödül adı:`, awardTitle);
    if (!title) return;
    const note = prompt('Kısa not (isteğe bağlı, profilde görünmez):', '') || '';
    await api('/oduller', { method: 'POST', body: { user_id: b.dataset.pick, title, period_id: pid, note } });
    toast(`${b.dataset.name} seçildi; ödül profilinde rozet olarak görünür.`); viewDonem(pid);
  })));
  $$('[data-hide]').forEach((b) => (b.onclick = () => busy(b, async () => { await api('/tesekkurler/' + b.dataset.hide, { method: 'PUT', body: { hidden: b.dataset.h === '1' } }); viewDonem(pid); })));
  $$('[data-aw]').forEach((b) => (b.onclick = () => busy(b, async () => { if (!confirm('Ödül silinsin mi?')) return; await api('/oduller/' + b.dataset.aw, { method: 'DELETE' }); viewDonem(pid); })));
}

// ================= RAPORLAR =================

const RF = { bas: `${new Date().getFullYear()}-01-01`, bit: todayTR() };
async function viewRaporlar() {
  const d = await api(`/raporlar?bas=${RF.bas}&bit=${RF.bit}`);
  shell('raporlar', 'Raporlar', 'Faaliyet, katılım ve gönüllülük saatleri. Rakamlar onaylı kayıtlardan gelir; sponsor sunumlarında ve faaliyet raporunda kullanılabilir.', `
   <form class="card filters" id="rf"><label class="field"><span>Başlangıç</span><input type="date" name="bas" value="${RF.bas}"></label><label class="field"><span>Bitiş</span><input type="date" name="bit" value="${RF.bit}"></label>
    <button class="btn sm" type="submit">Göster</button><button class="btn ghost sm" type="button" id="rall">Tüm zamanlar</button><button class="btn line sm" type="button" id="rcsv">CSV indir</button></form>
   <div class="stats">${stat(hrs(d.hours).replace(' sa', ''), 'onaylı saat')}${stat(d.active_people, 'katılan gönüllü')}${stat(d.activities, 'faaliyet')}${stat(d.attendance_rate === null ? '–' : '%' + d.attendance_rate, 'katılım oranı')}${stat(d.new_members, 'yeni üye')}${stat(d.certificates, 'sertifika')}</div>
   <div class="card"><h2>Projelere göre</h2>${d.projects.length ? `<div class="scroll"><table class="stack"><thead><tr><th>PROJE</th><th>FAALİYET</th><th>GÖNÜLLÜ</th><th>ONAYLI SAAT</th><th>GELDİ</th><th>GELMEDİ</th></tr></thead><tbody>${d.projects.map((p) => `<tr><td><b>${esc(p.project)}</b></td><td>${p.activities}</td><td>${p.people}</td><td>${hrs(p.hours)}</td><td>${p.came}</td><td>${p.absent}</td></tr>`).join('')}</tbody></table></div>` : empty('Bu aralıkta faaliyet yok.')}</div>`);
  $('#rf').onsubmit = (e) => { e.preventDefault(); Object.assign(RF, formData(e.target)); viewRaporlar(); };
  $('#rall').onclick = () => { RF.bas = '2000-01-01'; RF.bit = todayTR(); viewRaporlar(); };
  $('#rcsv').onclick = () => downloadCSV(`gonul-elcileri-rapor-${RF.bas}-${RF.bit}.csv`, [['Proje', 'Faaliyet', 'Gönüllü', 'Onaylı saat', 'Geldi', 'Gelmedi'], ...d.projects.map((p) => [p.project, p.activities, p.people, String(p.hours).replace('.', ','), p.came, p.absent]), [], ['Toplam onaylı saat', String(d.hours).replace('.', ',')], ['Katılan gönüllü', d.active_people], ['Katılım oranı (%)', d.attendance_rate ?? '']]);
}

// ================= E-POSTA =================
const MAILST = { bekliyor: ['Bekliyor', 'b-pend'], gonderildi: ['Gönderildi', 'b-pub'], hata: ['Gönderilemedi', 'b-off'], iptal: ['İptal', 'b-draft'] };
const MODE = { kapali: 'Kapalı – e-postalar kuyrukta bekler', webhook: 'Webhook – site her e-postayı bir adrese gönderir', cekme: 'Çekme – dış gönderici kuyruğu API ile alır' };
const MF = { durum: '' };
async function viewEposta() {
  const d = await api('/eposta' + (MF.durum ? '?durum=' + MF.durum : ''));
  const st = d.settings, c = d.counts;
  const live = st.mode === 'webhook' ? !!st.webhook_url && d.has_secret : st.mode === 'cekme' ? d.has_key : false;
  const origin = location.origin;
  shell('eposta', 'E-posta', 'Sistemin gönderdiği e-postalar (davet, kayıt, hatırlatma, sertifika, ödül). Gönderim bağlanana kadar e-postalar kuyrukta bekler; ' + d.expire_days + ' gün içinde gönderilemeyen iptal olur.', `
   <div class="stats">${stat(c.bekliyor || 0, 'bekliyor')}${stat(c.gonderildi || 0, 'gönderildi')}${stat(c.hata || 0, 'gönderilemedi')}${stat(c.iptal || 0, 'iptal')}</div>
   <div class="${live ? 'ok' : 'warn'}" role="status">${live ? `Gönderim bağlı: <b>${esc(MODE[st.mode].split(' – ')[0])}</b>.` : st.mode === 'kapali' ? 'Gönderim henüz bağlanmadı. E-postalar hazırlanıp kuyrukta bekliyor; bağlantı kurulunca gönderilir.' : 'Seçilen yöntem için ayar eksik (adres ya da anahtar).'}</div>
   <div class="cols"><div style="display:flex;flex-direction:column;gap:20px;min-width:0">
    <div class="card"><h2>Kuyruk</h2>
     <div class="actions" style="margin-top:0">${['', 'bekliyor', 'gonderildi', 'hata', 'iptal'].map((k) => `<button type="button" class="btn ${MF.durum === k ? '' : 'ghost'} sm" data-f="${k}">${k ? MAILST[k][0] : 'Tümü'}</button>`).join('')}</div>
     ${d.items.length ? `<ul class="mlist">${d.items.map((m) => `<li><div class="mrow"><b>${esc(m.subject)}</b>${bdg(MAILST, m.status)}</div>
       <small class="hint">${esc(m.to_name ? m.to_name + ' · ' : '')}${esc(m.to_email)} · ${dt(new Date(Date.parse(m.created_at) + 3 * 3600e3).toISOString().slice(0, 16))}${m.attempts > 1 ? ` · ${m.attempts} deneme` : ''}</small>${m.last_error && m.status !== 'gonderildi' ? `<small class="merr">${esc(m.last_error)}</small>` : ''}
       <div class="mact"><button class="btn ghost sm" type="button" data-v="${m.id}">Gör</button>${m.status === 'hata' || m.status === 'iptal' ? `<button class="btn ghost sm" type="button" data-r="${m.id}">Tekrar dene</button>` : ''}${m.status === 'bekliyor' ? `<button class="btn ghost sm" type="button" data-c="${m.id}">İptal et</button>` : ''}</div></li>`).join('')}</ul>` : empty('Bu listede e-posta yok.')}
     <div class="actions">${live && st.mode === 'webhook' ? '<button class="btn sm" type="button" id="mrun">Kuyruğu şimdi gönder</button>' : ''}<button class="btn line sm" type="button" id="mrem">Yarının hatırlatmalarını oluştur</button>${c.hata ? '<button class="btn ghost sm" type="button" id="mra">Gönderilemeyenleri tekrar dene</button>' : ''}${c.bekliyor ? '<button class="btn ghost sm" type="button" id="mca">Bekleyenlerin hepsini iptal et</button>' : ''}</div>
     <div id="mview"></div></div>
    <div class="card"><h2>Şablonlar</h2><p class="hint" style="margin:0">Örnek verilerle önizleme. Metinler sistemde sabit; değişiklik isterseniz geliştiriciye iletin.</p>
     <label class="field"><span>Şablon</span><select id="mtpl">${Object.entries(d.events).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}<option value="deneme">Deneme e-postası</option></select></label><div id="mtplv"></div></div>
   </div><div style="display:flex;flex-direction:column;gap:20px">
    <form class="card" id="mset" novalidate><h2>Gönderim ayarı</h2>
     <fieldset class="field"><legend>Yöntem</legend>${Object.entries(MODE).map(([k, v]) => `<label class="check"><input type="radio" name="mode" value="${k}" ${st.mode === k ? 'checked' : ''}> ${esc(v)}</label>`).join('')}</fieldset>
     <label class="field"><span>Webhook adresi</span><input type="url" name="webhook_url" value="${esc(st.webhook_url)}" placeholder="https://…" maxlength="300"><small>Yalnızca webhook yönteminde. Sunucudaki gönderici için http://127.0.0.1:PORT/… da olur.</small></label>
     <label class="field"><span>Gönderen adı</span><input type="text" name="from_name" value="${esc(st.from_name)}" maxlength="80"></label>
     <label class="field"><span>Yanıt adresi (isteğe bağlı)</span><input type="email" name="reply_to" value="${esc(st.reply_to)}" maxlength="120" placeholder="iletisim@…"></label>
     <fieldset class="field"><legend>Kendiliğinden gidecek e-postalar</legend>${d.auto_events.map((k) => `<label class="check"><input type="checkbox" name="a_${k}" ${st.auto[k] !== false ? 'checked' : ''}> ${esc(d.events[k])}</label>`).join('')}<small>Davet ve şifre bağlantısı yalnızca siz "e-postayla gönder" dediğinizde gider.</small></fieldset>
     <div class="actions"><button class="btn" type="submit">Kaydet</button></div></form>
    <div class="card"><h2>Anahtarlar</h2>
     <p style="margin:0"><b>Webhook gizli anahtarı:</b> ${d.has_secret ? 'oluşturuldu' : 'yok'}<br><b>Çekme API anahtarı:</b> ${d.has_key ? 'oluşturuldu' : 'yok'}</p>
     <p class="hint" style="margin:0">Anahtar yalnızca oluşturulduğu an bir kez gösterilir. Yenisini oluşturursanız eskisi çalışmaz.</p>
     <div class="actions"><button class="btn line sm" type="button" id="msec">Webhook anahtarı oluştur</button><button class="btn line sm" type="button" id="mkey">API anahtarı oluştur</button></div><div id="mkeyv"></div></div>
    <form class="card" id="mtest" novalidate><h2>Deneme e-postası</h2><label class="field"><span>Alıcı</span><input type="email" name="to" required maxlength="120"></label><div class="actions"><button class="btn line sm" type="submit">Gönder</button></div><div id="mtestv"></div></form>
    <div class="card"><h2>Bağlantı rehberi</h2><details><summary>Gönderici kuracak kişi için</summary>
     <p><b>Webhook:</b> Site her e-posta için ayarlanan adrese <code>POST</code> yapar. Başlık: <code>Authorization: Bearer &lt;webhook anahtarı&gt;</code>. Gövde (JSON):</p>
     <pre class="code">{ "id": 12, "to": "ayse@ornek.org", "to_name": "Ayşe Yılmaz",
  "subject": "…", "html": "…", "text": "…",
  "from_name": "${esc(st.from_name)}", "reply_to": ${st.reply_to ? `"${esc(st.reply_to)}"` : 'null'}, "template": "davet" }</pre>
     <p>2xx yanıt = gönderildi. Başka yanıt ya da 10 sn'de yanıt yoksa ${'5'} kez denenir. Panelde bir işlem yapıldığında ve "Kuyruğu şimdi gönder" ile çalışır; düzenli çalışması için sunucuda dakikada bir şu çağrılabilir:</p>
     <pre class="code">curl -s -X POST ${esc(origin)}/api/eposta/isle -H "x-eposta-anahtar: &lt;API anahtarı&gt;"</pre>
     <p><b>Çekme:</b> Gönderici bekleyenleri alır, gönderir, sonucu bildirir (alınanlar 10 dk başkasına verilmez):</p>
     <pre class="code">curl -s "${esc(origin)}/api/eposta/cek?adet=25" -H "x-eposta-anahtar: &lt;API anahtarı&gt;"
# → { "from_name": "…", "reply_to": null, "items": [ { "id", "to", "to_name", "subject", "html", "text", "template" } ] }

curl -s -X POST ${esc(origin)}/api/eposta/bildir -H "x-eposta-anahtar: &lt;API anahtarı&gt;" \\
  -H "content-type: application/json" -d '{"sonuclar":[{"id":12,"ok":true},{"id":13,"ok":false,"hata":"…"}]}'</pre>
     <p class="hint">Çekme çağrısı yarının faaliyet hatırlatmalarını da kendiliğinden kuyruğa ekler.</p></details></div>
   </div></div>`);
  $$('[data-f]').forEach((b) => (b.onclick = () => { MF.durum = b.dataset.f; viewEposta(); }));
  const frame = (html) => { const f = document.createElement('iframe'); f.setAttribute('sandbox', ''); f.className = 'mailf'; f.title = 'E-posta önizlemesi'; f.srcdoc = html; return f; };
  $$('[data-v]').forEach((b) => (b.onclick = async () => {
    const { mail } = await api('/eposta/' + b.dataset.v);
    const v = $('#mview'); v.innerHTML = `<h3 style="margin:16px 0 6px">${esc(mail.subject)}</h3><p class="hint" style="margin:0 0 8px">Alıcı: ${esc(mail.to_email)}</p>`; v.appendChild(frame(mail.html)); v.scrollIntoView({ behavior: 'smooth' });
  }));
  $$('[data-r]').forEach((b) => (b.onclick = () => busy(b, async () => { await api(`/eposta/${b.dataset.r}/tekrar`, { method: 'POST', body: {} }); toast('Yeniden sıraya alındı.'); viewEposta(); })));
  $$('[data-c]').forEach((b) => (b.onclick = () => busy(b, async () => { await api(`/eposta/${b.dataset.c}/iptal`, { method: 'POST', body: {} }); viewEposta(); })));
  if ($('#mra')) $('#mra').onclick = () => busy($('#mra'), async () => { await api('/eposta/toplu', { method: 'POST', body: { action: 'tekrar' } }); viewEposta(); });
  if ($('#mca')) $('#mca').onclick = () => { if (confirm('Bekleyen tüm e-postalar iptal edilsin mi?')) busy($('#mca'), async () => { await api('/eposta/toplu', { method: 'POST', body: { action: 'iptal' } }); viewEposta(); }); };
  if ($('#mrun')) $('#mrun').onclick = () => busy($('#mrun'), async () => {
    let sent = 0, failed = 0, r;
    do { r = await api('/eposta/isle', { method: 'POST', body: {} }); sent += r.sent || 0; failed += r.failed || 0; } while (!r.skipped && r.remaining > 0 && (r.sent || 0) > 0);
    toast(`${sent} gönderildi${failed ? `, ${failed} gönderilemedi` : ''}.`, !!failed); viewEposta();
  });
  $('#mrem').onclick = () => busy($('#mrem'), async () => { const r = await api('/eposta/hatirlat', { method: 'POST', body: {} }); toast(r.queued ? `${r.queued} hatırlatma kuyruğa alındı.` : 'Yarın için hatırlatılacak kayıt yok.'); viewEposta(); });
  const tpl = async () => { const r = await api('/eposta/sablon/' + $('#mtpl').value); const v = $('#mtplv'); v.innerHTML = `<p style="margin:8px 0"><b>Konu:</b> ${esc(r.subject)}</p>`; v.appendChild(frame(r.html)); };
  $('#mtpl').onchange = tpl; tpl();
  $('#mset').onsubmit = (e) => { e.preventDefault(); busy($('button[type=submit]', e.target), async () => {
    const f = formData(e.target); const auto = {}; d.auto_events.forEach((k) => (auto[k] = !!e.target['a_' + k].checked));
    await api('/eposta', { method: 'PUT', body: { mode: f.mode, webhook_url: f.webhook_url, from_name: f.from_name, reply_to: f.reply_to, auto } }); toast('Kaydedildi.'); viewEposta();
  }); };
  const showKey = (label, k) => { $('#mkeyv').innerHTML = `<label class="field"><span>${label} (şimdi kopyalayın, bir daha gösterilmez)</span><input type="text" readonly value="${esc(k)}"></label><div class="actions"><button class="btn sm" type="button" id="mkcp">Kopyala</button></div>`; $('#mkcp').onclick = () => copy(k); };
  $('#msec').onclick = () => { if (!d.has_secret || confirm('Yeni anahtar oluşturulursa eskisi çalışmaz. Devam edilsin mi?')) busy($('#msec'), async () => { const r = await api('/eposta/gizli', { method: 'POST', body: {} }); d.has_secret = true; showKey('Webhook anahtarı', r.secret); }); };
  $('#mkey').onclick = () => { if (!d.has_key || confirm('Yeni anahtar oluşturulursa eskisi çalışmaz. Devam edilsin mi?')) busy($('#mkey'), async () => { const r = await api('/eposta/anahtar', { method: 'POST', body: {} }); d.has_key = true; showKey('API anahtarı', r.key); }); };
  $('#mtest').onsubmit = (e) => { e.preventDefault(); busy($('button', e.target), async () => {
    const r = await api('/eposta/deneme', { method: 'POST', body: formData(e.target) });
    $('#mtestv').innerHTML = r.status === 'gonderildi' ? '<div class="ok" role="status">Gönderildi.</div>' : r.skipped ? '<div class="warn" role="status">Kuyruğa alındı. Webhook bağlı olmadığı için şimdi gönderilmedi; çekme yönteminde gönderici alınca gider.</div>' : `<div class="warn" role="status">Gönderilemedi: ${esc(r.last_error || 'bilinmeyen hata')}</div>`;
  }); };
}

// ================= YÖNLENDİRME =================
window.GE_DAVET = viewDavet;
window.GE_ROUTE = async (a, b, c) => {
  if (a === 'profil') return viewProfil();
  if (a === 'faaliyetlerim') return viewFaaliyetlerim();
  if (a === 'sertifikalarim') return viewSertifikalarim();
  if (a === 'tesekkur') return viewTesekkur();
  if (a === 'yoklama' && b && c) return viewYoklama(b, c);
  if (a === 'sertifika' && b) return viewSertifika(b.split('?')[0]);
  if (a === 'faaliyet' && b) return c === 'qr' ? viewQR(b) : viewFaaliyet(b);
  if (a === 'uyeler' && can('uyeler')) return viewUyeler();
  if (a === 'uye' && b && can('uyeler')) return viewUye(b);
  if (a === 'faaliyetler' && can('faaliyet')) return viewFaaliyetler();
  if (a === 'sertifikalar' && can('takdir')) return viewSertifikalar(b, c);
  if (a === 'takdir' && can('takdir')) return viewTakdir(b, c);
  if (a === 'raporlar' && (can('uyeler') || can('faaliyet'))) return viewRaporlar();
  if (a === 'eposta' && can('users')) return viewEposta();
  return false;
};
}
