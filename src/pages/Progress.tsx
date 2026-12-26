import { useLessons } from '../content';
import { Art } from '../components/Art';
import { BadgeCard } from '../components/BadgeCard';
import { Bar } from '../components/ui';
import { badges } from '../lib/badges';
import { navigate } from '../lib/nav';
import { LEVEL_INFO, SKILL_LABEL } from '../lib/placement';
import { levelProgress } from '../lib/recommend';
import { dailyGoalXp, streak, useAppState, type Skill } from '../lib/store';
import { todayKey } from '../lib/text';
import { LEVELS } from '../types';

export function Progress() {
  const s = useAppState();
  const lessons = useLessons();
  const st = streak(s);
  const cards = Object.values(s.cards);
  const mastered = cards.filter((c) => c.interval >= 21).length;
  const done = Object.keys(s.lessons).length;
  const lastTest = s.tests[s.tests.length - 1];
  const list = badges(s, lessons);
  const all = [...list.filter((b) => b.now >= b.goal), ...list.filter((b) => b.now < b.goal)];

  return (
    <div className="page progress">
      <header className="page-head">
        <h1>Progres</h1>
        <p className="muted">
          {s.level ? `Belajar di level ${s.level}.` : 'Belum tes level.'}
        </p>
      </header>
      <dl className="stats">
        <div className="sheet">
          <Art name="streak" size={60} />
          <dt>Streak</dt>
          <dd>{st.current} hari</dd>
          <dd className="muted">terbaik {st.best}</dd>
        </div>
        <div className="sheet">
          <Art name="star" size={60} />
          <dt>Total XP</dt>
          <dd>{s.xp.toLocaleString('id-ID')}</dd>
        </div>
        <div className="sheet">
          <Art name="skill-cards" size={60} />
          <dt>Kata dipelajari</dt>
          <dd>{cards.length}</dd>
          <dd className="muted">{mastered} dikuasai</dd>
        </div>
        <div className="sheet">
          <Art name="badge-books" size={60} />
          <dt>Lesson selesai</dt>
          <dd>{done}</dd>
          <dd className="muted">dari {lessons.length}</dd>
        </div>
      </dl>

      <XpChart daily={s.daily} goal={dailyGoalXp(s)} />

      <section className="sheet pad">
        <h2>Lesson per level</h2>
        {LEVELS.map((lv) => {
          const p = levelProgress(s, lessons, lv);
          return (
            <div key={lv} className="skill-row">
              <span className="lv">{lv}</span>
              <Bar value={p.total ? p.done / p.total : 0} className="grow" label={`Level ${lv}`} />
              <span className="muted">
                {p.done} dari {p.total}
              </span>
            </div>
          );
        })}
      </section>

      <section className="block badges-block">
        <h2>
          Badge <span className="muted">{all.filter((b) => b.now >= b.goal).length} dari {all.length}</span>
        </h2>
        <ul className="badges">
          {all.map((b) => (
            <BadgeCard key={b.id} b={b} />
          ))}
        </ul>
      </section>

      <PrePost />

      <section className="sheet pad">
        <h2>Tes level</h2>
        {lastTest ? (
          <>
            <strong>
              Terakhir {lastTest.assessed ?? 'Pre-A1'}
              {lastTest.assessed && `, ${LEVEL_INFO[lastTest.assessed].name}`}
            </strong>
            <div className="muted">{new Date(lastTest.date).toLocaleDateString('id-ID', { dateStyle: 'long' })}</div>
            {(Object.keys(lastTest.bySkill) as Skill[]).map((k) => {
              const { c, t } = lastTest.bySkill[k];
              return (
                <div key={k} className="skill-row">
                  <span>{SKILL_LABEL[k]}</span>
                  <Bar value={t ? c / t : 0} className="grow" label={SKILL_LABEL[k]} />
                  <span className="muted">{t ? `${c} dari ${t}` : 'tidak diuji'}</span>
                </div>
              );
            })}
            {s.tests.length > 1 && (
              <p className="muted">Riwayat: {s.tests.map((t) => t.assessed ?? 'Pre-A1').join(', ')}</p>
            )}
          </>
        ) : (
          <p className="muted">Belum pernah tes level.</p>
        )}
        <button className="btn ghost" onClick={() => navigate('/test')}>
          {lastTest ? 'Ulangi tes level' : 'Ikuti tes level'}
        </button>
      </section>
    </div>
  );
}

/** Single-series bar chart: XP per day for the last 14 days, with the daily goal as a reference line. */
function XpChart({ daily, goal }: { daily: Record<string, number>; goal: number }) {
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (13 - i));
    return { key: todayKey(d), date: d, xp: daily[todayKey(d)] || 0 };
  });
  const max = Math.max(goal, ...days.map((d) => d.xp), 1);
  const fmt = (d: Date) => d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  const total = days.reduce((a, d) => a + d.xp, 0);
  const hit = days.filter((d) => d.xp >= goal).length;

  return (
    <section className="sheet pad">
      <div className="chart-head">
        <h2>XP 14 hari terakhir</h2>
        <span className="muted">
          {total} XP, target tercapai {hit} dari 14 hari
        </span>
      </div>
      <div className="xp-chart" role="img" aria-label={`Grafik XP harian 14 hari terakhir, total ${total} XP`}>
        <div className="goal-line" style={{ bottom: `${(goal / max) * 100}%` }}>
          <span>target {goal}</span>
        </div>
        {days.map((d, i) => (
          <div key={d.key} className="xp-col" tabIndex={0}>
            {d.xp > 0 && <div className="xp-bar" style={{ height: `${(d.xp / max) * 100}%` }} />}
            <div className="xp-tip">
              <strong>{d.xp} XP</strong>
              <span>{fmt(d.date)}</span>
            </div>
            {(i === 0 || i === 13 || i === 6) && <span className="xp-label">{i === 13 ? 'Hari ini' : fmt(d.date)}</span>}
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>XP per hari</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.key}>
              <th>{fmt(d.date)}</th>
              <td>{d.xp}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Per-lesson comparison of pre-test (before studying) vs best post-test score. */
function PrePost() {
  const s = useAppState();
  const lessons = useLessons();
  const rows = lessons
    .filter((l) => s.lessons[l.id]?.pre !== undefined && s.lessons[l.id]?.post !== undefined)
    .map((l) => ({ l, pre: s.lessons[l.id].pre!, post: s.lessons[l.id].post! }));
  return (
    <section className="sheet pad">
      <div className="chart-head">
        <h2>Sebelum dan sesudah belajar</h2>
        <span className="legend">
          <span className="lg pre" /> Sebelum <span className="lg post" /> Sesudah
        </span>
      </div>
      {!rows.length && <div className="muted">Selesaikan satu lesson lengkap untuk melihat skor pre-test dan post-test di sini.</div>}
      {rows.map(({ l, pre, post }) => (
        <div key={l.id} className="pp-row">
          <div className="pp-title">
            <span>
              {l.title}
            </span>
            <span className={`gain ${post - pre > 0 ? 'up' : post - pre < 0 ? 'down' : ''}`}>
              {post - pre > 0 ? '+' : ''}
              {post - pre}
            </span>
          </div>
          <div className="pp-bars" title={`Sebelum ${pre}%, sesudah ${post}%`}>
            <div className="pp-track">
              <div className="growth-fill pre" style={{ width: `${Math.max(pre, 2)}%` }} />
              <span>{pre}%</span>
            </div>
            <div className="pp-track">
              <div className="growth-fill post" style={{ width: `${Math.max(post, 2)}%` }} />
              <span>{post}%</span>
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}
