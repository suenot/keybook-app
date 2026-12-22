import { For, Show, createSignal } from 'solid-js';
import type { Mode, Period, Policy } from './api';
import { errText, t } from './i18n';
import en from './i18n/en';
import { Input, Select } from './ui';

const PERIODS: Period[] = ['every', '1h', '8h', '24h', 'restart'];
const periods = () => PERIODS.map((p) => ({ value: p, label: t().protect.periods[p] }));

/** How often KeyBook asks for the password and the fingerprint. */
export function Protection(p: {
  policy: Policy;
  /** The key is in a file locked with a password. Without one only the fingerprint is asked. */
  password: boolean;
  busy: boolean;
  /** Rejects with the backend's error. */
  onChange: (policy: Policy, password?: string) => Promise<void>;
}) {
  const [err, setErr] = createSignal('');
  const [saving, setSaving] = createSignal(false);
  /** The choice that waits for the password: this Mac has no fingerprint sensor to confirm it. */
  const [waiting, setWaiting] = createSignal<Policy | null>(null);
  const [pw, setPw] = createSignal('');
  const off = () => p.busy || saving();

  /** Manual and Balanced differ only in the password, so without one a single row stands for both. */
  const modes = (): Mode[] => (p.password ? ['manual', 'balanced', 'auto', 'custom'] : [p.policy.mode === 'manual' ? 'manual' : 'balanced', 'auto', 'custom']);
  const note = (m: Mode) => (p.password ? t().protect.modes[m].note : t().protect.modes[m].finger);

  const cancel = () => {
    setWaiting(null);
    setPw('');
    setErr('');
  };
  const change = async (next: Policy, password?: string) => {
    setErr('');
    setSaving(true);
    try {
      await p.onChange(next, password);
      cancel();
    } catch (e) {
      if (String(e) === en.errors.needsPassword) setWaiting(next);
      else setErr(errText(e));
      setPw('');
    }
    setSaving(false);
  };
  const pick = (mode: Mode) => {
    if (mode === p.policy.mode) return cancel();
    void change({ ...p.policy, mode });
  };
  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const w = waiting();
    if (w && pw() && !off()) void change(w, pw());
  };

  return (
    <>
      <div class="sheet-sub" id="ask-often">{t().protect.title}</div>
      <div class="sheet-list" role="radiogroup" aria-labelledby="ask-often">
        <For each={modes()}>
          {(m) => (
            <button class="opt pick" classList={{ on: p.policy.mode === m }} role="radio" aria-checked={p.policy.mode === m} disabled={off()} onClick={() => pick(m)}>
              <span class="opt-dot" />
              <span class="opt-t">
                <span class="opt-n">{t().protect.modes[m].name}</span>
                <span class="opt-d">{note(m)}</span>
              </span>
            </button>
          )}
        </For>
      </div>
      <Show when={p.policy.mode === 'custom'}>
        <div class="ask-own">
          <Show when={p.password}>
            <Select label={t().protect.password} options={periods()} value={p.policy.password} disabled={off()} onChange={(v) => v !== p.policy.password && void change({ ...p.policy, password: v as Period })} />
          </Show>
          <Select label={t().protect.fingerprint} options={periods()} value={p.policy.fingerprint} disabled={off()} onChange={(v) => v !== p.policy.fingerprint && void change({ ...p.policy, fingerprint: v as Period })} />
        </div>
      </Show>
      <Show when={waiting()}>
        <form class="sheet-form" onSubmit={submit}>
          <p class="opt-d">{t().protect.confirm}</p>
          <Input aria-label={t().lock.passwordLabel} type="password" value={pw()} onChange={setPw} autofocus />
          <div class="sheet-acts end">
            <button type="button" class="ghost" disabled={off()} onClick={cancel}>{t().common.cancel}</button>
            <button type="submit" class="primary" disabled={off() || !pw()}>{t().protect.apply}</button>
          </div>
        </form>
      </Show>
      <Show when={err()}>
        <p class="sheet-err ask-err" role="alert">{err()}</p>
      </Show>
      <div class="sheet-note">{t().protect.note}</div>
    </>
  );
}
