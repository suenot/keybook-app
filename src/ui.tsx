import { For, Show, onMount, splitProps, type JSX } from 'solid-js';
import * as KButton from '@kobalte/core/button';
import * as KCheckbox from '@kobalte/core/checkbox';
import * as KNumber from '@kobalte/core/number-field';
import * as KSegmented from '@kobalte/core/segmented-control';
import * as KSelect from '@kobalte/core/select';
import * as KSlider from '@kobalte/core/slider';
import * as KSwitch from '@kobalte/core/switch';
import * as KText from '@kobalte/core/text-field';
import * as KToggle from '@kobalte/core/toggle-group';

/*
 * Form controls of the app, in the shadcn style on Kobalte primitives (the Radix of SolidJS):
 * keyboard, focus and ARIA come from Kobalte, the look from styles.css (.ui-*) and the theme.
 */

const Chevron = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
);
const Check = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
);

type InputProps = {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  mono?: boolean;
  placeholder?: string;
  autofocus?: boolean;
  class?: string;
  'aria-label'?: string;
  type?: string;
  /** controls shown at the right end of the field, such as a Generate button */
  children?: JSX.Element;
  /** a pasted text with line breaks replaces the value whole (a one-line field would drop the breaks) */
  onMultilinePaste?: (text: string) => void;
};

/** One-line text field with an optional label above it. */
export function Input(p: InputProps) {
  let field: HTMLInputElement | undefined;
  onMount(() => { if (p.autofocus) field?.focus(); }); // the attribute alone works only while nothing had the focus yet
  return (
    <KText.Root class={'ui-field ' + (p.class ?? '')} value={p.value} onChange={p.onChange}>
      <Show when={p.label}><KText.Label class="ui-label">{p.label}</KText.Label></Show>
      <div class="ui-row">
        <KText.Input
          ref={field}
          class="ui-input"
          classList={{ mono: p.mono }}
          type={p.type ?? 'text'}
          placeholder={p.placeholder}
          aria-label={p['aria-label']}
          autocomplete="off"
          spellcheck={false}
          onPaste={(e: ClipboardEvent) => {
            const t = e.clipboardData?.getData('text/plain') ?? '';
            if (p.onMultilinePaste && t.includes('\n')) {
              e.preventDefault();
              p.onMultilinePaste(t);
            }
          }}
        />
        {p.children}
      </div>
    </KText.Root>
  );
}

/** Multi-line text field that grows with its text. */
export function TextArea(p: { label: string; value: string; onChange: (v: string) => void; rows?: number; mono?: boolean; autofocus?: boolean; class?: string; children?: JSX.Element }) {
  let field: HTMLTextAreaElement | undefined;
  onMount(() => { if (p.autofocus) field?.focus(); });
  return (
    <KText.Root class={'ui-field ' + (p.class ?? '')} value={p.value} onChange={p.onChange}>
      <KText.Label class="ui-label">{p.label}</KText.Label>
      <div class="ui-row ui-row-top">
        <KText.TextArea ref={field} class="ui-input ui-textarea" classList={{ mono: p.mono }} rows={p.rows ?? 5} autoResize spellcheck={false} />
        {p.children}
      </div>
    </KText.Root>
  );
}

export type Option = { value: string; label: string; icon?: string };

/** A small picture before an option's text; hidden when it does not load, the text stays. */
const OptionIcon = (p: { src?: string }) => (
  <Show when={p.src}>{(s) => <img class="ui-option-icon" src={s()} alt="" draggable={false} onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />}</Show>
);

