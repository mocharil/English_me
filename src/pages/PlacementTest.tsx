import { useState } from 'react';
import { placementQuestions } from '../content/placement';
import { Art, Mascot } from '../components/Art';
import { FeedbackBar, Options } from '../components/FeedbackBar';
import { Icon } from '../components/Icon';
import { Split } from '../components/Split';
import { Bar, Confetti, Confirm, FocusBar, say } from '../components/ui';
import { navigate } from '../lib/nav';
import { finalResult, LEVEL_INFO, nextLevel, pickBlock, SKILL_LABEL, type BlockResult } from '../lib/placement';
import { SKILL_TIPS } from '../lib/recommend';
import { sfx } from '../lib/sfx';
import { addXp, logActivity, update, useAppState, type Skill, type TestResult } from '../lib/store';
import { promptHtml } from '../lib/text';
import type { Level, PlacementQuestion } from '../types';

export function PlacementTest() {
  const s = useAppState();
  const [started, setStarted] = useState(false);
  const [level, setLevel] = useState<Level>('A2');
  const [block, setBlock] = useState<PlacementQuestion[]>([]);
  const [qi, setQi] = useState(0);
  const [blockCorrect, setBlockCorrect] = useState(0);
  const [blocks, setBlocks] = useState<BlockResult[]>([]);
  const [answers, setAnswers] = useState<{ q: PlacementQuestion; ok: boolean }[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [plays, setPlays] = useState(0);
  const [result, setResult] = useState<TestResult | null>(null);
  const [leaving, setLeaving] = useState(false);

  function start() {
    const first = nextLevel([])!;
    setLevel(first);
    setBlock(pickBlock(placementQuestions, first));
    setStarted(true);
  }

  function next() {
    const q = block[qi];
    const ok = picked === q.answer;
    const newAnswers = [...answers, { q, ok }];
    setAnswers(newAnswers);
    const bc = blockCorrect + (ok ? 1 : 0);
    setPicked(null);
    setPlays(0);
    if (qi + 1 < block.length) {
      setBlockCorrect(bc);
      setQi(qi + 1);
      return;
    }
    const newBlocks = [...blocks, { level, correct: bc, total: block.length }];
    setBlocks(newBlocks);
    const nl = nextLevel(newBlocks);
    if (nl) {
      setLevel(nl);
      setBlock(pickBlock(placementQuestions, nl));
      setQi(0);
      setBlockCorrect(0);
    } else {
      const r = finalResult(newBlocks, newAnswers);
      update((st) => ({
        ...st,
        level: r.studyLevel,
        tests: [...st.tests, r],
      }));
      addXp(30);
      logActivity('placement', null, Math.round((r.correct / r.total) * 100), { ...r });
      sfx.finish();
      setResult(r);
    }
  }

  function quit() {
    if (!s.profile.onboarded) {
      update((st) => ({ ...st, level: st.level ?? 'A1', profile: { ...st.profile, onboarded: true } }));
    }
    navigate('/home');
  }

  if (result) return <ResultView r={result} />;

  if (!started) {
    return (
      <div className="focus">
        <div className="focus-body">
          <Split className="cover" ask={<Art name="scene-level" className="scene" />}>
            <h1>Tes level</h1>
            <p>
              Mulai dari level A2, lalu naik atau turun mengikuti jawabanmu. Biasanya 12 sampai 24 soal, sekitar 10 menit.
            </p>
            <ul className="facts">
              <li>Grammar dan vocabulary</li>
              <li>Reading dengan teks pendek</li>
              <li>Listening, tiap audio bisa diputar 3 kali. Siapkan speaker atau earphone.</li>
            </ul>
            <p>Kalau tidak tahu, pilih “Saya tidak tahu”. Hasilnya jadi lebih akurat daripada menebak.</p>
            <div className="row wrap">
              <button className="btn primary big" onClick={start}>
                Mulai tes
              </button>
              <button className="btn ghost big" onClick={quit}>
                Nanti saja
              </button>
            </div>
          </Split>
        </div>
      </div>
    );
  }

  const q = block[qi];
  const answered = answers.length;
  const listening = q.skill === 'listening';
  return (
    <div className="focus">
      <FocusBar value={Math.min(1, answered / 18)} count={`Soal ${answered + 1}`} onClose={() => (answered ? setLeaving(true) : quit())} />
      <div className="focus-body">
        <Split
          ask={
            <>
              <p className="ex-type">
                {SKILL_LABEL[q.skill]}, level {level}
              </p>
              {q.passage && !listening && <p className="sheet passage">{q.passage}</p>}
              {listening && (
                <button
                  className="btn ghost listen-once"
                  disabled={plays >= 3}
                  onClick={() => {
                    setPlays((p) => p + 1);
                    void say(q.passage ?? '');
                  }}
                >
                  <Icon name="sound" /> {plays >= 3 ? 'Batas putar habis' : `Putar audio, sisa ${3 - plays} kali`}
                </button>
              )}
              <div className="prompt" dangerouslySetInnerHTML={{ __html: promptHtml(q.prompt) }} />
              {(!q.passage || listening) && <Mascot pose={listening ? 'listen' : 'think'} size={150} />}
            </>
          }
        >
          <Options options={q.options} picked={picked} answer={q.answer} reveal={false} locked={false} unsure="Saya tidak tahu" onPick={setPicked} />
        </Split>
      </div>
      {picked !== null && <FeedbackBar tone="neutral" title="Jawaban dipilih" note="Masih bisa diganti sebelum lanjut." onNext={next} />}
      {leaving && (
        <Confirm
          title="Keluar dari tes?"
          text={`${answered} jawabanmu tidak akan disimpan dan tes dimulai dari awal lagi.`}
          yes="Keluar"
          no="Lanjutkan tes"
          onYes={quit}
          onNo={() => setLeaving(false)}
        />
      )}
    </div>
  );
}

function ResultView({ r }: { r: TestResult }) {
  const skills = Object.keys(r.bySkill) as Skill[];
  const weak = skills
    .filter((k) => r.bySkill[k].t > 0)
    .sort((a, b) => r.bySkill[a].c / r.bySkill[a].t - r.bySkill[b].c / r.bySkill[b].t)[0];
  return (
    <div className="focus">
      <div className="focus-body">
        <Confetti />
        <Split
          className="cover done-page"
          ask={
            <>
              <p className="muted">Hasil tes levelmu</p>
              <p className="result-level">
                <mark>{r.assessed ?? 'Pre-A1'}</mark>
              </p>
              <h1>{r.assessed ? LEVEL_INFO[r.assessed].name : 'Starter'}</h1>
              <p className="muted">{r.assessed ? LEVEL_INFO[r.assessed].desc : 'Kita mulai dari dasar, pelan-pelan.'}</p>
              <Mascot pose="cheer" phrase={['Good job! Now you know where to start.', 'Kerja bagus! Sekarang kamu tahu mulai dari mana.']} size={170} />
            </>
          }
        >
          <section className="sheet pad">
            <strong>Kamu akan belajar di level {r.studyLevel}</strong>
            <p className="muted">
              {!r.assessed
                ? 'Mulai dari lesson pertama dan bangun dasarnya dulu.'
                : r.studyLevel !== r.assessed
                  ? 'Levelmu sebelumnya sudah cukup kuat, jadi langsung ke level berikutnya.'
                  : 'Kuatkan dulu level ini sampai lancar sebelum naik.'}
            </p>
          </section>
          <section className="sheet pad">
            <strong>Kemampuan per skill</strong>
            {skills.map((k) => {
              const { c, t } = r.bySkill[k];
              return (
                <div key={k} className="skill-row">
                  <span>{SKILL_LABEL[k]}</span>
                  <Bar value={t ? c / t : 0} className="grow" label={SKILL_LABEL[k]} />
                  <span className="muted">{t ? `${c} dari ${t}` : 'tidak diuji'}</span>
                </div>
              );
            })}
            {weak && r.bySkill[weak].c / r.bySkill[weak].t < 0.75 && <p>{SKILL_TIPS[weak]}</p>}
          </section>
          <p className="muted">
            {r.correct} dari {r.total} benar, +30 XP. Tes bisa diulang kapan saja dari menu Progres.
          </p>
          <button
            className="btn primary big"
            onClick={() => {
              update((st) => ({ ...st, profile: { ...st.profile, onboarded: true } }));
              navigate('/home');
            }}
          >
            Mulai belajar
          </button>
        </Split>
      </div>
    </div>
  );
}
