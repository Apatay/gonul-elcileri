{
  const EN = document.documentElement.lang === 'en';
  const TX = EN
    ? { sent: 'Thank you! Your form has reached us.', fail: 'The form could not be sent. Please check the fields and try again.', thanks: 'Thank you!', err: 'Something went wrong, please try again.', net: 'Connection problem. Please try again.' }
    : { sent: 'Teşekkürler! Formunuz bize ulaştı.', fail: 'Form gönderilemedi. Lütfen alanları kontrol edip tekrar deneyin.', thanks: 'Teşekkürler!', err: 'Bir sorun oluştu, lütfen tekrar deneyin.', net: 'Bağlantı sorunu oluştu. Lütfen tekrar deneyin.' };
  // Proje alanı filtresi
  const group = document.querySelector('[data-filter="area"]');
  if (group) {
    const btns = [...group.querySelectorAll('button')];
    const cards = [...document.querySelectorAll('article[data-area]')];
    const set = (b) => {
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      const v = b.dataset.v || b.textContent.trim();
      cards.forEach((c) => { c.hidden = !(v === 'Tümü' || c.dataset.area === v); });
    };
    btns.forEach((b) => b.addEventListener('click', () => set(b)));
    if (btns[0]) set(btns[0]);
  }
  // Etkinlik proje filtresi
  const sel = document.querySelector('select[data-filter="project"]');
  if (sel) sel.addEventListener('change', () => {
    document.querySelectorAll('article[data-project]').forEach((c) => { c.hidden = !!sel.value && c.dataset.project !== sel.value; });
  });
  // Destek Ol: "Ön talep bırak" bağlantısı ürünü formda seçer
  const urun = document.getElementById('u-urun');
  if (urun) document.querySelectorAll('a[data-urun]').forEach((a) => a.addEventListener('click', () => {
    if ([...urun.options].some((o) => o.value === a.dataset.urun)) urun.value = a.dataset.urun;
  }));
  // Formlar
  const note = (form, ok, text) => {
    let n = form.querySelector('.ge-note');
    if (!n) { n = document.createElement('p'); n.setAttribute('role', 'status'); form.appendChild(n); }
    n.className = 'ge-note ' + (ok ? 'ok' : 'err');
    n.textContent = text;
  };
  for (const form of document.querySelectorAll('form[data-form]')) {
    form.id = form.id || 'form';
    const q = new URLSearchParams(location.search);
    if (q.get('gonderildi')) note(form, true, TX.sent);
    if (q.get('hata')) note(form, false, TX.fail);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      try {
        const r = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { 'x-site': '1' } });
        const d = await r.json().catch(() => ({}));
        note(form, r.ok && d.ok, d.message || (r.ok ? TX.thanks : TX.err));
        if (r.ok && d.ok) form.reset();
      } catch {
        note(form, false, TX.net);
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }
}