/** Drop-down choice of one option. */
export function Select(p: { label: string; options: Option[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const current = () => p.options.find((o) => o.value === p.value) ?? null;
  return (
    <KSelect.Root<Option>
      class="ui-field"
      options={p.options}
      optionValue="value"
      optionTextValue="label"
      value={current()}
      onChange={(o) => o && p.onChange(o.value)}
      disabled={p.disabled}
      disallowEmptySelection
      gutter={4}
      sameWidth
      itemComponent={(ip) => (
        <KSelect.Item item={ip.item} class="ui-option">
          <KSelect.ItemLabel class="ui-option-label"><OptionIcon src={ip.item.rawValue.icon} />{ip.item.rawValue.label}</KSelect.ItemLabel>
          <KSelect.ItemIndicator class="ui-option-check"><Check /></KSelect.ItemIndicator>
        </KSelect.Item>
      )}
    >
      <KSelect.Label class="ui-label">{p.label}</KSelect.Label>
      <KSelect.Trigger class="ui-input ui-trigger">
        <KSelect.Value<Option> class="ui-option-label">{(s) => <><OptionIcon src={s.selectedOption()?.icon} />{s.selectedOption()?.label}</>}</KSelect.Value>
        <KSelect.Icon class="ui-trigger-icon"><Chevron /></KSelect.Icon>
      </KSelect.Trigger>
      <KSelect.Portal>
        <KSelect.Content class="ui-popover">
          <KSelect.Listbox class="ui-listbox" />
        </KSelect.Content>
      </KSelect.Portal>
    </KSelect.Root>
  );
}

/** On/off setting with its label on the left. */
export function Switch(p: { label: JSX.Element; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <KSwitch.Root class="ui-switch" checked={p.checked} onChange={p.onChange}>
      <KSwitch.Input />
      <KSwitch.Label class="ui-switch-label">{p.label}</KSwitch.Label>
      <KSwitch.Control class="ui-switch-control"><KSwitch.Thumb class="ui-switch-thumb" /></KSwitch.Control>
    </KSwitch.Root>
  );
}

/** Tick box for a confirmation. */
export function Checkbox(p: { label: JSX.Element; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <KCheckbox.Root class="ui-checkbox" checked={p.checked} onChange={p.onChange}>
      <KCheckbox.Input />
      <KCheckbox.Control class="ui-checkbox-control"><KCheckbox.Indicator><Check /></KCheckbox.Indicator></KCheckbox.Control>
      <KCheckbox.Label class="ui-checkbox-label">{p.label}</KCheckbox.Label>
    </KCheckbox.Root>
  );
}

/** Segmented control: one of a few options, all visible. */
export function Segmented(p: { label: string; options: Option[]; value: string; onChange: (v: string) => void }) {
  return (
    <KSegmented.Root class="ui-seg" value={p.value} onChange={p.onChange} aria-label={p.label}>
      <KSegmented.Indicator class="ui-seg-indicator" />
      <div class="ui-seg-items" role="presentation">
        <For each={p.options}>
          {(o) => (
            <KSegmented.Item value={o.value} class="ui-seg-item">
              <KSegmented.ItemInput />
              <KSegmented.ItemLabel class="ui-seg-label">{o.label}</KSegmented.ItemLabel>
            </KSegmented.Item>
          )}
        </For>
      </div>
    </KSegmented.Root>
  );
}

type ToggleOption = Option & { mono?: boolean; disabled?: boolean; icon?: string; title?: string };

/** Row of toggle buttons; one pressed, or several with `multiple`. */
export function Toggles(
  p: { label: string; options: ToggleOption[] } & ({ multiple: true; value: string[]; onChange: (v: string[]) => void } | { multiple?: false; value: string; onChange: (v: string) => void }),
) {
  const [, rest] = splitProps(p, ['label']);
  const items = () => (
    <For each={p.options}>
      {(o) => (
        <KToggle.Item value={o.value} class="ui-toggle" classList={{ mono: o.mono }} disabled={o.disabled} title={o.title}>
          <Show when={o.icon}>
            {/* a logo that cannot load (offline) leaves just the text */}
            <img class="ui-toggle-ico" src={o.icon} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
          </Show>
          {o.label}
        </KToggle.Item>
      )}
    </For>
  );
  return rest.multiple ? (
    <KToggle.Root class="ui-toggles" multiple value={rest.value} onChange={(v) => v.length && rest.onChange(v)} aria-label={p.label}>
      {items()}
    </KToggle.Root>
  ) : (
    <KToggle.Root class="ui-toggles" value={rest.value} onChange={(v) => v != null && (rest.onChange as (v: string) => void)(v)} aria-label={p.label}>
      {items()}
    </KToggle.Root>
  );
}

/** Slider with a number box; the value always stays inside min..max. */
export function SliderField(p: { label: string; min: number; max: number; step?: number; value: number; onChange: (v: number) => void }) {
  const ok = (v: number) => Number.isInteger(v) && v >= p.min && v <= p.max;
  return (
    <KSlider.Root
      class="ui-slider"
      value={[p.value]}
      minValue={p.min}
      maxValue={p.max}
      step={p.step ?? 1}
      onChange={(v) => v[0] !== p.value && p.onChange(v[0])}
    >
      <KSlider.Label class="ui-slider-label">{p.label}</KSlider.Label>
      <KSlider.Track class="ui-slider-track">
        <KSlider.Fill class="ui-slider-fill" />
        <KSlider.Thumb class="ui-slider-thumb"><KSlider.Input /></KSlider.Thumb>
      </KSlider.Track>
      <KNumber.Root
        class="ui-number"
        rawValue={p.value}
        minValue={p.min}
        maxValue={p.max}
        formatOptions={{ useGrouping: false, maximumFractionDigits: 0 }}
        onRawValueChange={(v) => ok(v) && v !== p.value && p.onChange(v)}
      >
        <KNumber.Input class="ui-input ui-number-input" aria-label={p.label} />
      </KNumber.Root>
    </KSlider.Root>
  );
}

/** Square icon button with a drawn plus, centered exactly (a text "+" sits on the font's math axis, below center). */
export function PlusButton(p: { title: string; onClick: () => void; class?: string }) {
  return (
    <KButton.Root class={'ui-icon-btn ' + (p.class ?? '')} title={p.title} aria-label={p.title} onClick={p.onClick}>
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <path d="M7 1.5v11M1.5 7h11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none" />
      </svg>
    </KButton.Root>
  );
}

/** Icon-only button; the label goes to the tooltip and to screen readers. */
export function IconButton(p: { title: string; onClick: () => void; disabled?: boolean; class?: string; children: JSX.Element }) {
  return (
    <KButton.Root class={'ui-icon-btn ' + (p.class ?? '')} title={p.title} aria-label={p.title} disabled={p.disabled} onClick={p.onClick}>
      {p.children}
    </KButton.Root>
  );
}

const iconProps = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': true } as const;
/** Arrow down into a tray. */
export const ImportIcon = () => (
  <svg {...iconProps}><path d="M8 2.5v7.5M4.75 6.75L8 10l3.25-3.25M2.75 10.5v1.75c0 .55.45 1 1 1h8.5c.55 0 1-.45 1-1V10.5" /></svg>
);
/** Arrow up out of a tray. */
export const ExportIcon = () => (
  <svg {...iconProps}><path d="M8 10V2.5M4.75 5.75L8 2.5l3.25 3.25M2.75 10.5v1.75c0 .55.45 1 1 1h8.5c.55 0 1-.45 1-1V10.5" /></svg>
);
/** Closed padlock. */
export const LockIcon = () => (
  <svg {...iconProps}><rect x="3" y="7.25" width="10" height="6.75" rx="1.5" /><path d="M5.25 7.25V5.5a2.75 2.75 0 0 1 5.5 0v1.75" /></svg>
);
/** Eight-tooth gear. */
export const GearIcon = () => (
  <svg {...iconProps} stroke-width={1.3}><path d="M6.81 2.84L6.90 1.09L9.10 1.09L9.19 2.84A5.3 5.3 0 0 1 10.81 3.51L10.81 3.51L12.11 2.34L13.66 3.89L12.49 5.19A5.3 5.3 0 0 1 13.16 6.81L13.16 6.81L14.91 6.90L14.91 9.10L13.16 9.19A5.3 5.3 0 0 1 12.49 10.81L12.49 10.81L13.66 12.11L12.11 13.66L10.81 12.49A5.3 5.3 0 0 1 9.19 13.16L9.19 13.16L9.10 14.91L6.90 14.91L6.81 13.16A5.3 5.3 0 0 1 5.19 12.49L5.19 12.49L3.89 13.66L2.34 12.11L3.51 10.81A5.3 5.3 0 0 1 2.84 9.19L2.84 9.19L1.09 9.10L1.09 6.90L2.84 6.81A5.3 5.3 0 0 1 3.51 5.19L3.51 5.19L2.34 3.89L3.89 2.34L5.19 3.51A5.3 5.3 0 0 1 6.81 2.84Z" /><circle cx="8" cy="8" r="2.1" /></svg>
);
