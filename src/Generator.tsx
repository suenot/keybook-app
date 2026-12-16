import { Show, createEffect, createSignal, on, onMount } from 'solid-js';
import { api, type Algorithm, type GenSpec, type Generated, type Recipe } from './api';
import { Input, Segmented, SliderField, Switch, Toggles } from './ui';
import { coinLogo } from './wallet';

const STORE = 'keybook.generator';
const ORDER: Algorithm[] = ['random', 'passphrase', 'pin', 'key', 'rsa', 'seed'];
// the tabs: RSA key pairs live under Key
const TABS: Algorithm[] = ['random', 'passphrase', 'pin', 'key', 'seed'];
const NAMES: Record<Algorithm, string> = { random: 'Characters', passphrase: 'Words', pin: 'PIN', key: 'Key', rsa: 'Key', seed: 'Wallet' };
const PUBLIC_FORMATS = [{ value: 'pem', label: 'PEM' }, { value: 'openssh', label: 'OpenSSH' }];
// key type value of random bytes; RSA types are their sizes
const BYTES = 'bytes';
const SEPARATORS: [string, string][] = [['-', '-'], ['.', '.'], ['_', '_'], [' ', 'Space'], ['', 'None']];
const ENCODINGS = ['hex', 'base64url', 'base32'] as const;
// a toggle group item needs a non-empty value; this one stands for "no separator"
const NONE = 'none';
// the symbol set toggle that opens the field for an own set
const CUSTOM = 'custom';

type Recipes = Record<Algorithm, Recipe>;
type Saved = { v?: number; algorithm?: Algorithm; key?: Algorithm; recipes?: Partial<Recipes>; custom?: string };
// 2: the default password became 18 characters with the Basic symbols (0.12.0); older saved Characters settings make way for it once
const SAVED_V = 2;

let specLoad: Promise<GenSpec> | null = null;
const loadSpec = () => (specLoad ??= api.generatorSpec());

const readSaved = (): Saved => {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Saved;
    if ((s.v ?? 1) < SAVED_V && s.recipes) delete s.recipes.random;
    return s;
  } catch {
    return {};
  }
};

/** Words for the entropy of a generated password, by bits. */
export const strength = (bits: number) =>
  bits < 40 ? { label: 'Weak', level: 'weak' } : bits < 64 ? { label: 'Fair', level: 'fair' } : bits < 100 ? { label: 'Strong', level: 'strong' } : { label: 'Very strong', level: 'strong' };

/**
 * Generator panel under the password field. The value is made by keybook-core (OS secure random)
 * and written straight into the field; every change of a setting makes a new one. Settings are
 * remembered per Mac user in localStorage; they are not secrets.
 */
