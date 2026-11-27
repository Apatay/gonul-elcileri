// Destek Ol (ürünler) – ikonlar, durumlar, başlangıç içeriği

// 24x24 çizgi ikonlar; ürün fotoğrafı yoksa kartta görünür
export const SHOP_ICONS = {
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
export const SHOP_ICON_NAMES = {
  sticker: 'Sticker', badge: 'Rozet', bookmark: 'Ayraç', postcard: 'Kartpostal', bag: 'Çanta', shirt: 'Tişört',
  mug: 'Kupa', notebook: 'Defter', yarn: 'El emeği', plush: 'Peluş', gift: 'Hediye',
};

export const SHOP_STATUS = {
  fikir: { tr: 'Fikir aşamasında', en: 'Concept' },
  yakinda: { tr: 'Yakında', en: 'Coming soon' },
  satista: { tr: 'Satışta', en: 'Available' },
  tukendi: { tr: 'Tükendi', en: 'Sold out' },
};

export const DEFAULT_SHOP = {
  published: false,
  title: 'İyiliğe bir ürünle ortak ol.',
  intro: 'Maskotumuz ve logomuzla hazırladığımız ürünlerden elde edilen gelir, sosyal sorumluluk projelerimize aktarılır. Ürünlerimiz hazırlık aşamasında: ilgilendiğin ürün için ön talep bırakırsan satış başladığında sana haber veririz.',
  note: 'Gelirin tamamı Gönül Elçileri projelerinde kullanılır. Satış başladığında fiyatlar ve teslim bilgileri bu sayfada duyurulacak.',
  en: {
    title: 'Support a good cause with a product.',
    intro: 'Income from the products we design with our mascot and logo goes to our social responsibility projects. Our products are still being prepared: leave a pre-order request for the ones you like and we will let you know when sales begin.',
    note: 'All income is used for Gönül Elçileri projects. Prices and delivery details will be announced on this page when sales begin.',
  },
};

// [ad, kategori, açıklama, ikon, durum, en_ad, en_kategori, en_açıklama]
export const SEED_PRODUCTS = [
  ['Maskot sticker seti', 'Çıkartma', 'Laptopuna, matarana, defterine: maskotumuzun farklı hâlleriyle 6’lı sticker seti.', 'sticker', 'yakinda',
    'Mascot sticker set', 'Stickers', 'For your laptop, bottle and notebook: a set of 6 stickers with our mascot in different moods.'],
  ['Rozet ve pin seti', 'Aksesuar', 'Gönüllü, usta, öğrenci… Maskotumuzun her rolü için ayrı bir rozet. Çantana tak, hikâyemizi taşı.', 'badge', 'yakinda',
    'Badge and pin set', 'Accessories', 'Volunteer, master, student… A badge for each of our mascot’s roles. Pin it on your bag and carry our story.'],
  ['Hereke motifli kitap ayracı', 'Kırtasiye', '“Yedidağın çiçeği” ve “hayat ağacı” motifleri; arkasında motifin hikâyesi. Gençler Ustalarla Buluşuyor projesinden.', 'bookmark', 'yakinda',
    'Hereke motif bookmark', 'Stationery', 'The “flower of the seven hills” and “tree of life” motifs, with the motif’s story on the back. From our Youth Meet the Masters project.'],
  ['Kartpostal seti', 'Kırtasiye', 'Projelerimizden kareler ve motif çizimleriyle 5’li kartpostal seti.', 'postcard', 'fikir',
    'Postcard set', 'Stationery', 'A set of 5 postcards with moments from our projects and motif drawings.'],
  ['Bez çanta', 'Tekstil', 'Kampüste her gün yanında: logomuz ve maskotumuzla pamuklu bez çanta.', 'bag', 'fikir',
    'Tote bag', 'Textiles', 'With you on campus every day: a cotton tote bag with our logo and mascot.'],
  ['Gönüllü tişörtü ve sweatshirt', 'Tekstil', 'Gönüllülerimizin giydiğinin aynısı. Ön siparişle üretilir, beden seçmeli.', 'shirt', 'fikir',
    'Volunteer T-shirt and sweatshirt', 'Textiles', 'The same one our volunteers wear. Made to pre-order, choose your size.'],
  ['Kupa', 'Ev', 'Sabah kahvene bir iyilik hatırlatması: maskotlu seramik kupa.', 'mug', 'fikir',
    'Mug', 'Home', 'A reminder of kindness with your morning coffee: a ceramic mug with our mascot.'],
  ['Defter', 'Kırtasiye', 'Geri dönüştürülmüş kâğıttan, kapağında maskotumuzun olduğu not defteri.', 'notebook', 'fikir',
    'Notebook', 'Stationery', 'A recycled-paper notebook with our mascot on the cover.'],
  ['Ustaların el emeği', 'El emeği', 'Gençler Ustalarla Buluşuyor’dan: ustalarımızın el emeği küçük dokumalar. Gelir usta ile dernek arasında paylaşılır.', 'yarn', 'fikir',
    'Handmade by the masters', 'Handmade', 'From Youth Meet the Masters: small weavings handmade by our master artisans. Income is shared between the artisan and the association.'],
  ['Peluş maskot', 'Oyuncak', 'Maskotumuzun sarılınabilir hâli. Yeterli ön talep toplanınca üretilecek.', 'plush', 'fikir',
    'Plush mascot', 'Toys', 'A huggable version of our mascot. Will be produced once there are enough pre-orders.'],
];
