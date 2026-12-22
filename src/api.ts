import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { t } from './i18n';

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
/** password: the key is in a file locked with a password; open: another KeyBook program was given that password
 *  already, so the fingerprint is enough; plain_file: the unlocked key file of 0.10.0. */
export interface Status { initialized: boolean; version: string; password: boolean; open: boolean; plain_file: boolean }
/** How often KeyBook asks (keybook-core policy). The periods can be chosen only in the custom mode. */
export type Mode = 'manual' | 'balanced' | 'auto' | 'custom';
export type Period = 'every' | '1h' | '8h' | '24h' | 'restart';
export interface Policy { mode: Mode; password: Period; fingerprint: Period }
export type Encoding = 'hex' | 'base64url' | 'base32';
export type PublicFormat = 'pem' | 'openssh';
/** Mirrors keybook-core generate::Recipe (serde tag "algorithm"). */
export type Recipe =
  | { algorithm: 'random'; length: number; upper: boolean; lower: boolean; digits: boolean; symbols: boolean; symbol_set: string; avoid_ambiguous: boolean }
  | { algorithm: 'passphrase'; words: number; separator: string; capitalize: boolean; digit: boolean }
  | { algorithm: 'pin'; length: number }
  | { algorithm: 'key'; bytes: number; encoding: Encoding }
  | { algorithm: 'rsa'; size: number; public_format: PublicFormat }
  | { algorithm: 'seed'; words: number; chains: string[] };
export type Algorithm = Recipe['algorithm'];
/** For rsa: value is the private key (PKCS#8 PEM), public_key the public key, bits the security strength.
 *  For seed: value is the BIP39 recovery phrase, public_key one "TICKER address" line per chain. */
export interface Generated { value: string; bits: number; public_key?: string }
/** Limits and defaults from keybook-core generate::spec(), the single source of the ranges. */
/** A ready symbol set, for sites that accept only some special characters. */
export interface SymbolPreset { id: string; name: string; symbols: string; note: string }
/** A coin whose first address a recovery phrase can show (keybook-core seed::ChainInfo). */
export interface ChainInfo { id: string; ticker: string; name: string; path: string; note: string }
export interface GenSpec {
  defaults: Recipe[];
  random_length: [number, number];
  passphrase_words: [number, number];
  pin_length: [number, number];
  key_bytes: [number, number];
  rsa_sizes: number[];
  symbol_presets: SymbolPreset[];
  seed_words: number[];
  chains: ChainInfo[];
  separator_max: number;
  ambiguous: string;
}
/** Where the vault key is kept (keybook-core identity::StoreInfo). */
export interface KeyStore { kind: 'keychain' | 'file'; path: string | null; file: string; fixed: boolean; locked: boolean }
/** A restored vault key: where it went, and old key copies set aside to make room (keybook-core vault::Restored). */
export interface Restored { store: KeyStore; kept: string[] }
/** A finished change of the vault key. The warning says that other KeyBook programs could not be locked. */
export interface KeyChanged<T> { done: T; warning: string | null }
/** How the automatic backups to one place go (keybook-core backup::Report). ok_us is the last good copy. */
export interface BackupReport {
  /** The folder, or the address of the bucket. */
  place: string;
  ok_us: number;
  error: string | null;
  warning: string | null;
  /** No good copy for 7 days. */
  late: boolean;
  /** The vault changed since the last copy. */
  waiting: boolean;
}
export interface BackupReports { folder: BackupReport | null; bucket: BackupReport | null }
/** A place to turn on, or null to turn it off. The access key goes into the vault as a login called name. */
export type BackupPlace = { folder: string | null } | { bucket: { address: string; key_id: string; secret: string; name: string } | null };
export interface ImportReport { source: string; rows: number; imported: number; merged_2fa: number; duplicates: number; already_in_vault: number; skipped: number }

export const api = {
  status: () => invoke<Status>('vault_status'),
  unlock: () => invoke<void>('unlock'),
  unlockPassword: (password: string) => invoke<void>('unlock_password', { password }),
  /** null where the mode cannot be chosen (an AppImage has no agent). */
  protection: () => invoke<Policy | null>('protection'),
  /** Returns what is in force now. The password only after "KeyBook needs your password". */
  setProtection: (policy: Policy, password?: string) => invoke<Policy | null>('set_protection', { policy, password: password ?? null }),
  /** null where there are no automatic backups (an AppImage has no agent). */
  backups: () => invoke<BackupReports | null>('backups'),
  /** The first place needs the recovery key; the password only after "KeyBook needs your password". */
  setBackup: (place: BackupPlace, recovery?: string, password?: string) =>
    invoke<BackupReports | null>('set_backup', { place, recovery: recovery ?? null, password: password ?? null }),
  /** Resolves also when a copy failed: the report of that place has the error. */
  backUpNow: () => invoke<BackupReports | null>('back_up_now'),
  init: () => invoke<string>('vault_init'),
  recoveryKey: () => invoke<string>('recovery_key'),
  lock: () => invoke<void>('lock'),
  restoreKey: (key: string, to: KeyStore['kind'], password?: string) => invoke<KeyChanged<Restored>>('restore_key', { key, to, password: password ?? null }),
  restoreVault: (backup: string, key: string, to: KeyStore['kind'], password?: string) =>
    invoke<Restored>('restore_vault', { backup, key, to, password: password ?? null }),
  backupVault: (path: string) => invoke<number>('backup_vault', { path }),
  backupName: () => invoke<string>('backup_name'),
  list: () => invoke<Entry[]>('list_entries'),
  save: (entry: Entry) => invoke<Entry>('save_entry', { entry }),
  remove: (id: string) => invoke<void>('delete_entry', { id }),
  importFile: (path: string) => invoke<ImportReport>('import_file', { path }),
  exportVault: (format: string, path: string) => invoke<number>('export_vault', { format, path }),
  generate: (recipe: Recipe) => invoke<Generated>('generate_password', { recipe }),
  generatorSpec: () => invoke<GenSpec>('generator_spec'),
  keyStore: () => invoke<KeyStore>('key_store'),
  moveKey: (to: KeyStore['kind'], password?: string) => invoke<KeyChanged<KeyStore>>('move_key', { to, password: password ?? null }),
  changeKeyPassword: (current: string, next: string) => invoke<KeyChanged<null>>('change_key_password', { current, next }),
  siteIcon: (host: string) => invoke<string | null>('site_icon', { host }),
  clearSiteIcons: () => invoke<void>('clear_site_icons'),
  totpCodes: (items: { id: string; totp: string }[]) => invoke<OtpCode[]>('totp_codes', { items }),
  pickFile: async () => {
    const p = await open({ multiple: false, filters: [{ name: t().transfer.fileKind, extensions: ['csv', 'json', 'txt'] }] });
    return typeof p === 'string' ? p : null;
  },
  pickBackup: async () => {
    const p = await open({ multiple: false, filters: [{ name: 'KeyBook', extensions: ['toml'] }] });
    return typeof p === 'string' ? p : null;
  },
  pickFolder: async () => {
    const p = await open({ directory: true, multiple: false });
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
