import { useState } from 'react';
import { signIn, signUp, useSyncStatus } from '../lib/sync';

export function AuthForm({ onSuccess, defaultMode = 'signup' }: { onSuccess?: () => void; defaultMode?: 'signup' | 'signin' }) {
  const st = useSyncStatus();
  const [mode, setMode] = useState<'signup' | 'signin'>(defaultMode);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === 'signup') {
        const r = await signUp(email.trim(), pw);
        setMsg({ ok: true, text: r });
      } else {
        await signIn(email.trim(), pw);
        setMsg({ ok: true, text: 'Berhasil masuk. Progres disinkronkan.' });
      }
      onSuccess?.();
    } catch (err) {
      const m = (err as Error).message;
      setMsg({
        ok: false,
        text: /already registered/i.test(m) ? 'Email ini sudah terdaftar — pilih "Masuk".' : m,
      });
    } finally {
      setBusy(false);
    }
  }

  if (!st.configured) return <div className="hint">Supabase belum dikonfigurasi.</div>;

  return (
    <form className="auth-form" onSubmit={submit}>
      <div className="seg">
        <button type="button" aria-pressed={mode === 'signup'} onClick={() => setMode('signup')}>
          Daftar baru
        </button>
        <button type="button" aria-pressed={mode === 'signin'} onClick={() => setMode('signin')}>
          Sudah punya akun
        </button>
      </div>
      <label className="field">
        <span>Email</span>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
      </label>
      <label className="field">
        <span>Password {mode === 'signup' && <small className="muted">(min. 6 karakter)</small>}</span>
        <input
          type="password"
          required
          minLength={6}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
        />
      </label>
      {!st.online && <div className="hint warn">Butuh internet untuk masuk/daftar. Progres tetap tersimpan di perangkat ini dulu.</div>}
      <button className="btn primary" disabled={busy || !st.online}>
        {busy ? 'Memproses…' : mode === 'signup' ? 'Buat akun dan simpan progres' : 'Masuk'}
      </button>
      {msg && <div className={`small ${msg.ok ? 'good-text' : 'bad-text'}`}>{msg.text}</div>}
    </form>
  );
}
