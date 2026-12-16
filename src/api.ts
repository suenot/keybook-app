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
  /** public half of a key pair whose private key is the password; not secret */
  public_key: string;
  folder: string;
  favorite: boolean;
  created_us: number;
  updated_us: number;
}
export interface OtpCode { id: string; code: string; period: number; remaining: number }
export interface Status { initialized: boolean; version: string }
export type Encoding = 'hex' | 'base64url' | 'base32';
export type PublicFormat = 'pem' | 'openssh';
/** Mirrors keybook-core generate::Recipe (serde tag "algorithm"). */
export type Recipe =
  | { algorithm: 'random'; length: number; upper: boolean; lower: boolean; digits: boolean; symbols: boolean; symbol_set: string; avoid_ambiguous: boolean }
  | { algorithm: 'passphrase'; words: number; separator: string; capitalize: boolean; digit: boolean }
  | { algorithm: 'pin'; length: number }
  | { algorithm: 'key'; bytes: number; encoding: Encoding }
  | { algorithm: 'rsa'; size: number; public_format: PublicFormat };
export type Algorithm = Recipe['algorithm'];
/** For rsa: value is the private key (PKCS#8 PEM), public_key the public key, bits the security strength. */
export interface Generated { value: string; bits: number; public_key?: string }
/** Limits and defaults from keybook-core generate::spec(), the single source of the ranges. */
/** A ready symbol set, for sites that accept only some special characters. */
export interface SymbolPreset { id: string; name: string; symbols: string; note: string }
export interface GenSpec {
  defaults: Recipe[];
  random_length: [number, number];
  passphrase_words: [number, number];
  pin_length: [number, number];
  key_bytes: [number, number];
  rsa_sizes: number[];
  symbol_presets: SymbolPreset[];
  separator_max: number;
  ambiguous: string;
}
/** Where the vault key is kept (keybook-core identity::StoreInfo). */
export interface KeyStore { kind: 'keychain' | 'file'; path: string | null; file: string; fixed: boolean }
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
  keyStore: () => invoke<KeyStore>('key_store'),
  moveKey: (to: KeyStore['kind']) => invoke<KeyStore>('move_key', { to }),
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
  id: '', kind: 'login', name: '', url: '', username: '', password: '', totp: '', notes: '', public_key: '',
  folder: '', favorite: false, created_us: 0, updated_us: 0,
});
