// Sitenin alt bilgisi (footer): iletişim, sosyal medya, kısa tanıtım — panelden düzenlenir
import { str, safeLink } from './util.js';

export const DEFAULT_CONTACT = {
  about_tr: 'Kocaeli Üniversitesi çatısı altında, Anı Elinde Tutanlar topluluğu ile birlikte.',
  about_en: 'Under the roof of Kocaeli University, together with the Anı Elinde Tutanlar community.',
  address: 'Karamürsel, Kocaeli',
  email: '',
  phone: '',
  social: [
    { label: 'Instagram · @gonulelcileri2020', url: 'https://www.instagram.com/gonulelcileri2020/' },
    { label: 'Instagram · @anielindetutanlar', url: 'https://www.instagram.com/anielindetutanlar/' },
    { label: 'LinkedIn', url: '' },
  ],
  owner: 'Gönül Elçileri · Anı Elinde Tutanlar',
};

export function normalizeContact(c) {
  const d = DEFAULT_CONTACT;
  c = c && typeof c === 'object' ? c : {};
  const email = str(c.email ?? d.email, 120);
  const social = (Array.isArray(c.social) ? c.social : d.social)
    .map((s) => ({ label: str(s?.label, 80), url: safeLink(s?.url) }))
    .filter((s) => s.label)
    .slice(0, 8);
  return {
    about_tr: str(c.about_tr ?? d.about_tr, 300),
    about_en: str(c.about_en ?? d.about_en, 300),
    address: str(c.address ?? d.address, 160),
    email: /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email) ? email : '',
    phone: str(c.phone ?? d.phone, 40).replace(/[^\d+()\s-]/g, ''),
    social,
    owner: str(c.owner ?? d.owner, 120),
  };
}
