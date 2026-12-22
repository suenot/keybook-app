import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { api, blankEntry, type BackupPlace, type BackupReports, type Entry, type KeyStore, type Policy } from './api';
import { Transfer, type Format, type Source } from './Transfer';
import { Generator } from './Generator';
import { MIN, Settings, checkNew } from './Settings';
import { Checkbox, ExportIcon, GearIcon, IconButton, ImportIcon, Input, LockIcon, PlusButton, Select, TextArea } from './ui';
import { coinLogo, parseAddresses } from './wallet';
import { iconFor, want } from './icons';
import { errText, lang, t } from './i18n';
import en from './i18n/en';

type Filter = { t: 'all' } | { t: 'otp' } | { t: 'fav' } | { t: 'login' } | { t: 'note' } | { t: 'folder'; v: string };

const CLEAR_MS = 30_000;
/** A key move or a password change shows its progress at least this long, so a fast one is still seen. */
const MIN_WORK_MS = 2000;
/** Resolves with the work's value no sooner than MIN_WORK_MS; an error comes back at once. */
const atLeast = async <T,>(work: Promise<T>): Promise<T> => {
  const t0 = performance.now();
  const v = await work;
  const left = MIN_WORK_MS - (performance.now() - t0);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
  return v;
};

interface LiveCode { code: string; period: number; exp: number }
/** A PEM private key (PKCS#8, PKCS#1, OpenSSH) kept in the password field. */
const isPrivateKey = (s: string) => /^-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(s.trimStart());
const fmtCode = (c: string) => (c.length === 6 ? c.slice(0, 3) + ' ' + c.slice(3) : c.length === 8 ? c.slice(0, 4) + ' ' + c.slice(4) : c);

