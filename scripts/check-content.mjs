// Sanity-checks all lesson + placement content (structure and answer keys).
// Usage: npm run check-content
const files = [
  ['lessons-a1.ts', 'lessonsA1', 'A1'],
  ['lessons-a2.ts', 'lessonsA2', 'A2'],
  ['lessons-b1.ts', 'lessonsB1', 'B1'],
  ['lessons-b2.ts', 'lessonsB2', 'B2'],
  ['lessons-c1.ts', 'lessonsC1', 'C1'],
];
const only = process.argv[2]?.toUpperCase(); // optional: check a single level, e.g. B1
const ROLES = ['subject', 'verb', 'aux', 'object', 'time', 'neg', 'question', 'extra'];
const KINDS = ['formula', 'timeline', 'table', 'compare', 'cards', 'scale'];
const AT = ['earlier-past', 'past', 'past-to-now', 'now', 'around-now', 'repeated', 'future'];
const GOALS = ['work', 'meeting', 'email', 'conversation', 'travel', 'exam'];
const TYPES = ['mcq', 'fill', 'order', 'listen', 'speak', 'translate'];
const errors = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const ids = new Set();
let total = 0;

for (const [file, name, level] of files) {
  if (only && only !== level) continue;
  const list = (await import(new URL(`../src/content/${file}`, import.meta.url).href))[name];
  const goalsSeen = new Set();
  for (const l of list) {
    total++;
    const w = l.id;
    if (ids.has(l.id)) err(w, 'duplicate id');
    ids.add(l.id);
    if (l.level !== level) err(w, `level ${l.level} != ${level}`);
    for (const k of ['title', 'titleId', 'emoji', 'intro']) if (!l[k]) err(w, `missing ${k}`);
    l.tags.forEach((t) => (GOALS.includes(t) ? goalsSeen.add(t) : err(w, `bad tag ${t}`)));
    if (l.vocab.length < 6) err(w, `only ${l.vocab.length} vocab`);
    l.vocab.forEach((v, i) => ['word', 'pos', 'meaning', 'example'].forEach((k) => !v[k] && err(w, `vocab[${i}] missing ${k}`)));
    if (!l.grammar?.title || !l.grammar?.explanation || !l.grammar?.examples?.length) err(w, 'grammar incomplete');
    // --- visual learning (v2) ---
    l.vocab.forEach((v, i) => !v.emoji && err(w, `vocab[${i}] missing emoji`));
    if (!l.grammar.summary) err(w, 'grammar.summary missing');
    if (!l.grammar.mnemonic) err(w, 'grammar.mnemonic missing');
    const vis = l.grammar.visuals || [];
    if (vis.length < 2) err(w, `needs >= 2 visuals (has ${vis.length})`);
    vis.forEach((v, i) => {
      const at = `${w} visual[${i}] ${v.kind}`;
      if (!KINDS.includes(v.kind)) return err(at, 'unknown kind');
      if (v.kind === 'formula') {
        if (!v.parts?.length) err(at, 'no parts');
        [...(v.parts || []), ...(v.example || [])].forEach((p) => !ROLES.includes(p.role) && err(at, `bad role ${p.role}`));
      }
      if (v.kind === 'timeline') (v.events || []).forEach((e) => !AT.includes(e.at) && err(at, `bad at ${e.at}`));
      if (v.kind === 'table') (v.rows || []).forEach((r, j) => r.length !== v.headers.length && err(at, `row ${j} has ${r.length} cells, headers ${v.headers.length}`));
      if (v.kind === 'compare' && !v.pairs?.length) err(at, 'no pairs');
      if (v.kind === 'cards' && !v.items?.length) err(at, 'no items');
      if (v.kind === 'scale') (v.items || []).forEach((it) => !(it.pos >= 0 && it.pos <= 100) && err(at, 'pos out of 0..100'));
    });
    const quiz = l.quiz || [];
    if (quiz.length !== 6) err(w, `quiz must have 6 items (has ${quiz.length})`);
    quiz.forEach((q, i) => {
      if (!(q.answer >= 0 && q.answer < q.options.length)) err(`${w} quiz[${i}]`, 'answer out of range');
      if (q.options.length !== 4) err(`${w} quiz[${i}]`, 'needs 4 options');
      if (!q.explanation) err(`${w} quiz[${i}]`, 'no explanation');
    });
    const typesSeen = new Set();
    l.exercises.forEach((e, i) => {
      const at = `${w} ex[${i}] ${e.type}`;
      typesSeen.add(e.type);
      if (!TYPES.includes(e.type)) err(at, 'unknown type');
      if (e.type === 'mcq') {
        if (!Array.isArray(e.options) || e.options.length < 2) err(at, 'options');
        if (!(e.answer >= 0 && e.answer < e.options.length)) err(at, `answer index ${e.answer} out of range`);
        if (new Set(e.options).size !== e.options.length) err(at, 'duplicate options');
      }
      if (e.type === 'fill') {
        if ((e.prompt.match(/___/g) || []).length !== 1) err(at, 'prompt must contain ___ exactly once');
        if (!e.answers?.length) err(at, 'no answers');
      }
      if (e.type === 'order' && (!e.words?.length || e.words.length < 3)) err(at, 'words');
      if (e.type === 'translate' && !e.answers?.length) err(at, 'no answers');
      if ((e.type === 'listen' || e.type === 'speak') && !e.text) err(at, 'no text');
    });
    TYPES.forEach((t) => !typesSeen.has(t) && err(w, `no ${t} exercise`));
  }
  GOALS.forEach((g) => !goalsSeen.has(g) && err(level, `no lesson tagged ${g}`));
}
if (only) {
  console.log(`${total} lessons checked (level ${only}).`);
  if (errors.length) {
    console.error(`\n${errors.length} problem(s):\n- ` + errors.join('\n- '));
    process.exit(1);
  }
  console.log('All good ✔');
  process.exit(0);
}

const { placementQuestions: pq } = await import(new URL('../src/content/placement.ts', import.meta.url).href);
for (const lv of ['A1', 'A2', 'B1', 'B2', 'C1']) {
  const qs = pq.filter((q) => q.level === lv);
  if (qs.length < 6) err(`placement ${lv}`, `only ${qs.length} questions`);
  for (const s of ['grammar', 'vocab', 'reading', 'listening'])
    if (!qs.some((q) => q.skill === s)) err(`placement ${lv}`, `no ${s} question`);
}
pq.forEach((q) => {
  if (!(q.answer >= 0 && q.answer < q.options.length)) err(q.id, 'answer out of range');
  if ((q.skill === 'reading' || q.skill === 'listening') && !q.passage) err(q.id, 'missing passage');
});

console.log(`${total} lessons, ${pq.length} placement questions checked.`);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):\n- ` + errors.join('\n- '));
  process.exit(1);
}
console.log('All good ✔');
