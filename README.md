# Gönül Elçileri – web sitesi ve yönetim paneli

Cloudflare Workers + D1 üzerinde çalışır. Sunucu kurulumu, bakım ve ücret gerektirmez (ücretsiz plan yeterli).

- `public/_t/` – site sayfalarının şablonları (tasarımdan üretildi)
- `public/panel/` – yönetim paneli (`/panel`)
- `src/` – Worker: sayfalar, API, giriş/yetki, veritabanı
- Veritabanı tabloları ilk istekte kendiliğinden oluşur.

## Yayın
Bu depoya yapılan her `main` gönderimi Cloudflare tarafından otomatik yayınlanır.

## Yerelde çalıştırma
```
npm install
npx wrangler dev
```
İlk açılışta `/panel` adresinde kurulum ekranı çıkar; kurulum kodu `wrangler.jsonc` içindeki `SETUP_CODE`.
