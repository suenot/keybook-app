import { createSignal } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import { api, type Entry } from './api';

/** Site icons for vault items. The Rust shell fetches each one from the item's own site and
 *  caches it (src-tauri/src/icons.rs); here they are asked for a few at a time and kept by host. */

const STORE = 'keybook.siteIcons';
/** Requests to sites at once. */
const LIMIT = 6;

const [on, setOn] = createSignal(localStorage.getItem(STORE) !== 'off');
/** host: data URL, or null for a letter tile */
const [icons, setIcons] = createStore<Record<string, string | null>>({});
const asked = new Set<string>();
const queue: string[] = [];
let active = 0;

export const iconsOn = on;

/** The host to ask for an icon: http(s) only, a domain name (no IP address, no single word such
 *  as LastPass's "sn"), without "www.". The path and query of the saved url are never used. */
export const hostOf = (url: string): string | null => {
  const s = url.trim();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'https://' + s);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) || /^[\d.]+$/.test(h)) return null;
    return h;
  } catch {
    return null;
  }
};

const pump = () => {
  while (active < LIMIT && queue.length) {
    const h = queue.shift()!;
    active++;
    api
      .siteIcon(h)
      .then((src) => on() && setIcons(h, src), () => on() && setIcons(h, null))
      .finally(() => {
        active--;
        pump();
      });
  }
};

/** Asks for the icons of these items that were not asked for yet. */
export const want = (entries: Entry[]) => {
  if (!on()) return;
  for (const e of entries) {
    const h = e.kind === 'note' ? null : hostOf(e.url);
    if (h && !asked.has(h)) {
      asked.add(h);
      queue.push(h);
    }
  }
  pump();
};

/** The icon of an item, or null for its letter. */
export const iconFor = (e: Entry): string | null => {
  if (!on() || e.kind === 'note') return null;
  const h = hostOf(e.url);
  return h ? (icons[h] ?? null) : null;
};

/** Turning icons off drops them from the window and deletes the cache once running requests end. */
export const setIconsOn = async (v: boolean) => {
  localStorage.setItem(STORE, v ? 'on' : 'off');
  setOn(v);
  if (v) return;
  queue.length = 0;
  asked.clear();
  setIcons(reconcile({}));
  while (active > 0) await new Promise((r) => setTimeout(r, 100));
  await api.clearSiteIcons();
};
