import React, { createContext, useContext, useEffect, useState } from 'react';
import { portableGetItem, portableSetItem } from '../utils/portable';

export type Locale = 'vi' | 'en';

interface I18nContextValue {
  lang: Locale;
  setLang: (lang: Locale) => void;
  toggleLang: () => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'vi',
  setLang: () => {},
  toggleLang: () => {},
});

const STORAGE_KEY = 'gbcalc-lang';

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Locale>(() => {
    const saved = portableGetItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'vi') return saved;
    return 'vi'; // Vietnamese default
  });

  const setLang = (next: Locale) => {
    setLangState(next);
    portableSetItem(STORAGE_KEY, next);
  };

  const toggleLang = () => setLang(lang === 'vi' ? 'en' : 'vi');

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'vi'
        ? 'GBCalculator — Soroban 23 Cột, Luyện tập, Win11 Calculator & Bit Inspector'
        : 'GBCalculator — 23-Column Soroban, Practice, Win11 Calculator & Bit Inspector';
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, toggleLang }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
