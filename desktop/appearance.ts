import { useEffect, useState } from 'react';

export const appearancePresets = [
  { id: 'ocean', color: '#0648c8', dark: true, en: 'Ocean', bn: 'সমুদ্র' },
  { id: 'forest', color: '#087f5b', dark: true, en: 'Forest', bn: 'সবুজ' },
  { id: 'plum', color: '#7845b8', dark: true, en: 'Plum', bn: 'বেগুনি' },
  { id: 'daylight', color: '#0648c8', dark: false, en: 'Daylight', bn: 'দিনের আলো' },
] as const;

export const paletteKeys = ['background', 'surface', 'sidebar', 'text', 'muted', 'border', 'buttonText', 'success', 'danger', 'warning', 'info'] as const;
export type PaletteKey = typeof paletteKeys[number];
export type Appearance = { preset: string; color: string; textSize: number; palette?: Partial<Record<PaletteKey, string>> };
const fallback: Appearance = { preset: 'daylight', color: '#0648c8', textSize: 110 };
const validColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

// Keep white text readable on custom accent buttons.
export function readableAccent(color: string) {
  let rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const luminance = () => rgb.map(v => {
    const n = v / 255;
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
  }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  while (luminance() > .1833) rgb = rgb.map(v => Math.floor(v * .96));
  return '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
}

export function useAppearance() {
  const [appearance, setAppearance] = useState<Appearance>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('app-appearance') || '{}');
      return {
        preset: typeof saved.preset === 'string' ? saved.preset : fallback.preset,
        color: validColor(saved.color) ? saved.color : fallback.color,
        textSize: [100, 110, 120, 130].includes(saved.textSize) ? saved.textSize : fallback.textSize,
        palette: Object.fromEntries(paletteKeys.filter(key => validColor(saved.palette?.[key])).map(key => [key, saved.palette[key]])),
      };
    } catch { return fallback; }
  });
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ui-text-scale', String(appearance.textSize / 100));
    root.style.setProperty('--app-accent', appearance.color);
    root.style.setProperty('--accent-readable', readableAccent(appearance.color));
    for (const key of paletteKeys) {
      const value = appearance.palette?.[key];
      if (validColor(value)) {
        root.setAttribute('data-color-' + key.toLowerCase(), 'custom');
        root.style.setProperty('--custom-' + key.toLowerCase(), value);
      } else {
        root.removeAttribute('data-color-' + key.toLowerCase());
        root.style.removeProperty('--custom-' + key.toLowerCase());
      }
    }
    const base = readableAccent(appearance.color);
    const channels = [1, 3, 5].map(i => parseInt(appearance.color.slice(i, i + 2), 16) / 255)
      .map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
    const luminance = channels.reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    root.style.setProperty('--on-accent', appearance.palette?.buttonText || (luminance > .179 ? '#111827' : '#ffffff'));
    if (!appearancePresets.some(preset => preset.color.toLowerCase() === appearance.color.toLowerCase()) || appearance.palette?.buttonText) {
      root.setAttribute('data-custom-accent', 'true');
    } else {
      root.removeAttribute('data-custom-accent');
    }
    const rgb = [1, 3, 5].map(i => parseInt(base.slice(i, i + 2), 16));
    const mixes: [number, number, number][] = [
      [50, 0.94, 255], [100, 0.86, 255], [200, 0.72, 255], [300, 0.5, 255],
      [400, 0.3, 255], [500, 0.15, 255], [600, 0, 0], [700, 0.18, 0], [800, 0.32, 0], [900, 0.48, 0],
    ];
    for (const [shade, amount, target] of mixes) {
      root.style.setProperty(`--primary-${shade}`, rgb.map(v => Math.round(v + (target - v) * amount)).join(' '));
    }
    localStorage.setItem('app-appearance', JSON.stringify(appearance));
  }, [appearance]);
  return { appearance, setAppearance };
}