export function Generator(p: { tick: number; previous: string; current: string; onValue: (v: string, publicKey?: string) => void; onRestore: () => void; onDone: () => void }) {
  const saved = readSaved();
  const [spec, setSpec] = createSignal<GenSpec | null>(null);
  const [alg, setAlg] = createSignal<Algorithm>(saved.algorithm && ORDER.includes(saved.algorithm) ? saved.algorithm : 'random');
  const [recipes, setRecipes] = createSignal<Recipes | null>(null);
  // the Key tab remembers whether it last made random bytes or an RSA pair
  const [keyAlg, setKeyAlg] = createSignal<Algorithm>(saved.algorithm === 'rsa' || saved.key === 'rsa' ? 'rsa' : 'key');
  const [made, setMade] = createSignal<Generated | null>(null);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal('');

  // only the newest request may write the field; an RSA key can finish after a later quick one
  let seq = 0;
  const run = async () => {
    const r = recipes()?.[alg()];
    if (!r) return;
    const my = ++seq;
    setBusy(true);
    try {
      const g = await api.generate(r);
      if (my !== seq) return;
      setError('');
      setMade(g);
      p.onValue(g.value, g.public_key);
    } catch (e) {
      if (my === seq) setError(String(e));
    } finally {
      if (my === seq) setBusy(false);
    }
  };

  onMount(async () => {
    try {
      const s = await loadSpec();
      const merged = {} as Recipes;
      for (const d of s.defaults) merged[d.algorithm] = { ...d, ...(saved.recipes?.[d.algorithm] ?? {}), algorithm: d.algorithm } as Recipe;
      setSpec(s);
      setRecipes(merged);
      await run();
    } catch (e) {
      setError(String(e));
    }
  });
  // the Generate button next to the field asks for a new value
  createEffect(on(() => p.tick, () => void run(), { defer: true }));

  const [customSet, setCustomSet] = createSignal(saved.custom ?? '');
  const persist = () => localStorage.setItem(STORE, JSON.stringify({ v: SAVED_V, algorithm: alg(), key: keyAlg(), recipes: recipes(), custom: customSet() }));
  const cur = () => recipes()?.[alg()] as Record<string, unknown> | undefined;
  const num = (k: string) => Number(cur()?.[k] ?? 0);
  const flag = (k: string) => Boolean(cur()?.[k]);
  const str = (k: string) => String(cur()?.[k] ?? '');
  const set = (k: string, v: unknown) => {
    const a = alg();
    setRecipes((prev) => (prev ? { ...prev, [a]: { ...prev[a], [k]: v } as Recipe } : prev));
    persist();
    void run();
  };
  const tab = () => (alg() === 'rsa' ? 'key' : alg());
  const pick = (a: Algorithm) => {
    if (a === tab()) return;
    setAlg(a === 'key' ? keyAlg() : a);
    persist();
    void run();
  };
  const keyType = () => (alg() === 'rsa' ? String(num('size')) : BYTES);
  const pickKeyType = (v: string) => {
    if (v === keyType()) return;
    const a: Algorithm = v === BYTES ? 'key' : 'rsa';
    if (a === 'rsa') setRecipes((prev) => (prev ? { ...prev, rsa: { ...prev.rsa, size: Number(v) } as Recipe } : prev));
    setAlg(a);
    setKeyAlg(a);
    persist();
    void run();
  };

  // character sets: the last one that is on cannot be turned off
  const sets = [['upper', 'A–Z'], ['lower', 'a–z'], ['digits', '0–9'], ['symbols', '!#$']] as const;
  const setsOn = () => sets.filter(([k]) => flag(k)).length;
  const sw = strength;

  const algOptions = TABS.map((a) => ({ value: a, label: NAMES[a] }));
  // symbol sets: a ready one in one click; Custom opens the field and keeps its own set apart
  const [customOn, setCustomOn] = createSignal(false);
  const preset = () => spec()?.symbol_presets.find((s) => s.symbols === str('symbol_set'));
  const presetId = () => (customOn() || !preset() ? CUSTOM : preset()!.id);
  const pickPreset = (v: string) => {
    if (v === presetId()) return;
    if (v === CUSTOM) {
      setCustomOn(true);
      if (customSet() && customSet() !== str('symbol_set')) set('symbol_set', customSet());
      return;
    }
    const s = spec()?.symbol_presets.find((x) => x.id === v);
    if (!s) return;
    setCustomOn(false);
    set('symbol_set', s.symbols);
  };
  const editCustom = (v: string) => {
    setCustomSet(v);
    set('symbol_set', v);
  };

  // coins whose first address is shown; kept in the order of the spec
  const chains = () => (cur()?.chains as string[] | undefined) ?? [];
  const setChains = (on: string[]) => set('chains', (spec()?.chains ?? []).map((c) => c.id).filter((id) => on.includes(id)));
  const evmNote = () => (chains().includes('eth') ? spec()?.chains.find((c) => c.id === 'eth')?.note : undefined);

  const setsValue = () => sets.filter(([k]) => flag(k)).map(([k]) => k as string);
  // several flags in one change, so a toggle group makes one new password, not four
  const setSets = (on: string[]) => {
    const a = alg();
    setRecipes((prev) => {
      if (!prev) return prev;
      const next = { ...prev[a] } as Record<string, unknown>;
      for (const [k] of sets) next[k] = on.includes(k);
      return { ...prev, [a]: next as Recipe };
    });
    persist();
    void run();
  };

  return (
    <div class="gen">
      <div class="gen-top">
        <Segmented label="Kind of password" options={algOptions} value={tab()} onChange={(v) => pick(v as Algorithm)} />
        <button type="button" class="ghost" onClick={p.onDone}>Done</button>
      </div>

      <Show when={busy() && alg() === 'rsa'} fallback={
      <Show when={made()}>
        {(m) => (
          <div class="meter" data-level={sw(m().bits).level}>
            <div class="meter-bar"><i style={{ width: Math.min(100, (m().bits / 128) * 100) + '%' }} /></div>
            <span class="meter-t">{sw(m().bits).label}, {Math.round(m().bits)} bits</span>
          </div>
        )}
      </Show>
      }>
        <div class="meter" aria-live="polite">
          <div class="meter-bar busy"><i /></div>
          <span class="meter-t">Making an RSA {num('size')} key…</span>
        </div>
      </Show>

      <Show when={spec() && recipes()}>
        <Show when={alg() === 'random'}>
          <SliderField label="Length" min={spec()!.random_length[0]} max={spec()!.random_length[1]} value={num('length')} onChange={(v) => set('length', v)} />
          <div class="gr">
            <span class="gl">Characters</span>
            <Toggles
              label="Characters"
              multiple
              options={sets.map(([k, t]) => ({ value: k, label: t, mono: true, disabled: flag(k) && setsOn() === 1 }))}
              value={setsValue()}
              onChange={setSets}
            />
          </div>
          <Show when={flag('symbols')}>
            <div class="gr">
              <span class="gl">Symbols</span>
              <Toggles
                label="Symbols"
                options={[...spec()!.symbol_presets.map((s) => ({ value: s.id, label: s.name })), { value: CUSTOM, label: 'Custom' }]}
                value={presetId()}
                onChange={pickPreset}
              />
            </div>
            <div class="gr">
              <span />
              <Show
                when={presetId() === CUSTOM}
                fallback={
                  <div class="symset">
                    <span class="mono symset-chars">{preset()?.symbols}</span>
                    <span class="gnote">{preset()?.note}</span>
                  </div>
                }
              >
                <Input aria-label="Custom symbols" mono class="gr-input" value={str('symbol_set')} onChange={editCustom} />
              </Show>
            </div>
          </Show>
          <Switch
            label={<>Leave out look-alikes <span class="mono dim">{spec()!.ambiguous.split('').join(' ')}</span></>}
            checked={flag('avoid_ambiguous')}
            onChange={(v) => set('avoid_ambiguous', v)}
          />
        </Show>

        <Show when={alg() === 'passphrase'}>
          <SliderField label="Words" min={spec()!.passphrase_words[0]} max={spec()!.passphrase_words[1]} value={num('words')} onChange={(v) => set('words', v)} />
          <div class="gr">
            <span class="gl">Separator</span>
            <Toggles
              label="Separator"
              options={SEPARATORS.map(([s, t]) => ({ value: s === '' ? NONE : s, label: t, mono: s.trim() !== '' }))}
              value={str('separator') === '' ? NONE : str('separator')}
              onChange={(v) => set('separator', v === NONE ? '' : v)}
            />
          </div>
          <Switch label="Capital first letters" checked={flag('capitalize')} onChange={(v) => set('capitalize', v)} />
          <Switch label="Add a digit" checked={flag('digit')} onChange={(v) => set('digit', v)} />
          <p class="gnote">Words from the EFF list of 7,776.</p>
        </Show>

        <Show when={alg() === 'pin'}>
          <SliderField label="Digits" min={spec()!.pin_length[0]} max={spec()!.pin_length[1]} value={num('length')} onChange={(v) => set('length', v)} />
        </Show>

        <Show when={tab() === 'key'}>
          <div class="gr">
            <span class="gl">Type</span>
            <Toggles
              label="Key type"
              options={[{ value: BYTES, label: 'Random' }, ...spec()!.rsa_sizes.map((s) => ({ value: String(s), label: 'RSA ' + s }))]}
              value={keyType()}
              onChange={pickKeyType}
            />
          </div>
        </Show>

        <Show when={alg() === 'rsa'}>
          <div class="gr">
            <span class="gl">Public key</span>
            <Toggles label="Public key format" options={PUBLIC_FORMATS} value={str('public_format')} onChange={(v) => set('public_format', v)} />
          </div>
          <p class="gnote">The private key goes into the password field, the public key into its own field below.</p>
        </Show>

        <Show when={alg() === 'seed'}>
          <div class="gr">
            <span class="gl">Words</span>
            <Toggles label="Words" options={spec()!.seed_words.map((n) => ({ value: String(n), label: String(n) }))} value={String(num('words'))} onChange={(v) => set('words', Number(v))} />
          </div>
          <div class="gr">
            <span class="gl">Coins</span>
            <Toggles
              label="Coins"
              multiple
              options={spec()!.chains.map((c) => ({ value: c.id, label: c.ticker, icon: coinLogo(c.ticker), title: `${c.name}, ${c.path}. ${c.note}` }))}
              value={chains()}
              onChange={setChains}
            />
          </div>
          <p class="gnote">The phrase goes into the password field, the addresses into the field below. Enter the phrase in any wallet app to open the same addresses; no extra passphrase is set.</p>
          <Show when={evmNote()}><p class="gnote">ETH: {evmNote()}</p></Show>
        </Show>

        <Show when={alg() === 'key'}>
          <SliderField label="Bytes" min={spec()!.key_bytes[0]} max={spec()!.key_bytes[1]} step={8} value={num('bytes')} onChange={(v) => set('bytes', v)} />
          <div class="gr">
            <span class="gl">Format</span>
            <Toggles label="Format" options={ENCODINGS.map((e) => ({ value: e, label: e, mono: true }))} value={str('encoding')} onChange={(v) => set('encoding', v)} />
          </div>
        </Show>
      </Show>

      <Show when={error()}><p class="gerr">{error()}</p></Show>
      <Show when={p.previous && p.current !== p.previous}>
        <button type="button" class="linkish" onClick={p.onRestore}>Put back the previous password</button>
      </Show>
    </div>
  );
}
