import { createContext, useContext, useMemo } from 'react';
import en from './en.js';
import hi from './hi.js';
import mr from './mr.js';

export const LOCALES = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'mr', label: 'मराठी' },
];

const DICTS = { en, hi, mr };

function lookup(dict, path) {
  return path.split('.').reduce((acc, k) => (acc == null ? acc : acc[k]), dict);
}

export function translator(locale = 'en') {
  const dict = DICTS[locale] || en;
  return (path, vars) => {
    // falls back to English, then to the key itself, so a missing string is
    // visible in dev but never blanks out a button
    let s = lookup(dict, path) ?? lookup(en, path) ?? path;
    if (vars && typeof s === 'string') {
      s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    }
    return s;
  };
}

const I18nContext = createContext({ locale: 'en', t: translator('en') });

export function I18nProvider({ locale = 'en', children }) {
  const value = useMemo(() => ({ locale, t: translator(locale) }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
export const useT = () => useContext(I18nContext).t;