export default function App() {
  const [ready, setReady] = createSignal(false);
  const [initialized, setInitialized] = createSignal(false);
  const [locked, setLocked] = createSignal(false);
  const [lockMsg, setLockMsg] = createSignal('');
  const [unlocking, setUnlocking] = createSignal(false);
  const [needsPassword, setNeedsPassword] = createSignal(false);
  /** The password was given to another KeyBook program already, so here the fingerprint is enough. */
  const [agentOpen, setAgentOpen] = createSignal(false);
  /** The key store has no key for this vault, or a key that does not open it: ask for the recovery key. */
  const [trouble, setTrouble] = createSignal<'' | 'missing' | 'wrong'>('');
  const [version, setVersion] = createSignal('');
  const [recovery, setRecovery] = createSignal<string | null>(null);
  const [entries, setEntries] = createSignal<Entry[]>([]);
  const [filter, setFilter] = createSignal<Filter>({ t: 'all' });
  const [query, setQuery] = createSignal('');
  const [selId, setSelId] = createSignal<string | null>(null);
  const [draft, setDraft] = createSignal<Entry | null>(null);
  const [toast, setToast] = createSignal('');
  const [busy, setBusy] = createSignal(false);
  const [transfer, setTransfer] = createSignal<'import' | 'export' | null>(null);
  const [settings, setSettings] = createSignal(false);
  const [keyStore, setKeyStore] = createSignal<KeyStore | null>(null);
  const [policy, setPolicy] = createSignal<Policy | null>(null);
  /** The automatic backups; null where there are none. */
  const [backups, setBackups] = createSignal<BackupReports | null>(null);
  const [codes, setCodes] = createSignal<Record<string, LiveCode>>({});
  const [now, setNow] = createSignal(Date.now());
  let toastTimer: number | undefined;
  // Delete asks in a bar at the bottom of the detail pane, away from the Delete button, so a
  // double click can't answer it. "Don't ask" lasts 5 minutes; every delete can be undone for a few seconds.
  const [asking, setAsking] = createSignal<Entry | null>(null);
  const [noAskUntil, setNoAskUntil] = createSignal(0);
  const [undoable, setUndoable] = createSignal<Entry | null>(null);
  let savedAt = 0;
  let undoTimer: number | undefined;

  /** A warning goes on its own line and stays long enough to be read. */
  const say = (m: string, warning?: string | null) => {
    setToast(warning ? m + '\n' + errText(warning) : m);
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => setToast(''), warning ? 12_000 : 3500);
  };

  const reload = async () => setEntries(await api.list());
  // site icons for new hosts, a few at a time; nothing is asked while icons are off
  createEffect(() => want(entries()));

  // The vault key is not touched until the fingerprint is confirmed (key in the Keychain, or already
  // opened by another KeyBook program) or the password is given (key in a file locked with a password).
  /** True when the error says the key is missing or wrong; the lock screen then asks for the recovery key. */
  const keyTrouble = (e: unknown) => {
    const s = String(e);
    const k = s === en.errors.keyMissing ? 'missing' : s === en.errors.keyWrong ? 'wrong' : '';
    setTrouble(k);
    return k !== '';
  };

  const unlock = async () => {
    setUnlocking(true);
    setLockMsg('');
    try {
      await api.unlock();
      await reload();
      setLocked(false);
    } catch (e) {
      // KeyBook was locked elsewhere in the meantime: the password field says what to do.
      if (needsPassword() && String(e) === en.errors.needsPassword) setAgentOpen(false);
      else if (!keyTrouble(e)) setLockMsg(errText(e));
    }
    setUnlocking(false);
  };

  const unlockWithPassword = async (password: string) => {
    setUnlocking(true);
    setLockMsg('');
    try {
      await api.unlockPassword(password);
      await reload();
      setLocked(false);
      setUnlocking(false);
      return true;
    } catch (e) {
      if (!keyTrouble(e)) setLockMsg(errText(e));
      setUnlocking(false);
      return false;
    }
  };

  /** Puts the key back from the recovery key: into the key file with a new password, else the Keychain. */
  const restoreAccess = async (key: string, password?: string) => {
    setUnlocking(true);
    try {
      const { warning } = await atLeast(api.restoreKey(key, password ? 'file' : 'keychain', password));
      setNeedsPassword(!!password);
      await reload();
      setTrouble('');
      setLockMsg('');
      setLocked(false);
      say(t().toast.restored, warning);
      return null;
    } catch (e) {
      return errText(e);
    } finally {
      setUnlocking(false);
    }
  };

  /** A new Mac: the vault from a backup copy, its key from the recovery key, into the Keychain. */
  const restoreVault = async (path: string, key: string) => {
    setBusy(true);
    try {
      await atLeast(api.restoreVault(path, key, 'keychain'));
      setNeedsPassword(false);
      await reload();
      setInitialized(true);
      setLocked(false);
      say(t().toast.vaultRestored);
      return null;
    } catch (e) {
      return errText(e);
    } finally {
      setBusy(false);
    }
  };

  /** What the lock screen asks for: the fingerprint or the password. */
  const askStatus = async () => {
    const s = await api.status();
    setNeedsPassword(s.password);
    setAgentOpen(s.open);
    return s;
  };

  /** Locks KeyBook again, in every program: the items leave this window at once and the key is
   *  forgotten until the next unlock. */
  const lockNow = async () => {
    setSettings(false);
    setTransfer(null);
    setAsking(null);
    setDraft(null);
    setSelId(null);
    setEntries([]);
    setCodes({});
    setTrouble('');
    let msg = '';
    try {
      await api.lock();
    } catch (e) {
      msg = errText(e);
    }
    setLockMsg(msg);
    setAgentOpen(false);
    setLocked(true);
    await askStatus().catch(() => null); // else the last known one
  };

  /** Copies are made in the background, so how they went is asked again from time to time. */
  const lookAtBackups = async () => {
    if (initialized() && !locked()) setBackups(await api.backups().catch(() => backups()));
  };
  createEffect(() => { if (initialized() && !locked()) void lookAtBackups(); });
  const backupTimer = window.setInterval(() => void lookAtBackups(), 60_000);
  onCleanup(() => clearInterval(backupTimer));
  /** The place that has waited longest for a good copy, once that is a problem. */
  const lateBackup = createMemo(() => {
    const b = backups();
    const late = [{ name: t().backups.folder, r: b?.folder }, { name: t().backups.bucket, r: b?.bucket }]
      .flatMap(({ name, r }) => (r?.late && r.ok_us ? [{ name, days: Math.floor((now() * 1000 - r.ok_us) / 86_400e6) }] : []));
    return late.sort((x, y) => y.days - x.days)[0];
  });

  const setBackup = async (place: BackupPlace, recovery?: string, password?: string) => {
    const bucket = 'bucket' in place && place.bucket;
    const on = 'folder' in place ? place.folder : place.bucket;
    setBusy(true);
    try {
      const change = api.setBackup(place, recovery, password);
      setBackups(await (on ? atLeast(change) : change));
      say(on ? t().backups.done : t().backups.offDone);
      if (bucket) await reload(); // its key is a new login
    } finally {
      setBusy(false);
    }
  };

  const backUpNow = async () => {
    setBusy(true);
    try {
      const b = await atLeast(api.backUpNow());
      setBackups(b);
      if (!b?.folder?.error && !b?.bucket?.error) say(t().backups.upToDate);
      return null;
    } catch (e) {
      return errText(e);
    } finally {
      setBusy(false);
    }
  };

  // Another program may have been given the password, or locked KeyBook, while this window waited.
  const onFocus = () => {
    if (initialized() && locked() && !unlocking()) void askStatus().catch(() => null);
    void lookAtBackups();
  };
  window.addEventListener('focus', onFocus);
  onCleanup(() => window.removeEventListener('focus', onFocus));

  const backup = async () => {
    const path = await api.pickSave(await api.backupName());
    if (!path) return null;
    setBusy(true);
    try {
      await atLeast(api.backupVault(path));
      say(t().toast.backupSaved);
      return null;
    } catch (e) {
      return errText(e);
    } finally {
      setBusy(false);
    }
  };

  const showKey = async () => {
    try {
      return { key: await api.recoveryKey() };
    } catch (e) {
      return { err: errText(e) };
    }
  };

  onMount(async () => {
    try {
      const s = await askStatus();
      setVersion(s.version);
      setInitialized(s.initialized);
      setLocked(s.initialized);
      setReady(true);
      if (s.initialized && (!s.password || s.open)) {
        await unlock();
        // The unlocked key file of 0.10.0: Settings asks for a password right away.
        if (s.plain_file && !locked()) openSettings();
      }
    } catch (e) {
      say(errText(e));
    }
    setReady(true);
  });

  const folders = createMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries()) if (e.folder) m.set(e.folder, (m.get(e.folder) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  });
  const counts = createMemo(() => ({
    all: entries().length,
    fav: entries().filter((e) => e.favorite).length,
    otp: entries().filter((e) => e.totp.trim() !== '').length,
    login: entries().filter((e) => e.kind === 'login').length,
    note: entries().filter((e) => e.kind === 'note').length,
  }));

  const visible = createMemo(() => {
    const f = filter();
    const q = query().trim().toLowerCase();
    return entries().filter((e) => {
      if (f.t === 'fav' && !e.favorite) return false;
      if (f.t === 'otp' && !e.totp.trim()) return false;
      if (f.t === 'login' && e.kind !== 'login') return false;
      if (f.t === 'note' && e.kind !== 'note') return false;
      if (f.t === 'folder' && e.folder !== f.v) return false;
      if (!q) return true;
      return (e.name + ' ' + e.url + ' ' + e.username + ' ' + e.folder).toLowerCase().includes(q);
    });
  });

  const selected = createMemo(() => entries().find((e) => e.id === selId()) ?? null);

  // entries whose live code is on screen right now: the whole 2FA view, or the open item
  const needed = createMemo(() => {
    if (filter().t === 'otp') return visible().filter((e) => e.totp.trim()).slice(0, 300);
    const s = selected();
    return s && s.totp.trim() ? [s] : [];
  });
  const loadCodes = async (list: Entry[]) => {
    if (!list.length) return;
    const res = await api.totpCodes(list.map((e) => ({ id: e.id, totp: e.totp })));
    const t = Date.now();
    setCodes((prev) => {
      const next = { ...prev };
      for (const r of res) next[r.id] = { code: r.code, period: r.period, exp: t + r.remaining * 1000 };
      return next;
    });
  };
  createEffect(() => { void loadCodes(needed()); });
  const timer = window.setInterval(() => {
    const t = Date.now();
    setNow(t);
    const c = codes();
    if (needed().some((e) => !c[e.id] || c[e.id].exp <= t)) void loadCodes(needed());
  }, 1000);
  onCleanup(() => clearInterval(timer));
  const liveFor = (e: Entry) => {
    const c = codes()[e.id];
    if (!c || !c.code) return null;
    return { code: c.code, period: c.period, remaining: Math.max(0, Math.ceil((c.exp - now()) / 1000)) };
  };

  const copy = async (value: string, what: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    say(t().toast.copied(what));
    window.setTimeout(async () => {
      try {
        if ((await navigator.clipboard.readText()) === value) await navigator.clipboard.writeText('');
      } catch {
        /* clipboard read not allowed: leave it */
      }
    }, CLEAR_MS);
  };

  const openSettings = async () => {
    setSettings(true);
    void lookAtBackups();
    try {
      const [store, asks] = await Promise.all([api.keyStore(), api.protection()]);
      setKeyStore(store);
      setPolicy(asks);
    } catch (e) {
      say(errText(e));
    }
  };

  const protect = async (next: Policy, password?: string) => {
    setPolicy(await api.setProtection(next, password));
  };

  // Cmd+, opens Settings, as in every Mac app, once the vault is open.
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && asking()) {
      e.preventDefault();
      setAsking(null);
      return;
    }
    if (e.metaKey && e.key === ',' && initialized() && !locked() && !recovery()) {
      e.preventDefault();
      openSettings();
    }
    // Cmd+L locks KeyBook, as Lock Screen does for the Mac.
    if (e.metaKey && !e.shiftKey && e.key.toLowerCase() === 'l' && initialized() && !locked() && !recovery()) {
      e.preventDefault();
      void lockNow();
    }
  };
  window.addEventListener('keydown', onKey);
  onCleanup(() => window.removeEventListener('keydown', onKey));

  const moveKey = async (to: KeyStore['kind'], password?: string) => {
    setBusy(true);
    try {
      const { done, warning } = await atLeast(api.moveKey(to, password));
      setKeyStore(done);
      setNeedsPassword(to === 'file');
      say(to === 'file' ? t().toast.keyInFile : t().toast.keyInKeychain, warning);
      setBusy(false);
      return null;
    } catch (e) {
      setToast('');
      setKeyStore(await api.keyStore().catch(() => keyStore()));
      setBusy(false);
      return errText(e);
    }
  };

  const changeKeyPassword = async (current: string, next: string) => {
    setBusy(true);
    try {
      const { warning } = await atLeast(api.changeKeyPassword(current, next));
      say(t().toast.passwordChanged, warning);
      setBusy(false);
      return null;
    } catch (e) {
      setBusy(false);
      return errText(e);
    }
  };

  const createVault = async () => {
    setBusy(true);
    try {
      setRecovery(await api.init());
      setInitialized(true);
    } catch (e) {
      say(errText(e));
    }
    setBusy(false);
  };

  const doImport = async (_s: Source) => {
    const path = await api.pickFile();
    if (!path) return;
    setBusy(true);
    try {
      const r = await api.importFile(path);
      await reload();
      setTransfer(null);
      const w = t().imported;
      const parts = [w.added(r.imported)];
      if (r.merged_2fa) parts.push(w.merged2fa(r.merged_2fa));
      if (r.already_in_vault) parts.push(w.already(r.already_in_vault));
      if (r.duplicates) parts.push(w.duplicates(r.duplicates));
      if (r.skipped) parts.push(w.skipped(r.skipped));
      say(r.source + ': ' + parts.join(', '));
    } catch (e) {
      say(errText(e));
    }
    setBusy(false);
  };

  const doExport = async (f: Format) => {
    const path = await api.pickSave(f.file);
    if (!path) return;
    setBusy(true);
    say(t().toast.touchId);
    try {
      const n = await api.exportVault(f.id, path);
      setTransfer(null);
      say(t().toast.exported(n));
    } catch (e) {
      say(errText(e));
    }
    setBusy(false);
  };

  const save = async () => {
    const d = draft();
    if (!d) return;
    if (!d.name.trim()) return say(t().toast.nameRequired);
    setBusy(true);
    try {
      const saved = await api.save(d);
      await reload();
      setSelId(saved.id);
      setDraft(null);
      savedAt = Date.now();
    } catch (e) {
      say(errText(e));
    }
    setBusy(false);
  };

  const noAskLeft = () => Math.max(0, noAskUntil() - now());
  // A click on Delete within a moment of Save is the second half of a double click on Save: ignored.
  const remove = (e: Entry) => {
    if (Date.now() - savedAt < SAVE_GUARD_MS) return;
    if (noAskUntil() > Date.now()) void removeNow(e);
    else setAsking(e);
  };
  const removeNow = async (e: Entry, stopAsking = false) => {
    setAsking(null);
    if (stopAsking) setNoAskUntil(Date.now() + NO_ASK_MS);
    try {
      await api.remove(e.id);
      if (selId() === e.id) setSelId(null);
      await reload();
      setUndoable(e);
      clearTimeout(undoTimer);
      undoTimer = window.setTimeout(() => setUndoable(null), UNDO_MS);
    } catch (err) {
      say(String(err));
    }
  };
  // The entry is still in memory with its id and dates, so saving it again puts it back as it was.
  const undo = async () => {
    const e = undoable();
    if (!e) return;
    clearTimeout(undoTimer);
    setUndoable(null);
    try {
      const back = await api.save(e);
      await reload();
      setSelId(back.id);
    } catch (err) {
      say(String(err));
    }
  };
  // The question is about the item on screen: picking another one or opening the editor drops it.
  createEffect(() => {
    const a = asking();
    if (a && (selId() !== a.id || draft())) setAsking(null);
  });

  const toggleFav = async (e: Entry) => {
    await api.save({ ...e, favorite: !e.favorite });
    await reload();
  };

  return (
    <Show when={ready()} fallback={<div class="boot" />}>
      <Show when={!(initialized() && locked() && !recovery())} fallback={<Locked version={version()} busy={unlocking()} msg={lockMsg()} password={needsPassword()} open={agentOpen()} trouble={trouble()} onUnlock={unlock} onPassword={unlockWithPassword} onRestore={restoreAccess} onBack={() => setTrouble('')} />}>
      <Show when={initialized() && !recovery()} fallback={<Welcome created={!!recovery()} recovery={recovery()} busy={busy()} onCreate={createVault} onRestore={restoreVault} onDone={() => { setRecovery(null); reload(); }} onCopy={(v) => copy(v, t().welcome.recoveryKey)} />}>
        <div class="app">
          <aside class="side">
            <div class="drag" data-tauri-drag-region />
            <div class="brand" data-tauri-drag-region><img src="/logo.svg" alt="" /> <span>KeyBook</span> <span class="brand-ver">v{version()}</span></div>
            <nav>
              <NavItem label={t().nav.all} n={counts().all} active={filter().t === 'all'} on={() => setFilter({ t: 'all' })} />
              <NavItem label={t().nav.fav} n={counts().fav} active={filter().t === 'fav'} on={() => setFilter({ t: 'fav' })} />
              <NavItem label={t().nav.otp} n={counts().otp} active={filter().t === 'otp'} on={() => setFilter({ t: 'otp' })} />
              <NavItem label={t().nav.login} n={counts().login} active={filter().t === 'login'} on={() => setFilter({ t: 'login' })} />
              <NavItem label={t().nav.note} n={counts().note} active={filter().t === 'note'} on={() => setFilter({ t: 'note' })} />
              <Show when={folders().length}>
                <div class="nav-h">{t().nav.folders}</div>
                <For each={folders()}>
                  {([name, n]) => {
                    return <NavItem label={name} n={n} active={filter().t === 'folder' && (filter() as { v: string }).v === name} on={() => setFilter({ t: 'folder', v: name })} />;
                  }}
                </For>
              </Show>
            </nav>
            <Show when={lateBackup()}>
              {(late) => (
                <button class="side-late" disabled={busy()} onClick={() => void openSettings().then(() => document.getElementById('backups')?.scrollIntoView())}>
                  <span>{t().backups.late(late().days)}</span>
                  <span>{late().name}</span>
                </button>
              )}
            </Show>
            <div class="side-foot">
              <IconButton title={t().nav.import} disabled={busy()} onClick={() => setTransfer('import')}><ImportIcon /></IconButton>
              <IconButton title={t().nav.export} disabled={busy()} onClick={() => setTransfer('export')}><ExportIcon /></IconButton>
              <IconButton title={t().nav.settings} disabled={busy()} onClick={openSettings}><GearIcon /></IconButton>
              <IconButton title={t().nav.lock + ' (⌘L)'} disabled={busy()} onClick={() => void lockNow()}><LockIcon /></IconButton>
            </div>
          </aside>

          <section class="list">
            <div class="drag" data-tauri-drag-region />
            <div class="list-top">
              <Input class="search" type="search" aria-label={t().list.search} placeholder={t().list.searchHint} value={query()} onChange={setQuery} />
              <PlusButton class="plus" title={t().list.newItem} onClick={() => { setSelId(null); setDraft(blankEntry()); }} />
            </div>
            <div class="rows">
              <For each={visible()} fallback={<div class="empty">{t().list.empty}</div>}>
                {(e) => (
                  <button class="row" classList={{ on: selId() === e.id && !draft() }} onClick={() => { setDraft(null); setSelId(e.id); }}>
                    <Av e={e} />
                    <span class="rt">
                      <span class="rn">{e.name || t().list.noName}</span>
                      <span class="rs">{e.kind === 'note' ? t().list.secureNote : e.username || e.url}</span>
                    </span>
                    <Show when={filter().t === 'otp' && liveFor(e)}>
                      {(l) => <span class="rc" classList={{ low: l().remaining <= 5 }}>{fmtCode(l().code)}</span>}
                    </Show>
                    <Show when={e.favorite && filter().t !== 'otp'}><span class="star">★</span></Show>
                  </button>
                )}
              </For>
            </div>
            <div class="list-foot">{t().list.shown(visible().length, entries().length)}</div>
          </section>

          <main class="detail">
            <div class="drag" data-tauri-drag-region />
            <Show when={draft()} fallback={
              <Show when={selected()} fallback={<div class="empty big">{t().list.pick}</div>}>
                {(e) => <Detail e={e()} live={liveFor(e())} onCopy={copy} onEdit={() => setDraft({ ...e() })} onDelete={() => remove(e())} onFav={() => toggleFav(e())} />}
              </Show>
            }>
              {(d) => <Editor d={d()} set={setDraft} busy={busy()} onSave={save} onCancel={() => setDraft(null)} />}
            </Show>
            <DeleteBar
              asking={asking()}
              undoable={undoable()}
              left={noAskLeft()}
              onDelete={(e) => removeNow(e)}
              onDeleteNoAsk={(e) => removeNow(e, true)}
              onCancel={() => setAsking(null)}
              onUndo={undo}
              onAskAgain={() => setNoAskUntil(0)}
            />
          </main>
        </div>
      </Show>
      <Show when={transfer()}>
        {(m) => <Transfer mode={m()} busy={busy()} onImport={doImport} onExport={doExport} onClose={() => setTransfer(null)} />}
      </Show>
      <Show when={settings()}>
        <Settings store={keyStore()} policy={policy()} backups={backups()} busy={busy()} onProtect={protect} onSetBackup={setBackup} onBackUpNow={backUpNow} onMove={moveKey} onChangePassword={changeKeyPassword} onBackup={backup} onShowKey={showKey} onCopyKey={(k) => copy(k, t().welcome.recoveryKey)} onClose={() => setSettings(false)} />
      </Show>
      <Show when={toast()}><div class="toast">{toast()}</div></Show>
      </Show>
    </Show>
  );
}

