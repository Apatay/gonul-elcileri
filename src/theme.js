export const PRESETS = {
  yesil: { name: 'Gönül Yeşili', p: '#1F5F4A', a: '#C2410C', pd: '#123B2E', bg: '#F4F8F6' },
  gunbatimi: { name: 'Gün Batımı', p: '#9A3412', a: '#B45309', pd: '#3B1F14', bg: '#FBF6F1' },
  lacivert: { name: 'Lacivert Deniz', p: '#1D4E89', a: '#0F766E', pd: '#0F2A44', bg: '#F3F7FB' },
};

export const DEFAULT_THEME = { preset: 'yesil', ...PRESETS.yesil };

const hexOk = (h) => /^#[0-9a-f]{6}$/i.test(h || '');
const toRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (h1, h2, t) => { const a = toRgb(h1), b = toRgb(h2); return toHex(a.map((v, i) => v + (b[i] - v) * t)); };

export function luminance(h) {
  const c = toRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(h1, h2) {
  const [a, b] = [luminance(h1), luminance(h2)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

export function normalizeTheme(t) {
  const base = PRESETS[t?.preset] ? { ...PRESETS[t.preset] } : { ...DEFAULT_THEME };
  const out = { preset: PRESETS[t?.preset] ? t.preset : 'ozel' };
  for (const k of ['p', 'a', 'pd', 'bg']) out[k] = hexOk(t?.[k]) ? t[k].toUpperCase() : base[k];
  return out;
}

export function themeVars(t) {
  const { p, a, pd, bg } = normalizeTheme(t);
  const W = '#FFFFFF', K = '#000000';
  const v = {
    p, a, pd, bg,
    p2: mix(p, W, 0.1),
    pd2: mix(pd, p, 0.45),
    deep: mix(pd, K, 0.3),
    deepl: mix(mix(pd, K, 0.3), W, 0.12),
    onp: mix(p, W, 0.82),
    onp2: mix(p, W, 0.62),
    soft: mix(p, W, 0.9),
    ad: mix(a, K, 0.22),
    as: mix(a, W, 0.87),
    al: mix(a, W, 0.55),
  };
  return ':root{' + Object.entries(v).map(([k, x]) => `--${k}:${x}`).join(';') + '}';
}
