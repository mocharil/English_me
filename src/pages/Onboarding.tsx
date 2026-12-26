import { useState } from 'react';
import type { Goal } from '../types';
import { GOALS } from '../lib/recommend';
import { update } from '../lib/store';
import { navigate } from '../lib/nav';
import { useSyncStatus } from '../lib/sync';
import { AuthForm } from '../components/AuthForm';
import { Art, Mascot, type Phrase, type Pose } from '../components/Art';
import { Icon } from '../components/Icon';

const MINUTES = [
  { m: 5, label: '5 menit', desc: 'Santai' },
  { m: 10, label: '10 menit', desc: 'Rutin' },
  { m: 15, label: '15 menit', desc: 'Serius' },
  { m: 20, label: '20 menit', desc: 'Intens' },
  { m: 30, label: '30 menit', desc: 'Ngebut' },
];

const HELLO: { pose: Pose; phrase: Phrase }[] = [
  { pose: 'wave', phrase: ['Hi there! Nice to meet you.', 'Hai! Senang bertemu denganmu.'] },
  { pose: 'think', phrase: ['What’s your goal?', 'Apa tujuanmu?'] },
  { pose: 'run', phrase: ['Small steps, every day.', 'Langkah kecil, setiap hari.'] },
];

export function Onboarding() {
  const st = useSyncStatus();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [goals, setGoals] = useState<Goal[]>([]);
  const [minutes, setMinutes] = useState(10);
  const [reason, setReason] = useState('');
  const steps = st.configured ? 5 : 4;
  const cloudStep = st.configured ? 3 : -1;
  const testStep = steps - 1;

  function saveProfile() {
    update((s) => ({
      ...s,
      profile: { ...s.profile, name: name.trim(), goals, dailyMinutes: minutes, reason: reason.trim() },
    }));
  }

  function finish(goTest: boolean) {
    update((s) => ({
      ...s,
      profile: { ...s.profile, name: name.trim(), goals, dailyMinutes: minutes, reason: reason.trim(), onboarded: !goTest },
      level: goTest ? s.level : 'A1',
    }));
    navigate(goTest ? '/test' : '/home');
  }

  const hello = HELLO[step];
  return (
    <div className="onboarding">
      <aside className="ob-art">
        {hello ? (
          <Mascot pose={hello.pose} phrase={hello.phrase} size={230} />
        ) : step === cloudStep ? (
          <Art name="cloud" size={220} />
        ) : (
          <Art name="scene-level" className="scene" />
        )}
      </aside>
      <div className="ob-main">
        <div className="ob-progress">
          {Array.from({ length: steps }, (_, i) => (
            <span key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>

        {step === 0 && (
          <div className="ob-step">
            <h1>
              Hi! Welcome to <mark>English Me</mark>
            </h1>
            <p className="muted">Belajar bahasa Inggris beberapa menit sehari, dengan materi yang mengikuti level dan tujuanmu.</p>
            <label className="field">
              <span>Mau dipanggil siapa?</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama panggilan" autoFocus />
            </label>
            <button className="btn primary big" disabled={!name.trim()} onClick={() => setStep(1)}>
              Lanjut
            </button>
          </div>
        )}

        {step === 1 && (
          <div className="ob-step">
            <h2>Apa tujuan utamamu, {name}?</h2>
            <p className="muted">Pilih satu atau lebih, materi diprioritaskan sesuai pilihanmu.</p>
            <div className="goal-grid">
              {GOALS.map((g) => {
                const on = goals.includes(g.id);
                return (
                  <button key={g.id} className="goal" aria-pressed={on} onClick={() => setGoals(on ? goals.filter((x) => x !== g.id) : [...goals, g.id])}>
                    <span className={`tick ${on ? 'on' : ''}`}>{on && <Icon name="check" size={14} />}</span>
                    <Art name={`goal-${g.id}`} size={44} />
                    <strong>{g.label}</strong>
                    <small>{g.desc}</small>
                  </button>
                );
              })}
            </div>
            <div className="row">
              <button className="btn ghost" onClick={() => setStep(0)}>
                Kembali
              </button>
              <button className="btn primary grow big" disabled={!goals.length} onClick={() => setStep(2)}>
                Lanjut
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="ob-step">
            <h2>Berapa lama belajar per hari?</h2>
            <p className="muted">Konsisten lebih penting daripada lama. Bisa diubah kapan saja.</p>
            <div className="minute-grid">
              {MINUTES.map((x) => (
                <button key={x.m} className="minute" aria-pressed={minutes === x.m} onClick={() => setMinutes(x.m)}>
                  <strong>{x.label}</strong>
                  <small>{x.desc}</small>
                </button>
              ))}
            </div>
            <label className="field">
              <span>Kenapa kamu ingin jago bahasa Inggris? (opsional)</span>
              <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Contoh: biar pede presentasi di depan klien luar negeri" />
              <small className="muted">Tampil sebagai pengingat di halaman Hari ini.</small>
            </label>
            <div className="row">
              <button className="btn ghost" onClick={() => setStep(1)}>
                Kembali
              </button>
              <button
                className="btn primary grow big"
                onClick={() => {
                  saveProfile();
                  setStep(step + 1);
                }}
              >
                Lanjut
              </button>
            </div>
          </div>
        )}

        {step === cloudStep && (
          <div className="ob-step">
            <h2>Simpan progresmu di cloud</h2>
            <p className="muted">
              Dengan akun, semua progresmu tersimpan dan tidak hilang walau browser dibersihkan atau kamu ganti perangkat.
            </p>
            {st.email ? (
              <div className="callout good">
                <strong>Masuk sebagai {st.email}</strong>
                <div className="small">Progresmu otomatis tersimpan di cloud.</div>
              </div>
            ) : (
              <AuthForm />
            )}
            <div className="row">
              <button className="btn ghost" onClick={() => setStep(2)}>
                Kembali
              </button>
              <button className="btn primary grow big" onClick={() => setStep(testStep)}>
                {st.email ? 'Lanjut' : 'Nanti saja'}
              </button>
            </div>
            {!st.email && <p className="muted">Tanpa akun, progres hanya tersimpan di browser ini.</p>}
          </div>
        )}

        {step === testStep && (
          <div className="ob-step">
            <h2>Tes level dulu</h2>
            <p className="muted">
              Sekitar 10 menit: grammar, vocabulary, reading, dan listening. Soalnya mengikuti jawabanmu, supaya pelajarannya pas.
            </p>
            <p className="muted">Siapkan speaker atau earphone untuk soal listening.</p>
            <button className="btn primary big" onClick={() => finish(true)}>
              Mulai tes level
            </button>
            <button className="btn ghost big" onClick={() => finish(false)}>
              Lewati, mulai dari dasar (A1)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
