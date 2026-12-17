import React from 'react';
import { appearancePresets, type Appearance } from '../desktop/appearance';
import { useLanguage } from '../contexts/LanguageContext';

interface Props {
  appearance: Appearance;
  onChange: (value: Appearance) => void;
  dark: boolean;
  onDarkChange: (value: boolean) => void;
}

export default function AppearanceSettings({ appearance, onChange, dark, onDarkChange }: Props) {
  const bn = useLanguage().language === 'bn';
  return (
    <section className="appearance-settings space-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      <h2 className="text-xl font-bold">{bn ? 'অ্যাপের সাজসজ্জা' : 'Appearance'}</h2>
      <div>
        <h3 className="mb-2 text-base font-semibold">{bn ? 'থিম' : 'Theme'}</h3>
        <div className="flex flex-wrap gap-2">
          {appearancePresets.map(preset => (
            <button key={preset.id} type="button" aria-pressed={appearance.preset === preset.id && dark === preset.dark}
              onClick={() => { onChange({ ...appearance, preset: preset.id, color: preset.color }); onDarkChange(preset.dark); }}
              className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600 aria-pressed:ring-2 aria-pressed:ring-primary-500">
              <span className="h-4 w-4 rounded-full" style={{ backgroundColor: preset.color }} />
              {bn ? preset.bn : preset.en}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="font-semibold" htmlFor="custom-theme-color">{bn ? 'নিজের রং' : 'Custom color'}</label>
        <input id="custom-theme-color" type="color" value={appearance.color}
          onChange={event => onChange({ ...appearance, preset: 'custom', color: event.target.value })} />
        <button type="button" onClick={() => onDarkChange(!dark)} className="rounded-xl border border-slate-300 px-3 py-2 dark:border-slate-600">
          {dark ? (bn ? 'লাইট মোড' : 'Light mode') : (bn ? 'ডার্ক মোড' : 'Dark mode')}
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
