import { invoke } from '@tauri-apps/api/core';
import { open } from '@tauri-apps/plugin-dialog';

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
export interface AuthReport { lines: number; parsed: number; invalid: number; duplicates: number; merged: number; added: number; already_present: number }
export interface Status { initialized: boolean; version: string }
export interface ImportReport { rows: number; imported: number; duplicates: number; skipped_empty: number }

export const api = {
  status: () => invoke<Status>('vault_status'),
  init: () => invoke<string>('vault_init'),
  recoveryKey: () => invoke<string>('recovery_key'),
  list: () => invoke<Entry[]>('list_entries'),
  save: (entry: Entry) => invoke<Entry>('save_entry', { entry }),
  remove: (id: string) => invoke<void>('delete_entry', { id }),
  importLastpass: (path: string) => invoke<ImportReport>('import_lastpass', { path }),
  totpCodes: (items: { id: string; totp: string }[]) => invoke<OtpCode[]>('totp_codes', { items }),
  importAuthenticator: (path: string) => invoke<AuthReport>('import_authenticator', { path }),
  pickTxt: async () => {
    const p = await open({ multiple: false, filters: [{ name: 'Authenticator export', extensions: ['txt'] }] });
    return typeof p === 'string' ? p : null;
  },
  pickCsv: async () => {
    const p = await open({ multiple: false, filters: [{ name: 'LastPass export', extensions: ['csv'] }] });
    return typeof p === 'string' ? p : null;
  },
};

export const blankEntry = (): Entry => ({
  id: '', kind: 'login', name: '', url: '', username: '', password: '', totp: '', notes: '',
  folder: '', favorite: false, created_us: 0, updated_us: 0,
});
