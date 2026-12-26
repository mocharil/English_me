import { useEffect, useRef, useState } from 'react';
import { bundledLessons, useLessons } from '../content';
import { GOALS } from '../lib/recommend';
import { loadVoices, speak } from '../lib/speech';
import { exportBackup, importBackup, resetAll, update, useAppState } from '../lib/store';
import { getConfig, getSyncStatus, refresh, saveConfig, signOut, syncProgress, useSyncStatus } from '../lib/sync';
import { AuthForm } from '../components/AuthForm';
import { LEVELS, type Level } from '../types';

export function Settings() {
  return (
    <div className="page settings-page">
      <header className="page-head">
        <h1>Akun dan pengaturan</h1>
      </header>
      <ProfileSection />
      <VoiceSection />
      <SupabaseSection />
      <DataSection />
    </div>
  );
}

function ProfileSection() {
  const s = useAppState();
  return (
    <section className="sheet settings">
      <h2>Profil dan target</h2>
      <label className="field">
        <span>Nama</span>
        <input value={s.profile.name} onChange={(e) => update((x) => ({ ...x, profile: { ...x.profile, name: e.target.value } }))} />
      </label>
      <div className="field">
        <span>Tujuan belajar</span>
        <div className="chip-select">
          {GOALS.map((g) => {
            const on = s.profile.goals.includes(g.id);
            return (
              <button
                key={g.id}
                className="chip-btn"
                aria-pressed={on}
                onClick={() =>
                  update((x) => ({
                    ...x,
                    profile: { ...x.profile, goals: on ? x.profile.goals.filter((y) => y !== g.id) : [...x.profile.goals, g.id] },
                  }))
                }
              >
                {g.label}
              </button>
            );
          })}
        </div>
      </div>
      <label className="field">
        <span>Target harian: {s.profile.dailyMinutes} menit ({s.profile.dailyMinutes * 4} XP)</span>
        <input
          type="range"
          min={5}
          max={60}
          step={5}
          value={s.profile.dailyMinutes}
          onChange={(e) => update((x) => ({ ...x, profile: { ...x.profile, dailyMinutes: Number(e.target.value) } }))}
        />
      </label>
      <label className="field">
        <span>Motivasi</span>
        <input value={s.profile.reason} onChange={(e) => update((x) => ({ ...x, profile: { ...x.profile, reason: e.target.value } }))} />
      </label>
      <label className="field">
        <span>Level belajar (bisa diubah manual)</span>
        <select value={s.level ?? 'A1'} onChange={(e) => update((x) => ({ ...x, level: e.target.value as Level }))}>
          {LEVELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
    </section>
  );
}

function VoiceSection() {
  const s = useAppState();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    void loadVoices().then(setVoices);
  }, []);
  return (
    <section className="sheet settings">
      <h2>Suara</h2>
      <label className="field">
        <span>Suara bahasa Inggris</span>
        <select value={s.settings.voice} onChange={(e) => update((x) => ({ ...x, settings: { ...x.settings, voice: e.target.value } }))}>
          <option value="">Otomatis (terbaik yang tersedia)</option>
          {voices.map((v) => (
            <option key={v.name} value={v.name}>
              {v.name} ({v.lang}){v.localService ? ' · offline' : ' · online'}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Kecepatan: {s.settings.rate.toFixed(2)}x</span>
        <input
          type="range"
          min={0.6}
          max={1.3}
          step={0.05}
          value={s.settings.rate}
          onChange={(e) => update((x) => ({ ...x, settings: { ...x.settings, rate: Number(e.target.value) } }))}
        />
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={s.settings.autoplay}
          onChange={(e) => update((x) => ({ ...x, settings: { ...x.settings, autoplay: e.target.checked } }))}
        />
        Putar audio otomatis di soal listening
      </label>
      <button className="btn ghost" onClick={() => void speak('Hello! This is how I sound. Nice to meet you.', { rate: s.settings.rate, voice: s.settings.voice })}>
        Tes suara
      </button>
    </section>
  );
}

function SupabaseSection() {
  const st = useSyncStatus();
  const lessons = useLessons();
  const cfg = getConfig();
  const [url, setUrl] = useState(cfg?.url ?? '');
  const [key, setKey] = useState(cfg?.key ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<string | void>) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fn();
      if (r) setMsg(r);
    } catch (e) {
      setMsg('Gagal: ' + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sheet settings">
      <h2>Akun dan penyimpanan cloud</h2>
      <div className={`status-box ${st.email && st.online && !st.pending ? 'ok' : st.email ? '' : 'warn'}`}>
        <strong>
          {st.email
            ? st.online
              ? st.pending
                ? 'Menyimpan perubahan ke cloud…'
                : 'Progres aman tersimpan di cloud'
              : `Offline, ${st.pending} perubahan akan dikirim saat online`
            : st.configured
              ? 'Belum masuk, progres hanya ada di browser ini'
              : 'Supabase belum dikonfigurasi'}
        </strong>
        {st.email && <div className="note">Akun: {st.email}</div>}
        {st.lastSync && <div className="muted">Sinkron terakhir: {new Date(st.lastSync).toLocaleString('id-ID')}</div>}
        <div className="muted">
          Materi: {lessons.length} lesson, {bundledLessons.length} offline dan {st.remoteLessons} dari cloud
        </div>
        {st.error && <div className="bad-text">{st.error}</div>}
      </div>

      {cfg && !st.email && <AuthForm />}

      {cfg && (
        <div className="row wrap">
          <button className="btn ghost" disabled={busy} onClick={() => run(async () => {
            await refresh();
            return getSyncStatus().online ? 'Terhubung dan diperbarui.' : 'Tidak bisa terhubung, tetap memakai materi offline.';
          })}>
            Cek koneksi
          </button>
          {st.email && (
            <>
              <button className="btn ghost" disabled={busy || !st.online} onClick={() => run(async () => {
                await syncProgress();
                return getSyncStatus().error ?? 'Progres tersimpan di cloud.';
              })}>
                Simpan sekarang
              </button>
              <button className="btn ghost" disabled={busy} onClick={() => run(async () => {
                await signOut();
                return 'Keluar. Progres sudah disimpan sebelum keluar.';
              })}>
                Keluar
              </button>
            </>
          )}
        </div>
      )}
      {msg && <div className="note">{msg}</div>}

      <details>
        <summary>Konfigurasi Supabase (lanjutan)</summary>
        <label className="field">
          <span>Project URL</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" />
        </label>
        <label className="field">
          <span>Anon / publishable key</span>
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJhbGciOi… / sb_publishable_…" />
        </label>
        <div className="row">
          <button className="btn ghost" disabled={!url || !key || busy} onClick={() => run(async () => {
            saveConfig({ url, key });
            await refresh();
            return 'Tersimpan.';
          })}>
            Simpan
          </button>
        </div>
        <p className="muted">Jangan pernah memasukkan <em>service_role key</em> di sini.</p>
      </details>
    </section>
  );
}

function DataSection() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section className="sheet settings">
      <h2>Data</h2>
      <p className="muted">Progres selalu tersimpan di perangkat ini. Backup manual berguna untuk pindah perangkat tanpa Supabase.</p>
      <div className="row wrap">
        <button
          className="btn ghost"
          onClick={() => {
            const blob = new Blob([exportBackup()], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `english-me-backup-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(a.href);
          }}
        >
          Export backup
        </button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>
          Import backup
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              importBackup(await f.text());
              setMsg('Backup digabung dengan progres saat ini.');
            } catch (err) {
              setMsg('Gagal: ' + (err as Error).message);
            }
          }}
        />
        <button
          className="btn danger"
          onClick={() => {
            if (confirm('Hapus SEMUA progres di perangkat ini?\n\nCatatan: data di Supabase tidak ikut terhapus. Kalau kamu masih login, progres online akan dipulihkan saat sinkron berikutnya — keluar dulu bila ingin benar-benar mulai dari nol.')) {
              resetAll();
              window.location.hash = '/home';
            }
          }}
        >
          Reset progres
        </button>
      </div>
      {msg && <div className="note">{msg}</div>}
    </section>
  );
}