function Locked(p: {
  version: string;
  busy: boolean;
  msg: string;
  /** The key is in a file locked with a password. */
  password: boolean;
  /** That password was given to another KeyBook program already: the fingerprint is enough. */
  open: boolean;
  trouble: '' | 'missing' | 'wrong';
  onUnlock: () => void;
  onPassword: (pw: string) => Promise<boolean>;
  onRestore: (key: string, password?: string) => Promise<string | null>;
  onBack: () => void;
}) {
  const [pw, setPw] = createSignal('');
  /** The user asked for the recovery form ("Forgot the password?", "Use the recovery key"). */
  const [asked, setAsked] = createSignal(false);
  /** The user prefers to type the password ("Use the password"). */
  const [typing, setTyping] = createSignal(false);
  /** A password that is being typed stays on screen whatever happens in other programs. */
  const finger = () => !p.password || (p.open && !typing() && !pw());
  const intro = () =>
    p.trouble === 'missing' ? t().recover.missing : p.trouble === 'wrong' ? t().recover.wrong : p.password ? t().recover.intro : t().recover.introKeychain;
  const submit = async (e: SubmitEvent) => {
    e.preventDefault();
    if (!pw() || p.busy) return;
    if (!(await p.onPassword(pw()))) setPw('');
  };
  return (
    <div class="welcome">
      <div class="drag" data-tauri-drag-region />
      <div class="wbox">
        <img src="/logo.svg" alt="" class="wlogo" />
        <h1>KeyBook</h1>
        <Show
          when={!(asked() || p.trouble)}
          fallback={
            <Recover
              intro={intro()}
              file={p.password}
              busy={p.busy}
              submit={t().recover.restore}
              onRestore={p.onRestore}
              onBack={() => {
                setAsked(false);
                p.onBack();
              }}
            />
          }
        >
          <Show
            when={!finger()}
            fallback={
              <>
                <p>{p.busy ? t().lock.touch : t().lock.locked}</p>
                <Show when={p.msg}><p class="lockerr">{p.msg}</p></Show>
                <button class="primary wide" disabled={p.busy} onClick={p.onUnlock}>{t().lock.fingerprint}</button>
              </>
            }
          >
            <form class="wform" onSubmit={submit}>
              <p>{p.busy ? t().lock.checking : t().lock.enter}</p>
              <Input type="password" aria-label={t().lock.passwordLabel} value={pw()} onChange={setPw} autofocus />
              <Show when={p.msg}><p class="lockerr" role="alert">{p.msg}</p></Show>
              <button type="submit" class="primary wide" disabled={p.busy || !pw()}>{t().lock.unlock}</button>
            </form>
          </Show>
          <Show
            when={p.password && finger()}
            fallback={<button class="wlink" disabled={p.busy} onClick={() => setAsked(true)}>{p.password ? t().recover.forgot : t().recover.useKey}</button>}
          >
            <button class="wlink" disabled={p.busy} onClick={() => setTyping(true)}>{t().lock.usePassword}</button>
          </Show>
        </Show>
        <Show when={p.version}><span class="ver">v{p.version}</span></Show>
      </div>
    </div>
  );
}

