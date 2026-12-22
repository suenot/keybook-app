import { createSignal } from 'solid-js';
import en, { type Dict } from './en';

/** Interface languages, each with its own name and the square flag on logos.marketmaker.cc. English is the base. */
export const LANGS = [
  { id: 'en', name: 'English', flag: 'gb' },
  { id: 'ru', name: 'Русский', flag: 'ru' },
  { id: 'uk', name: 'Українська', flag: 'ua' },
  { id: 'de', name: 'Deutsch', flag: 'de' },
  { id: 'fr', name: 'Français', flag: 'fr' },
  { id: 'es', name: 'Español', flag: 'es' },
  { id: 'it', name: 'Italiano', flag: 'it' },
  { id: 'pt', name: 'Português', flag: 'br' },
  { id: 'tr', name: 'Türkçe', flag: 'tr' },
  { id: 'zh', name: '简体中文', flag: 'cn' },
  { id: 'ja', name: '日本語', flag: 'jp' },
  { id: 'ko', name: '한국어', flag: 'kr' },
] as const;

export type Lang = (typeof LANGS)[number]['id'];

// every language but English is its own chunk, loaded when picked
const LOAD: Record<Exclude<Lang, 'en'>, () => Promise<{ default: Dict }>> = {
  ru: () => import('./ru'),
  uk: () => import('./uk'),
  de: () => import('./de'),
  fr: () => import('./fr'),
  es: () => import('./es'),
  it: () => import('./it'),
  pt: () => import('./pt'),
  tr: () => import('./tr'),
  zh: () => import('./zh'),
  ja: () => import('./ja'),
  ko: () => import('./ko'),
};

const STORE = 'keybook.lang';
const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.id === v);

const [lang, setCurrent] = createSignal<Lang>('en');
const [dict, setDict] = createSignal<Dict>(en);

export { lang };
/** The words of the current language, as t().nav.all; components re-render when it changes. */
export const t = dict;

/** The 96 px square flag; the picker hides it when offline, the language name stays. */
export const flagUrl = (code: string) => `https://logos.marketmaker.cc/flag-logos/sm/${code}.webp`;

/** The first language of this Mac that KeyBook has, else English. */
const detect = (): Lang => {
  for (const tag of navigator.languages?.length ? navigator.languages : [navigator.language]) {
    const id = (tag || '').toLowerCase().split('-')[0];
    if (isLang(id)) return id;
  }
  return 'en';
};

export async function setLang(l: Lang, remember = true) {
  const d = l === 'en' ? en : (await LOAD[l]()).default;
  setDict(() => d);
  setCurrent(l);
  document.documentElement.lang = l;
  if (remember) localStorage.setItem(STORE, l);
}

/** Runs before the first render: the language picked in Settings, else the Mac's own. */
export async function initLang() {
  const saved = localStorage.getItem(STORE);
  try {
    await setLang(isLang(saved) ? saved : detect(), isLang(saved));
  } catch {
    // a missing chunk leaves English
  }
}

// messages of the Tauri backend that the interface shows as they are
const KNOWN: Record<string, keyof Dict['errors']> = Object.fromEntries(
  (Object.keys(en.errors) as (keyof Dict['errors'])[]).map((k) => [en.errors[k], k]),
);

// the known messages with parts that change, as patterns: "no answer from {}: {}"
const SHAPES = Object.entries(KNOWN).filter(([s]) => s.includes('{}')).map(([s, k]) => {
  const fixed = s.split('{}').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return { k, like: new RegExp(`^${fixed.join('(.+?)')}$`, 's') };
});

/** An error from the backend in the current language when it is a known one, else as it came. */
export const errText = (e: unknown) => {
  const s = String(e);
  const k = KNOWN[s];
  let said = k ? dict().errors[k] : s;
  for (const shape of k ? [] : SHAPES) {
    const parts = shape.like.exec(s)?.slice(1);
    if (!parts) continue;
    const words = dict().errors[shape.k];
    said = words.replace(/{}/g, () => parts.shift() ?? '');
    if (words.startsWith('{}')) return said; // it begins with a host or a path, written as it is
    break;
  }
  return said.charAt(0).toUpperCase() + said.slice(1); // the command line writes them in lower case
};
