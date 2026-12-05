// Herkese açık sertifika doğrulama sayfası: /dogrula/KOD (QR buraya yönlendirir)
export function verifyPage() {
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sertifika doğrulama – Gönül Elçileri</title><meta name="robots" content="noindex">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#F2F6F4;color:#13221C;font:16px/1.55 Inter,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px}
main{width:100%;max-width:560px;background:#fff;border-radius:24px;padding:36px;box-shadow:0 1px 3px rgba(0,0,0,.08);display:flex;flex-direction:column;gap:18px}
h1{font:800 26px/1.2 'Plus Jakarta Sans',Inter,sans-serif;margin:0}a{color:#1F5F4A}
.brand{display:flex;align-items:center;gap:10px;font:800 18px 'Plus Jakarta Sans',Inter,sans-serif;color:#173B2F;text-decoration:none}
.dot{width:36px;height:36px;border-radius:50%;background:#1F5F4A;display:grid;place-items:center;color:#fff}
.res{border-radius:16px;padding:20px;display:flex;flex-direction:column;gap:8px}
.ok{background:#E8F3EE;border:1px solid #B7D7C8}.bad{background:#FDECEA;border:1px solid #F3B9B1}
.st{font:800 18px 'Plus Jakarta Sans',Inter,sans-serif}.ok .st{color:#1F5F4A}.bad .st{color:#B42318}
dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:6px 0 0}dt{color:#5B6B64}dd{margin:0;font-weight:600}
form{display:flex;flex-wrap:wrap;gap:10px}input{flex:1;min-width:0;font:inherit;padding:12px 14px;border:1px solid #CBD6D1;border-radius:12px;text-transform:uppercase}
button{font:700 15px Inter,sans-serif;padding:12px 18px;border:0;border-radius:12px;background:#1F5F4A;color:#fff;cursor:pointer}
small{color:#5B6B64}
</style></head><body><main>
<a class="brand" href="/"><span class="dot">♥</span>Gönül Elçileri</a>
<h1>Sertifika doğrulama</h1>
<p style="margin:0">Sertifikanın üzerindeki kodu yazın ya da QR kodu okutun.</p>
<form id="f"><input id="c" placeholder="ABCDE-12345" maxlength="11" autocomplete="off" aria-label="Sertifika kodu"><button>Doğrula</button></form>
<div id="r" aria-live="polite"></div>
<small>Bu sayfa yalnızca sertifikanın geçerli olup olmadığını ve üzerindeki bilgileri gösterir.</small>
</main><script>
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KIND={katilim:'Katılım',basari:'Başarı',tesekkur:'Teşekkür',saat:'Gönüllülük saati'};
const fmt=d=>{try{return new Date(d+'T12:00:00').toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric'})}catch{return d}};
async function check(code){
  code=code.trim().toUpperCase().replace(/[^A-Z0-9]/g,'');if(code.length===10)code=code.slice(0,5)+'-'+code.slice(5);
  const r=document.getElementById('r');if(!code){r.innerHTML='';return}
  history.replaceState(null,'','/dogrula/'+code);document.getElementById('c').value=code;
  r.innerHTML='<p>Kontrol ediliyor…</p>';
  try{const d=await fetch('/api/dogrula/'+encodeURIComponent(code)).then(x=>x.json());
    if(d.valid){r.innerHTML='<div class="res ok"><span class="st">✓ Bu sertifika geçerlidir</span><dl><dt>Adı soyadı</dt><dd>'+e(d.name)+'</dd><dt>Sertifika</dt><dd>'+e(d.title)+'</dd><dt>Türü</dt><dd>'+e(KIND[d.kind]||d.kind)+'</dd>'+(d.project?'<dt>Proje</dt><dd>'+e(d.project)+'</dd>':'')+(d.hours?'<dt>Gönüllülük</dt><dd>'+e(d.hours)+' saat</dd>':'')+'<dt>Tarih</dt><dd>'+e(fmt(d.issued_on))+'</dd><dt>Kod</dt><dd>'+e(d.code)+'</dd></dl></div>'}
    else if(d.revoked){r.innerHTML='<div class="res bad"><span class="st">✕ Bu sertifika geri alınmıştır</span><span>Kod: '+e(d.code)+'</span></div>'}
    else r.innerHTML='<div class="res bad"><span class="st">✕ Bu kodla bir sertifika bulunamadı</span><span>Kodu kontrol edip tekrar deneyin.</span></div>';
  }catch{r.innerHTML='<div class="res bad"><span class="st">Bağlantı hatası</span><span>Lütfen tekrar deneyin.</span></div>'}
}
document.getElementById('f').onsubmit=ev=>{ev.preventDefault();check(document.getElementById('c').value)};
const m=location.pathname.match(/^\\/dogrula\\/([A-Z0-9-]+)$/);if(m)check(m[1]);
</script></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-robots-tag': 'noindex' } });
}