/** The recovery key form: the key, and a new password when the key goes to a file. */
function Recover(p: {
  intro: string;
  file: boolean;
  busy: boolean;
  submit: string;
  onRestore: (key: string, password?: string) => Promise<string | null>;
  onBack: () => void;
}) {
  const [key, setKey] = createSignal('');
  const [a, setA] = createSignal('');
  const [b, setB] = createSignal('');
  const [err, setErr] = createSignal('');
  const send = async (e: SubmitEvent) => {
    e.preventDefault();
    if (p.busy || !key().trim()) return;
    if (p.file) {
      const bad = checkNew(a(), b());
      if (bad) return setErr(bad);
    }
    setErr('');
    const r = await p.onRestore(key(), p.file ? a() : undefined);
    if (r) setErr(r);
  };
  return (
    <form class="wform" onSubmit={send}>
      <p>{p.busy ? t().recover.restoring : p.intro}</p>
      <TextArea class="rk-in" label={t().recover.keyLabel} value={key()} onChange={setKey} rows={2} mono />
      <Show when={p.file}>
        <Input type="password" label={t().settings.newPassword} value={a()} onChange={setA} />
        <Input type="password" label={t().settings.repeat} value={b()} onChange={setB} />
        <p class="opt-d">{t().settings.rule(MIN)}</p>
      </Show>
      <Show when={err()}><p class="lockerr" role="alert">{err()}</p></Show>
      <button type="submit" class="primary wide" disabled={p.busy || !key().trim() || (p.file && (!a() || !b()))}>{p.submit}</button>
      <button type="button" class="wlink" disabled={p.busy} onClick={p.onBack}>{t().common.cancel}</button>
    </form>
  );
}

