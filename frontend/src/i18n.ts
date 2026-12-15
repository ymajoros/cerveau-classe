import {signal} from '@angular/core';
import {en} from './i18n/en';
import {nl} from './i18n/nl';
import {ro} from './i18n/ro';

// French is the source language: each key is the French text, %1, %2… are the values.
export type Lang = 'fr' | 'nl' | 'en' | 'ro';
export const languages: readonly {code: Lang; label: string; name: string}[] = [
  {code: 'fr', label: 'FR', name: 'Français'},
  {code: 'nl', label: 'NL', name: 'Nederlands'},
  {code: 'en', label: 'EN', name: 'English'},
  {code: 'ro', label: 'RO', name: 'Română'},
];
export const catalogs: Record<Exclude<Lang, 'fr'>, Record<string, string>> = {nl, en, ro};
const storageKey = 'cerveau.lang';
const isLang = (value: unknown): value is Lang => languages.some(language => language.code === value);

function initialLang(): Lang {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (isLang(fromUrl)) {
    // A shared link with ?lang= also sets the language for the next pages.
    try { localStorage.setItem(storageKey, fromUrl); } catch { /* storage disabled */ }
    return fromUrl;
  }
  try {
    const saved = localStorage.getItem(storageKey);
    if (isLang(saved)) return saved;
  } catch { /* storage disabled */ }
  for (const preferred of navigator.languages ?? []) {
    const code = preferred.slice(0, 2).toLowerCase();
    if (isLang(code)) return code;
  }
  return 'fr';
}

export const lang = signal<Lang>(initialLang());
document.documentElement.lang = lang();

export function setLang(code: Lang) {
  lang.set(code);
  document.documentElement.lang = code;
  try { localStorage.setItem(storageKey, code); } catch { /* the choice lasts for this page */ }
}

export function t(key: string, ...values: (string | number)[]): string {
  const code = lang();
  const text = code === 'fr' ? key : catalogs[code][key] ?? key;
  return values.length ? text.replace(/%(\d)/g, (_, i) => String(values[+i - 1])) : text;
}
