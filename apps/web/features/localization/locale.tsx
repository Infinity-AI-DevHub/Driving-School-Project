'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { messages } from './messages';

export const languages = { en: 'English', si: 'සිංහල', ta: 'தமிழ்' } as const;
export type Language = keyof typeof languages;
const storageKey = 'ruwansiri-interface-language';
const listeners = new Set<() => void>();
let activeLanguage: Language | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function serverLanguage(): Language { return 'en'; }

function readLanguage(): Language {
  if (activeLanguage) return activeLanguage;
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored === 'en' || stored === 'si' || stored === 'ta') return stored;
  } catch { /* Keep the default when storage is unavailable. */ }
  return serverLanguage();
}

export function setLanguage(value: Language) {
  activeLanguage = value;
  try { localStorage.setItem(storageKey, value); } catch { /* Keep the in-memory preference. */ }
  for (const listener of listeners) listener();
}

export function DocumentLanguage() {
  const language = useSyncExternalStore(subscribe, readLanguage, serverLanguage);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  return null;
}

export function useLocale() {
  const language = useSyncExternalStore(subscribe, readLanguage, serverLanguage);
  function t(source: string) {
    return language === 'en' ? source : messages.get(source)?.[language === 'si' ? 0 : 1] ?? source;
  }
  return { language, setLanguage, t };
}

export function LocalText({ text }: { text: string }) {
  return useLocale().t(text);
}
