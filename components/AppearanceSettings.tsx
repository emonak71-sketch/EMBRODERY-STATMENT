import React from 'react';
import { appearancePresets, paletteKeys, type Appearance, type PaletteKey } from '../desktop/appearance';
import { useLanguage } from '../contexts/LanguageContext';

interface Props {
  appearance: Appearance;
  onChange: (value: Appearance) => void;
  dark: boolean;
  onDarkChange: (value: boolean) => void;
}

export default function AppearanceSettings({ appearance, onChange, dark, onDarkChange }: Props) {
  const bn = useLanguage().language === 'bn';
  const labels: Record<PaletteKey, [string, string]> = {
    background: ['অ্যাপের ব্যাকগ্রাউন্ড', 'App background'],
    surface: ['কার্ড ও পপআপের রং', 'Cards and popups'],
    sidebar: ['সাইডবারের রং', 'Sidebar'],
    text: ['মূল লেখার রং', 'Main text'],
    muted: ['সহায়ক লেখার রং', 'Secondary text'],
    border: ['বর্ডারের রং', 'Borders'],
    buttonText: ['প্রধান বাটনের লেখার রং', 'Primary button text'],
    success: ['সফলতার রং', 'Success'],
    danger: ['ভুল ও সতর্ক বিপদের রং', 'Error and danger'],
    warning: ['সতর্কবার্তার রং', 'Warning'],
    info: ['তথ্যের রং', 'Information'],
  };
  const defaults: Record<PaletteKey, string> = dark
    ? { background: '#0b1220', surface: '#172338', sidebar: '#102039', text: '#f1f5f9', muted: '#94a3b8', border: '#334155', buttonText: '#ffffff', success: '#34d399', danger: '#fb7185', warning: '#fbbf24', info: '#38bdf8' }
    : { background: '#f1f5f9', surface: '#ffffff', sidebar: '#ffffff', text: '#0f172a', muted: '#64748b', border: '#cbd5e1', buttonText: '#ffffff', success: '#059669', danger: '#dc2626', warning: '#b45309', info: '#0284c7' };
  const setPaletteColor = (key: PaletteKey, value?: string) => {
    const palette = { ...appearance.palette };
    if (value) palette[key] = value;
    else delete palette[key];
    onChange({ ...appearance, preset: 'custom', palette });
  };
  return (
    <section className="appearance-settings space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <h2 className="text-xl font-bold">{bn ? 'অ্যাপের সাজসজ্জা' : 'Appearance'}</h2>
      <div>
        <h3 className="mb-2 text-base font-semibold">{bn ? 'থিম' : 'Theme'}</h3>
        <div className="flex flex-wrap gap-2">
          {appearancePresets.map(preset => (
            <button key={preset.id} type="button" aria-pressed={appearance.preset === preset.id && dark === preset.dark}
              onClick={() => { onChange({ ...appearance, preset: preset.id, color: preset.color, palette: {} }); onDarkChange(preset.dark); }}
              className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600 aria-pressed:ring-2 aria-pressed:ring-primary-500">
              <span className="h-4 w-4 rounded-full" style={{ backgroundColor: preset.color }} />
              {bn ? preset.bn : preset.en}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="font-semibold" htmlFor="custom-theme-color">{bn ? 'প্রধান রং ও বাটন' : 'Accent and buttons'}</label>
        <input id="custom-theme-color" type="color" value={appearance.color}
          onChange={event => onChange({ ...appearance, preset: 'custom', color: event.target.value })} />
        <button type="button" onClick={() => onDarkChange(!dark)} className="rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600">
          {dark ? (bn ? 'লাইট মোড' : 'Light mode') : (bn ? 'ডার্ক মোড' : 'Dark mode')}
        </button>
      </div>
      <div>
        <h3 className="mb-2 text-base font-semibold">{bn ? 'নিজের মতো সব রং' : 'Customize colors'}</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {paletteKeys.map(key => (
            <div key={key} className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-300 p-3 dark:border-slate-600">
              <input id={'palette-' + key} type="color" value={appearance.palette?.[key] || defaults[key]}
                onChange={event => setPaletteColor(key, event.target.value)} />
              <label htmlFor={'palette-' + key} className="flex-1 font-medium">{labels[key][bn ? 0 : 1]}</label>
              <span className="font-mono text-xs">{appearance.palette?.[key] || defaults[key]}</span>
              {appearance.palette?.[key] && <button type="button" onClick={() => setPaletteColor(key)}
                className="rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-600">{bn ? 'ডিফল্ট' : 'Default'}</button>}
            </div>
          ))}
        </div>
        <button type="button" onClick={() => onChange({ ...appearance, palette: {} })}
          className="mt-3 rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600">
          {bn ? 'সব কাস্টম রং রিসেট' : 'Reset custom colors'}
        </button>
      </div>
      <div>
        <h3 className="mb-2 text-base font-semibold">{bn ? 'লেখার আকার' : 'Text size'}</h3>
        <div className="flex flex-wrap gap-2">
          {[100, 110, 120, 130].map(size => (
            <button type="button" key={size} aria-pressed={appearance.textSize === size}
              onClick={() => onChange({ ...appearance, textSize: size })}
              className="rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600 aria-pressed:ring-2 aria-pressed:ring-primary-500">
              {size}%
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
