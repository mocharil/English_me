import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { remoteLessonCount, setRemoteLessons } from '../content';
import { getOutbox, getState, mergeStates, replaceState, setOutbox, subscribe, type AppState } from './store';

// ---------- config ----------
const CFG_KEY = 'em.supabase.cfg';
const DIRTY_KEY = 'em.dirty'; // "1" = local changes not yet saved to Supabase (survives reloads)

export interface SupaConfig {
  url: string;
  key: string;
}

export function getConfig(): SupaConfig | null {
  try {
    const saved = localStorage.getItem(CFG_KEY);
    if (saved) {
      const c = JSON.parse(saved) as SupaConfig;
      if (c.url && c.key) return c;
    }
  } catch {
    /* ignore */
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && key && !url.includes('YOUR-PROJECT') ? { url, key } : null;
}

export function saveConfig(cfg: SupaConfig | null) {
  if (cfg) localStorage.setItem(CFG_KEY, JSON.stringify({ url: cfg.url.trim().replace(/\/$/, ''), key: cfg.key.trim() }));
  else localStorage.removeItem(CFG_KEY);
  client = null;
  void refresh();
}

let client: SupabaseClient | null = null;
function sb(): SupabaseClient | null {
  const cfg = getConfig();
  if (!cfg) return null;
  if (!client) client = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

// ---------- status store ----------
export interface SyncStatus {
  online: boolean; // device has internet AND Supabase reachable
  configured: boolean;
  email: string | null;
  syncing: boolean;
  lastSync: number | null;
  pending: number; // unsaved changes (progress doc + history events)
  remoteLessons: number;
  error: string | null;
}

function pendingCount(): number {
  return getOutbox().length + (localStorage.getItem(DIRTY_KEY) === '1' ? 1 : 0);
}

let status: SyncStatus = {
  online: false,
  configured: !!getConfig(),
  email: null,
  syncing: false,
  lastSync: Number(localStorage.getItem('em.lastSync')) || null,
  pending: pendingCount(),
  remoteLessons: remoteLessonCount(),
  error: null,
};
const listeners = new Set<() => void>();
function setStatus(p: Partial<SyncStatus>) {
  status = { ...status, ...p };
  listeners.forEach((l) => l());
}
export function getSyncStatus(): SyncStatus {
  return status;
}
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}

// ---------- connectivity ----------
async function reachable(cfg: SupaConfig): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 5000);
    const res = await fetch(`${cfg.url}/auth/v1/health`, { headers: { apikey: cfg.key }, signal: ctl.signal });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}

/** Re-check connection; if online, pull lessons and sync progress. Otherwise use offline files. */
export async function refresh(): Promise<void> {
  const cfg = getConfig();
  const c = sb();
  if (!cfg || !c) {
    setStatus({ online: false, configured: false, email: null, error: null });
    return;
  }
  const ok = await reachable(cfg);
  setStatus({ online: ok, configured: true });
  const { data } = await c.auth.getSession(); // works offline too (session is cached locally)
  setStatus({ email: data.session?.user.email ?? null });
  if (!ok) return;
  await pullLessons();
  if (data.session) await syncProgress();
}

async function pullLessons() {
  const c = sb();
  if (!c) return;
  const { data, error } = await c.from('lessons').select('data').eq('published', true);
  if (error) {
    if (status.email) setStatus({ error: `Gagal ambil materi online: ${error.message}` });
    return;
  }
  if (data && data.length) {
    const n = setRemoteLessons(data.map((r: { data: unknown }) => r.data));
    setStatus({ remoteLessons: n });
  }
}

let pushTimer: ReturnType<typeof setTimeout> | undefined;
let applyingRemote = false;
let inFlight: Promise<void> | null = null;

async function flushOutbox(c: SupabaseClient) {
  const items = getOutbox();
  if (!items.length) return;
  const { error } = await c.from('activity').upsert(items, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
  const sent = new Set(items.map((i) => i.id));
  setOutbox(getOutbox().filter((i) => !sent.has(i.id)));
}

/** Pull remote progress, merge with local, push the result, and flush the history queue. */
export function syncProgress(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = doSync().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function doSync(): Promise<void> {
  const c = sb();
  if (!c || !status.online) return;
  const { data: sess } = await c.auth.getSession();
  const user = sess.session?.user;
  if (!user) return;
  setStatus({ syncing: true });
  try {
    const { data, error } = await c.from('user_state').select('state, updated_at').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    let merged = getState();
    if (data?.state) {
      merged = mergeStates(getState(), data.state as AppState);
      applyingRemote = true;
      replaceState(merged);
      applyingRemote = false;
    }
    localStorage.removeItem(DIRTY_KEY); // cleared before upload; re-set if something changes meanwhile
    const { error: upErr } = await c
      .from('user_state')
      .upsert({ user_id: user.id, state: merged, updated_at: new Date().toISOString() });
    if (upErr) {
      localStorage.setItem(DIRTY_KEY, '1');
      throw upErr;
    }
    await flushOutbox(c);
    const now = Date.now();
    localStorage.setItem('em.lastSync', String(now));
    setStatus({ lastSync: now, error: null });
  } catch (e) {
    setStatus({ error: `Sinkronisasi gagal: ${(e as Error).message}` });
  } finally {
    setStatus({ syncing: false, pending: pendingCount() });
  }
}

// Every local change is marked "dirty" (persisted) and pushed shortly after.
subscribe(() => {
  if (applyingRemote) return;
  localStorage.setItem(DIRTY_KEY, '1');
  setStatus({ pending: pendingCount() });
  if (!status.online || !status.email) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncProgress(), 1500);
});

// ---------- auth ----------
export async function signIn(email: string, password: string) {
  const c = sb();
  if (!c) throw new Error('Supabase belum dikonfigurasi');
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Email atau password salah.' : error.message);
  await refresh();
}

export async function signUp(email: string, password: string): Promise<string> {
  const c = sb();
  if (!c) throw new Error('Supabase belum dikonfigurasi');
  const { data, error } = await c.auth.signUp({ email, password });
  if (error) throw error;
  await refresh();
  return data.session ? 'Akun dibuat, progres tersimpan di cloud.' : 'Akun dibuat. Cek email untuk konfirmasi, lalu masuk.';
}

export async function signOut() {
  // Save everything before signing out so nothing is lost.
  await syncProgress();
  const c = sb();
  if (c) await c.auth.signOut();
  setStatus({ email: null });
}

// ---------- lifecycle ----------
export function startSync() {
  window.addEventListener('online', () => void refresh());
  window.addEventListener('offline', () => setStatus({ online: false }));
  document.addEventListener('visibilitychange', () => {
    // Leaving the tab/app: save right away. Coming back: pull latest.
    if (document.visibilityState === 'hidden') {
      if (status.online && status.email && pendingCount()) void syncProgress();
    } else void refresh();
  });
  window.addEventListener('pagehide', () => {
    if (status.online && status.email && pendingCount()) void syncProgress();
  });
  setInterval(() => void refresh(), 2 * 60 * 1000);
  void refresh();
}
