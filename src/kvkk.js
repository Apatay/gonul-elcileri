// KVKK aydınlatma metni: varsayılan metin (panelden değiştirilebilir) ve basit biçimlendirme
import { esc } from './util.js';

export const DEFAULT_KVKK = {
  tr: `# Kişisel Verilerin Korunması Aydınlatma Metni

Gönül Elçileri olarak, internet sitemizdeki formlar aracılığıyla bize ilettiğiniz kişisel verileri 6698 sayılı Kişisel Verilerin Korunması Kanunu ("KVKK") kapsamında işliyoruz. Bu metin, KVKK'nın 10. maddesi uyarınca sizi bilgilendirmek için hazırlanmıştır.

## Veri sorumlusu
Gönül Elçileri (Kocaeli Üniversitesi çatısı altında, Anı Elinde Tutanlar topluluğu ile birlikte), Karamürsel, Kocaeli. İletişim: [e-posta adresi]

## Hangi kişisel verileri işliyoruz?
- Gönüllü başvuru formu: ad soyad, e-posta adresi ve isteğe bağlı olarak seçtiğiniz ilgi alanları.
- Kurumsal görüşme formu: ad soyad, e-posta adresi, kurum adı ve ilgilendiğiniz alan.
- Destek Ol ön talep formu: ad soyad, e-posta adresi, ilgilendiğiniz ürün ve adet.
- Formların kötüye kullanılmasını önlemek için IP adresiniz, geri döndürülemeyecek biçimde özetlenerek en fazla 24 saat tutulur.

Telefon numarası, adres, kimlik bilgisi ya da özel nitelikli kişisel veri istemiyoruz.

## Hangi amaçla işliyoruz?
Başvurunuzu ya da talebinizi değerlendirmek ve size e-posta ile dönüş yapmak için. Verileriniz pazarlama, reklam ya da bülten gönderimi için kullanılmaz.

## Hukuki sebep ve toplama yöntemi
Verileriniz internet sitemizdeki formlar aracılığıyla elektronik ortamda toplanır. İşlemenin hukuki sebepleri; talebiniz üzerine kurulacak gönüllülük ilişkisi ya da ön talebinizle doğrudan ilgili olması (KVKK m. 5/2-c) ve talebinize yanıt verme ile formların güvenliğini sağlama konusundaki meşru menfaatimizdir (KVKK m. 5/2-f). Bu işlemler açık rızanıza dayanmaz.

## Verilerinizi kimlere aktarıyoruz?
Verileriniz üçüncü kişilere satılmaz ya da devredilmez; yalnızca yetkili ekip üyelerimiz yönetim paneli üzerinden görebilir. İnternet sitemiz Cloudflare, Inc. altyapısında barındırıldığından verileriniz yurt dışındaki sunucularda saklanabilir; bu aktarım KVKK'nın 9. maddesi kapsamındadır.

## Ne kadar süre saklıyoruz?
Form kayıtları, talebiniz sonuçlandıktan sonra gereksiz hâle gelir ve en geç 1 yıl içinde kendiliğinden silinir.

## Haklarınız
KVKK'nın 11. maddesi uyarınca;
- kişisel verilerinizin işlenip işlenmediğini öğrenme,
- işlenmişse buna ilişkin bilgi talep etme,
- işlenme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme,
- yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,
- eksik veya yanlış işlenmişse düzeltilmesini isteme,
- KVKK'nın 7. maddesi çerçevesinde silinmesini veya yok edilmesini isteme,
- düzeltme ve silme işlemlerinin, verilerin aktarıldığı üçüncü kişilere bildirilmesini isteme,
- münhasıran otomatik sistemler vasıtasıyla analiz edilmesi suretiyle aleyhinize bir sonucun ortaya çıkmasına itiraz etme,
- kanuna aykırı olarak işlenmesi sebebiyle zarara uğramanız hâlinde zararın giderilmesini talep etme haklarına sahipsiniz.

Bu haklarınızı kullanmak için [e-posta adresi] adresine yazabilirsiniz. Başvurunuz en geç 30 gün içinde ücretsiz olarak sonuçlandırılır.`,
  en: `# Privacy Notice

Gönül Elçileri processes the personal data you send us through the forms on our website in accordance with the Turkish Personal Data Protection Law No. 6698 ("KVKK"). This notice is provided under Article 10 of the KVKK.

## Data controller
Gönül Elçileri (under Kocaeli University, together with the Anı Elinde Tutanlar community), Karamürsel, Kocaeli. Contact: [email address]

## What personal data do we process?
- Volunteer application form: full name, email address and, optionally, the areas of interest you choose.
- Corporate meeting form: full name, email address, company name and area of interest.
- Support Us pre-order form: full name, email address, the product you are interested in and quantity.
- To prevent misuse of the forms, your IP address is kept in an irreversibly hashed form for at most 24 hours.

We do not ask for phone numbers, addresses, identity details or special categories of personal data.

## Why do we process it?
To review your application or request and reply to you by email. Your data is not used for marketing, advertising or newsletters.

## Legal basis and collection method
Your data is collected electronically through the forms on our website. The legal bases are that processing is directly related to the volunteering relationship or pre-order you request (KVKK Art. 5/2-c) and our legitimate interest in replying to you and keeping the forms secure (KVKK Art. 5/2-f). This processing is not based on your explicit consent.

## Who do we share it with?
Your data is never sold or passed on to third parties; only authorised team members can see it in our admin panel. Our website is hosted on Cloudflare, Inc. infrastructure, so your data may be stored on servers outside Turkey; this transfer falls under Article 9 of the KVKK.

## How long do we keep it?
Form records are no longer needed once your request is concluded and are deleted automatically within 1 year at the latest.

## Your rights
Under Article 11 of the KVKK you have the right to:
- learn whether your personal data is processed,
- request information about it if it has been processed,
- learn the purpose of processing and whether it is used accordingly,
- know the third parties in Turkey or abroad to whom it is transferred,
- request correction if it is incomplete or inaccurate,
- request its deletion or destruction under Article 7 of the KVKK,
- request that corrections and deletions be notified to third parties to whom it was transferred,
- object to a result against you arising solely from automated analysis,
- claim compensation for damages caused by unlawful processing.

To use these rights, write to us at [email address]. Your request will be concluded free of charge within 30 days at the latest.`,
};

// Basit biçim: "# " büyük başlık, "## " başlık, "- " madde, boş satır paragraf
export function kvkkHtml(text, MU) {
  const out = [];
  let list = null;
  const flush = () => { if (list) { out.push(`<ul style="margin: 0; padding-left: 22px; display: flex; flex-direction: column; gap: 6px; font-size: 16px; line-height: 1.6; color: ${MU}">${list.join('')}</ul>`); list = null; } };
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith('- ')) { (list ||= []).push(`<li>${esc(line.slice(2))}</li>`); continue; }
    flush();
    if (line.startsWith('## ')) out.push(`<h2 style="margin: 16px 0 0; font-size: 24px; font-weight: 700">${esc(line.slice(3))}</h2>`);
    else if (line.startsWith('# ')) out.push(`<h1 style="margin: 0 0 8px; font-size: 44px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em">${esc(line.slice(2))}</h1>`);
    else out.push(`<p style="margin: 0; font-size: 16px; line-height: 1.7; color: ${MU}">${esc(line)}</p>`);
  }
  flush();
  return out.join('\n');
}