function NavItem(p: { label: string; n: number; active: boolean; on: () => void }) {
  return (
    <button class="nav" classList={{ on: p.active }} onClick={p.on}>
      <span class="nl">{p.label}</span>
      <span class="nn">{p.n}</span>
    </button>
  );
}

const SAVE_GUARD_MS = 800;
const NO_ASK_MS = 5 * 60_000;
const UNDO_MS = 8000;

const mmss = (ms: number) => {
  const s = Math.min(NO_ASK_MS / 1000, Math.ceil(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

// Bottom bar of the detail pane: the delete question, then Undo and the "not asking" countdown.
function DeleteBar(p: {
  asking: Entry | null;
  undoable: Entry | null;
  left: number;
  onDelete: (e: Entry) => void;
  onDeleteNoAsk: (e: Entry) => void;
  onCancel: () => void;
  onUndo: () => void;
  onAskAgain: () => void;
}) {
  return (
    <Show when={p.asking || p.undoable || p.left > 0}>
      <div class="delbar" role={p.asking ? 'alertdialog' : 'status'} aria-label={t().common.delete}>
        <Show
          when={p.asking}
          fallback={
            <>
              <Show when={p.undoable}>
                {(u) => (
                  <div class="delbar-row">
                    <span class="delbar-t">{t().del.deleted(u().name)}</span>
                    <button class="ghost" onClick={p.onUndo}>{t().del.undo}</button>
                  </div>
                )}
              </Show>
              <Show when={p.left > 0}>
                <div class="delbar-row quiet">
                  <span class="delbar-t">{t().del.quiet(mmss(p.left))}</span>
                  <button class="ghost" onClick={p.onAskAgain}>{t().del.askAgain}</button>
                </div>
              </Show>
            </>
          }
        >
          {(a) => (
            <div class="delbar-row">
              <span class="delbar-t">{t().del.ask(a().name)}</span>
              <div class="delbar-acts">
                <button class="linkish" onClick={() => p.onDeleteNoAsk(a())}>{t().del.noAsk}</button>
                <button class="ghost" onClick={p.onCancel}>{t().common.cancel}</button>
                <button class="ghost danger-strong" onClick={() => p.onDelete(a())}>{t().common.delete}</button>
              </div>
            </div>
          )}
        </Show>
      </div>
    </Show>
  );
}

/** The item's site icon on a white tile, or the first letter of its name. */
function Av(p: { e: Entry; lg?: boolean }) {
  const src = () => iconFor(p.e);
  const cls = () => 'av' + (p.lg ? ' lg' : '') + (src() ? ' img' : '') + (src()?.startsWith('data:image/svg') ? ' svg' : '');
  return (
    <span class={cls()}>
      <Show when={src()} fallback={(p.e.name || '?').trim().charAt(0).toUpperCase()}>
        {(s) => <img src={s()} alt="" draggable={false} />}
      </Show>
    </span>
  );
}

function Detail(p: { e: Entry; live: { code: string; period: number; remaining: number } | null; onCopy: (v: string, what: string) => void; onEdit: () => void; onDelete: () => void; onFav: () => void }) {
  const [show, setShow] = createSignal(false);
  // hide the password again whenever another item is shown
  let last = '';
  const visible = () => {
    if (last !== p.e.id) { last = p.e.id; setShow(false); }
    return show();
  };
  const updated = () => (p.e.updated_us ? new Date(p.e.updated_us / 1000).toLocaleString(lang()) : '');
  // a wallet: the password is its recovery phrase, public_key its addresses
  const wallet = createMemo(() => parseAddresses(p.e.public_key));
  return (
    <div class="card">
      <div class="head">
        <Av e={p.e} lg />
        <div class="ht">
          <h1>{p.e.name}</h1>
          <div class="sub">{p.e.folder || t().item.noFolder}{p.e.kind === 'note' ? ' · ' + t().list.secureNote : ''}</div>
        </div>
        <div class="acts">
          <button class="ghost" onClick={p.onFav}>{(p.e.favorite ? '★ ' : '☆ ') + t().item.favorite}</button>
          <button class="ghost" onClick={p.onEdit}>{t().common.edit}</button>
          <button class="ghost danger" onClick={p.onDelete}>{t().common.delete}</button>
        </div>
      </div>
      <Show when={p.e.kind === 'login'}>
        <Field label={t().item.username} value={p.e.username} onCopy={() => p.onCopy(p.e.username, t().item.username)} />
        <Show
          when={wallet() && p.e.password}
          fallback={
            <Field
              label={isPrivateKey(p.e.password) ? t().item.privateKey : t().item.password}
              value={visible() ? p.e.password : p.e.password ? '••••••••••••' : ''}
              mono
              block={visible() && p.e.password.includes('\n')}
              onCopy={() => p.onCopy(p.e.password, isPrivateKey(p.e.password) ? t().item.privateKey : t().item.password)}
              extra={<button class="mini" onClick={() => setShow(!show())}>{show() ? t().common.hide : t().common.show}</button>}
            />
          }
        >
          <div class="f">
            <div class="fl">{t().item.phrase}</div>
            <div class="fv top">
              {/* numbered like a wallet app shows it, so it can be written down on paper */}
              <Show when={visible()} fallback={<span class="val mono">••••••••••••</span>}>
                <ol class="words mono">
                  <For each={p.e.password.trim().split(/\s+/)}>{(w, i) => <li><span class="wn">{i() + 1}</span>{w}</li>}</For>
                </ol>
              </Show>
              <button class="mini" onClick={() => setShow(!show())}>{show() ? t().common.hide : t().common.show}</button>
              <button class="mini" onClick={() => p.onCopy(p.e.password, t().item.phrase)}>{t().common.copy}</button>
            </div>
          </div>
        </Show>
        <Show when={wallet()} fallback={<Field label={t().item.publicKey} value={p.e.public_key} mono block onCopy={() => p.onCopy(p.e.public_key, t().item.publicKey)} />}>
          {(list) => (
            <div class="f">
              <div class="fl">{t().item.addresses}</div>
              <For each={list()}>
                {(a) => (
                  <div class="fv addr">
                    <img class="coin" src={coinLogo(a.ticker)} alt="" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
                    <span class="addr-t">{a.ticker}</span>
                    <span class="val mono">{a.address}</span>
                    <button class="mini" onClick={() => p.onCopy(a.address, t().item.address(a.ticker))}>{t().common.copy}</button>
                  </div>
                )}
              </For>
            </div>
          )}
        </Show>
        <Field label={t().item.website} value={p.e.url} />
        <Show when={p.e.totp}>
          <div class="f">
            <div class="fl">{t().item.otp}</div>
            <Show when={p.live} fallback={<div class="val">{t().item.otpBad}</div>}>
              {(l) => (
                <div class="otp">
                  <span class="otp-code" classList={{ low: l().remaining <= 5 }}>{fmtCode(l().code)}</span>
                  <span class="otp-left">{t().item.seconds(l().remaining)}</span>
                  <button class="mini" onClick={() => p.onCopy(l().code, t().item.code)}>{t().common.copy}</button>
                  <div class="otp-bar"><i style={{ width: Math.min(100, (l().remaining / l().period) * 100) + '%' }} /></div>
                </div>
              )}
            </Show>
          </div>
          <Field label={t().item.otpSecret} value={visible() ? p.e.totp : '••••••••'} mono onCopy={() => p.onCopy(p.e.totp, t().item.otpSecret)} />
        </Show>
      </Show>
      <Show when={p.e.notes}>
        <div class="f"><div class="fl">{t().item.notes}</div><pre class="notes">{p.e.notes}</pre></div>
      </Show>
      <div class="meta">{t().item.updated(updated())}</div>
    </div>
  );
}

function Field(p: { label: string; value: string; mono?: boolean; block?: boolean; onCopy?: () => void; extra?: any }) {
  return (
    <Show when={p.value}>
      <div class="f">
        <div class="fl">{p.label}</div>
        <div class="fv" classList={{ top: p.block }}>
          <Show when={p.block} fallback={<span class="val" classList={{ mono: p.mono }}>{p.value}</span>}>
            <pre class="val keytext" classList={{ mono: p.mono }}>{p.value}</pre>
          </Show>
          {p.extra}
          <Show when={p.onCopy}><button class="mini" onClick={p.onCopy}>{t().common.copy}</button></Show>
        </div>
      </div>
    </Show>
  );
}

const kinds = () => [{ value: 'login', label: t().editor.login }, { value: 'note', label: t().editor.note }];

function Editor(p: { d: Entry; set: (e: Entry) => void; busy: boolean; onSave: () => void; onCancel: () => void }) {
  const up = <K extends keyof Entry>(k: K, v: Entry[K]) => p.set({ ...p.d, [k]: v });
  // Generate opens the generator with a new password; pressed again it makes another one
  const [gen, setGen] = createSignal(false);
  const [tick, setTick] = createSignal(0);
  // the public key field stays once shown, also when its text is cleared
  const [pubShown, setPubShown] = createSignal(false);
  let before = '';
  let beforePub = '';
  const generate = () => {
    if (gen()) return setTick(tick() + 1);
    before = p.d.password;
    beforePub = p.d.public_key;
    setGen(true);
  };
  const genButton = () => <button type="button" class="ghost" onClick={generate}>{t().editor.generate}</button>;
  const isKey = () => isPrivateKey(p.d.password);
  const isWallet = () => parseAddresses(p.d.public_key) !== null;
  return (
    <div class="card">
      <div class="head">
        <div class="ht"><h1>{p.d.id ? t().editor.edit : t().editor.new}</h1></div>
        <div class="acts">
          <button class="ghost" onClick={p.onCancel}>{t().common.cancel}</button>
          <button class="primary" disabled={p.busy} onClick={p.onSave}>{t().common.save}</button>
        </div>
      </div>
      <Select label={t().editor.type} options={kinds()} value={p.d.kind} onChange={(v) => up('kind', v as Entry['kind'])} />
      <Input label={t().editor.name} value={p.d.name} onChange={(v) => up('name', v)} autofocus />
      <Input label={t().editor.folder} value={p.d.folder} onChange={(v) => up('folder', v)} />
      <Show when={p.d.kind === 'login'}>
        <Input label={t().item.username} value={p.d.username} onChange={(v) => up('username', v)} />
        {/* a key has line breaks, which a one-line field would drop */}
        <Show
          when={p.d.password.includes('\n') || isWallet()}
          fallback={<Input label={t().item.password} mono value={p.d.password} onChange={(v) => up('password', v)} onMultilinePaste={(v) => up('password', v)}>{genButton()}</Input>}
        >
          <TextArea label={isKey() ? t().item.privateKey : isWallet() ? t().item.phrase : t().item.password} mono class="keytext" rows={isWallet() ? 3 : 4} value={p.d.password} onChange={(v) => up('password', v)}>{genButton()}</TextArea>
        </Show>
        <Show when={gen()}>
          <Generator
            tick={tick()}
            previous={before}
            current={p.d.password}
            onValue={(v, pub) => {
              if (pub) setPubShown(true);
              p.set({ ...p.d, password: v, public_key: pub ?? '' });
            }}
            onRestore={() => p.set({ ...p.d, password: before, public_key: beforePub })}
            onDone={() => setGen(false)}
          />
        </Show>
        <Show when={pubShown() || p.d.public_key || isKey()}>
          <TextArea label={isWallet() ? t().item.addresses : t().item.publicKey} mono class="keytext" rows={3} value={p.d.public_key} onChange={(v) => { setPubShown(true); up('public_key', v); }} />
        </Show>
        <Input label={t().item.website} value={p.d.url} onChange={(v) => up('url', v)} />
        <Input label={t().editor.totp} mono value={p.d.totp} onChange={(v) => up('totp', v)} />
      </Show>
      <TextArea label={t().item.notes} rows={6} value={p.d.notes} onChange={(v) => up('notes', v)} />
    </div>
  );
}

function Welcome(p: {
  created: boolean;
  recovery: string | null;
  busy: boolean;
  onCreate: () => void;
  onRestore: (path: string, key: string) => Promise<string | null>;
  onDone: () => void;
  onCopy: (v: string) => void;
}) {
  const [ok, setOk] = createSignal(false);
  /** The backup file picked for "Restore from a backup", while its key is asked. */
  const [backup, setBackup] = createSignal<string | null>(null);
  const pickBackup = async () => {
    const path = await api.pickBackup();
    if (path) setBackup(path);
  };
  return (
    <div class="welcome">
      <div class="drag" data-tauri-drag-region />
      <div class="wbox">
        <img src="/logo.svg" alt="" class="wlogo" />
        <h1>KeyBook</h1>
        <Show when={!p.created} fallback={
          <>
            <p>{t().welcome.created}</p>
            <pre class="rk">{p.recovery}</pre>
            <div class="wacts">
              <button class="ghost" onClick={() => p.onCopy(p.recovery ?? '')}>{t().welcome.copyKey}</button>
            </div>
            <Checkbox label={t().welcome.stored} checked={ok()} onChange={setOk} />
            <button class="primary wide" disabled={!ok()} onClick={p.onDone}>{t().welcome.open}</button>
          </>
        }>
          <Show when={backup()} fallback={
            <>
              <p>{t().welcome.intro}</p>
              <button class="primary wide" disabled={p.busy} onClick={p.onCreate}>{t().welcome.create}</button>
              <button class="wlink" disabled={p.busy} onClick={pickBackup}>{t().recover.fromBackup}</button>
            </>
          }>
            {(path) => (
              <Recover
                intro={t().recover.backupIntro(path().split('/').pop() ?? path())}
                file={false}
                busy={p.busy}
                submit={t().recover.restoreVault}
                onRestore={(key) => p.onRestore(path(), key)}
                onBack={() => setBackup(null)}
              />
            )}
          </Show>
        </Show>
      </div>
    </div>
  );
}
