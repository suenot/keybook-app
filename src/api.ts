import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';

export type Kind = 'login' | 'note';
export interface Entry {
  id: string;
  kind: Kind;
  name: string;
  url: string;
  username: string;
  password: string;
  totp: string;
  notes: string;
  folder: string;
  favorite: boolean;
  created_us: number;
  updated_us: number;
}
export interface OtpCode { id: string; code: string; period: number; remaining: number }
export interface Status { initialized: boolean; version: string }
export type Encoding = 'hex' | 'base64url' | 'base32';
/** Mirrors keybook-core generate::Recipe (serde tag "algorithm"). */
export type Recipe =
  | { algorithm: 'random'; length: number; upper: boolean; lower: boolean; digits: boolean; symbols: boolean; symbol_set: string; avoid_ambiguous: boolean }
  | { algorithm: 'passphrase'; words: number; separator: string; capitalize: boolean; digit: boolean }
  | { algorithm: 'pin'; length: number }
  | { algorithm: 'key'; bytes: number; encoding: Encoding };
export type Algorithm = Recipe['algorithm'];
export interface Generated { value: string; bits: number }
/** Limits and defaults from keybook-core generate::spec(), the single source of the ranges. */
export interface GenSpec {
  defaults: Recipe[];
  random_length: [number, number];
  passphrase_words: [number, number];
  pin_length: [number, number];
  key_bytes: [number, number];
  separator_max: number;
  ambiguous: string;
}
export interface ImportReport { source: string; rows: number; imported: number; merged_2fa: number; duplicates: number; already_in_vault: number; skipped: number }

export const api = {
  status: () => invoke<Status>('vault_status'),
  unlock: () => invoke<void>('unlock'),
  init: () => invoke<string>('vault_init'),
  recoveryKey: () => invoke<string>('recovery_key'),
  list: () => invoke<Entry[]>('list_entries'),
  save: (entry: Entry) => invoke<Entry>('save_entry', { entry }),
  remove: (id: string) => invoke<void>('delete_entry', { id }),
  importFile: (path: string) => invoke<ImportReport>('import_file', { path }),
  exportVault: (format: string, path: string) => invoke<number>('export_vault', { format, path }),
  generate: (recipe: Recipe) => invoke<Generated>('generate_password', { recipe }),
  generatorSpec: () => invoke<GenSpec>('generator_spec'),
  totpCodes: (items: { id: string; totp: string }[]) => invoke<OtpCode[]>('totp_codes', { items }),
  pickFile: async () => {
    const p = await open({ multiple: false, filters: [{ name: 'Password export', extensions: ['csv', 'json', 'txt'] }] });
    return typeof p === 'string' ? p : null;
  },
  pickSave: async (name: string) => {
    const p = await save({ defaultPath: name });
    return typeof p === 'string' ? p : null;
  },
};

export const blankEntry = (): Entry => ({
  id: '', kind: 'login', name: '', url: '', username: '', password: '', totp: '', notes: '',
  folder: '', favorite: false, created_us: 0, updated_us: 0,
});
