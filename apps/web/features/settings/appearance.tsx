'use client';

import { useEffect } from 'react';
import { apiRequest } from '../../lib/api';

import { setLanguage, type Language } from '../localization/locale';

export type Appearance = { textSize: 'compact' | 'standard' | 'large' | null; reduceMotion: boolean };

export function applyAppearance({ textSize, reduceMotion }: Appearance) {
  const root = document.documentElement;
  if (textSize) root.dataset.textSize = textSize;
  else delete root.dataset.textSize;
  root.toggleAttribute('data-reduce-motion', reduceMotion);
}

export function AppearancePreferences({ audience }: { audience: 'staff' | 'student' }) {
  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<Appearance & { language: Language }>(`/settings/${audience}/appearance`, undefined, controller.signal).then((settings) => {
      if (!controller.signal.aborted) {
        applyAppearance(settings);
        setLanguage(settings.language);
      }
    }).catch(() => {});
    return () => {
      controller.abort();
      applyAppearance({ textSize: null, reduceMotion: false });
    };
  }, [audience]);
  return null;
}
