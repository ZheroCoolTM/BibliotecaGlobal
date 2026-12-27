import { useLayoutEffect, useState } from 'react';
import { readSetting, writeSetting } from '../config';
import type { ThemePrefs } from '../types';

export const DEFAULTS: ThemePrefs = {
  mode: 'dark', accent: '#8059f6', cardSize: 'medium', view: 'grid', sort: 'name', desc: false, collapsed: false,
};

function load(): ThemePrefs {
  const prefs = { ...DEFAULTS, ...readSetting<Partial<ThemePrefs>>('appearance', {}) };
  if (!/^#[\da-f]{6}$/i.test(prefs.accent)) prefs.accent = DEFAULTS.accent;
  return prefs;
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

export function onColor(hex: string) {
  return luminance(hex) > .197 ? '#11111a' : '#ffffff';
}

export function useThemePrefs() {
  const [prefs, set] = useState(load);
  useLayoutEffect(() => {
    const el = document.documentElement;
    el.dataset.theme = prefs.mode;
    el.dataset.size = prefs.cardSize;
    el.style.setProperty('--accent', prefs.accent);
    const light = luminance(prefs.accent);
    const mix = prefs.mode === 'dark' ? (light < .08 ? 'white 60%' : light < .3 ? 'white 34%' : 'white 8%')
      : (light > .6 ? 'black 62%' : light > .2 ? 'black 46%' : 'black 15%');
    el.style.setProperty('--accent-text', `color-mix(in srgb, ${prefs.accent}, ${mix})`);
    el.style.setProperty('--accent-ink', onColor(prefs.accent));
    writeSetting('appearance', prefs);
  }, [prefs]);
  function update(patch: Partial<ThemePrefs>) { set(current => ({ ...current, ...patch })); }
  return { prefs, update };
}

export type Appearance = ReturnType<typeof useThemePrefs>;