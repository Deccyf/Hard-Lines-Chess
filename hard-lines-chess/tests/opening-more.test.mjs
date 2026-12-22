// After an opening's lessons: the plan, the model games, fixing a place your
// own games leave the line, the computer playing into an opening, and the one
// count of days.
//
// WHETHER A PLAN'S MOVES ARE GOOD is Stockfish's to say, in
// tools/verify-plans.mjs. This holds what can be held on every run.
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const src = ['engine/bundle.js', 'notation.js', 'pgn.js', 'openings.js', 'store.js', 'daily.js', 'opening-traps.js', 'opening-plans.js', 'opening-deeper.js', 'model-games.js', 'opening-path.js', 'opening-more.js', 'deviation.js'].map(read).join('\n');
const S = new Function('window', 'localStorage', src + `; return { OPENINGS, OPENING_PLANS, MODEL_GAMES, Board, toSan, sanToMove, moveToUci, moveFromUci, hasLegalReply,
  planNodes, planItems, modelGame, gameItems, fixItems, fixSince, openingMap, openingReply, openingStanding, openingPathData, pathDue, pathRemember, practisedToday, dailyRun, dayKey, collectDeviations, OPENING_DEEPER, pathNodes, pathItems, pathProgress, pathPlace, deeperLessons, deeperNodes, openingBranchLine, shufflePool };`)({}, undefined);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL', name, extra); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const opening = (id) => S.OPENINGS.find((o) => o.id === id);

const played = (name, moves) => {
  const b = new S.Board();
  for (const san of moves) {
    const m = S.sanToMove(b, san);
    if (!m) { ok(`${name}: ${san} is legal`, false); return b; }
    same(`${name}: written as it is`, S.toSan(b, m), san);
    b.make(m);
  }
  return b;
};

// ── the plans ──────────────────────────────────────────────────────────────
for (const o of S.OPENINGS) {
  const plan = S.OPENING_PLANS[o.id];
  ok(`${o.id} has a plan`, Boolean(plan));
  if (!plan) continue;
  played(`${o.id}'s plan`, [...o.line, ...plan.line]);
  const nodes = S.planNodes(o);
  same(`${o.id}: a reason for each of your moves`, nodes.map((n) => n.idea), plan.ideas);
  ok(`${o.id}: two moves at least`, nodes.length >= 2 && plan.aim.length > 20);
  const items = S.planItems(o);
  ok(`${o.id}: every item can be asked`, items.every((i) => i.node && i.node.uci && i.node.before));
}
ok('nobody has a plan without an opening', Object.keys(S.OPENING_PLANS).every(opening));

// ── the games ──────────────────────────────────────────────────────────────
for (const g of S.MODEL_GAMES) {
  const name = `${g.white} – ${g.black}`;
  ok(`${name}: an opening`, Boolean(opening(g.opening)));
  const sans = g.moves.split(' ');
  const end = played(name, sans);
  const white = opening(g.opening).side === 'white';
  same(`${name}: mate is written where it is mate`, sans.at(-1).endsWith('#'), end.inCheck() && !S.hasLegalReply(end));
  ok(`${name}: says whose game it was and where from`, g.white && g.black && g.event && g.date && /^https:\/\/lichess\.org\//.test(g.url) && g.elo.length === 2);
  ok(`${name}: something to find`, g.keys.length >= 2);
  for (const k of g.keys) {
    same(`${name}: the key at ${k.ply}`, sans[k.ply], k.san);
    ok(`${name}: ${k.san} is the opening's side's`, (k.ply % 2 === 0) === white);
    ok(`${name}: ${k.san} has a note, in points a person would say`, k.note.length >= 10 && !/\d{3,}(\.\d)? points/.test(k.note), k.note);
  }
  // Watched through, the leads and the questions are the whole game up to the last question.
  const board = new S.Board();
  for (const { node } of S.gameItems(g)) {
    same(`${name}: a lead starts where the last left off`, node.leadFrom, board.fen());
    for (const uci of [...node.lead, node.theirUci]) board.make(S.moveFromUci(board, uci));
    same(`${name}: and ends at the question`, board.fen(), node.fen);
  }
}

// ── your own games ─────────────────────────────────────────────────────────
const it = opening('italian-game');
const row = { key: 'k', openingId: it.id, variation: null, side: 'white', ply: 5, played: 'Bb5', book: 'Bc4', prefix: it.line.slice(0, 4), times: 3 };
const items = S.fixItems(row, it, () => 0.5);
ok('the place itself is asked first, with what you play there', items[0].node.san === 'Bc4' && items[0].node.tempt === 'Bb5' && /3 times and played Bb5/.test(items[0].node.ask) && !items[0].node.ask.includes('Bc4'));
same('then the line from the start up to it', items.filter((i) => i.type === 'play').slice(1).map((i) => i.node.san), ['e4', 'Nf3', 'Bc4']);
same('a move no longer in the book is no lesson', S.fixItems({ ...row, book: 'd4' }, it), null);
// Every move of yours in every line, left once: the report's own row makes a lesson.
let rows = 0;
for (const o of S.OPENINGS) {
  for (const line of [o.line, ...(o.variations ?? []).map((v) => v.line)]) {
    const b = new S.Board();
    line.forEach((san, ply) => {
      if ((ply % 2 === 0) === (o.side === 'white')) {
        const other = b.legalMoves().map((m) => S.toSan(b, m)).find((x) => /^[ah][36]$/.test(x)) ?? S.toSan(b, b.legalMoves()[0]);
        const got = S.collectDeviations([{ at: 1, side: o.side, sans: [...line.slice(0, ply), other] }], S.OPENINGS).rows[0];
        if (got) { rows++; ok(`${got.key} ${got.variation}: can be worked on`, S.fixItems(got, opening(got.openingId))?.length); }
      }
      b.make(S.sanToMove(b, san));
    });
  }
}
ok('there were rows to try', rows > 400, rows);
const game = (at, sans, side = 'white') => ({ at, side, sans });
same('since then', S.fixSince(row, [
  game(1, [...row.prefix, 'Bb5']), game(11, [...row.prefix, 'Bb5']), game(12, [...row.prefix, 'Bc4']), game(13, [...row.prefix, 'd4']),
  game(14, ['d4', 'd5']), game(15, row.prefix), game(16, [...row.prefix, 'Bb5'], 'black'),
], 10), { reached: 3, right: 1, again: 1 });

// ── the computer playing into it ───────────────────────────────────────────
for (const o of S.OPENINGS) {
  const map = S.openingMap(o), white = o.side === 'white';
  let seed = 7;
  const rng = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let n = 0; n < 12; n++) {
    const b = new S.Board(), ucis = [];
    for (;;) {
      const uci = S.openingReply(map, b.fen(), rng);
      if (!uci) break;
      const m = S.moveFromUci(b, uci);
      if (!m) { ok(`${o.id}: ${uci} is legal`, false); break; }
      const st = S.openingStanding(map, ucis, white);
      if (st.state !== 'in') ok(`${o.id}: in it all the way`, false, JSON.stringify(st));
      ucis.push(uci); b.make(m);
    }
    ok(`${o.id}: goes some way`, ucis.length >= 6, ucis.length);
    same(`${o.id}: and then it is over`, S.openingStanding(map, ucis, white).state, 'over');
  }
}
const map = S.openingMap(it);
const left = S.openingStanding(map, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'], true);
ok('leaving it is noticed, with what it plays', left.state === 'left' && left.ply === 4 && left.played === 'Bb5' && left.book.includes('Bc4'), JSON.stringify(left));
same('their leaving is not yours', S.openingStanding(map, ['e2e4', 'h7h5'], true).state, 'over');

// ── what people really play ────────────────────────────────────────────────
for (const [id, lines] of Object.entries(S.OPENING_DEEPER)) {
  const o = opening(id);
  ok(`${id} is an opening`, Boolean(o));
  const known = new Set([o.line, ...o.variations.map((v) => v.line)].map((l) => l.join(' ')));
  lines.forEach((l, i) => {
    const name = `${id}, ${l.name}`;
    played(name, l.line);
    const base = l.from === undefined ? o.line : (typeof l.from === 'string' ? lines[Number(l.from.slice(1))].line : o.variations[l.from].line);
    same(`${name}: leaves the line it says it does`, l.line.slice(0, l.at), base.slice(0, l.at));
    ok(`${name}: and there`, l.line[l.at] !== base[l.at] && (l.at % 2 === 0) !== (o.side === 'white'));
    same(`${name}: a reason for every move`, l.ideas.length, l.line.length - l.at);
    ok(`${name}: ends on a move of yours, with something to learn`, S.deeperNodes(o)[i].nodes.filter((n) => n.ply >= l.at).length >= 3 && ((l.line.length - 1) % 2 === 0) === (o.side === 'white'));
    ok(`${name}: a share of real games`, l.share > 0.05 && l.share < 0.6);
    ok(`${name}: is not one of the lines already here`, ![...known].some((k) => k.startsWith(l.line.slice(0, l.at + 1).join(' '))));
    const lesson = S.deeperLessons(o)[i];
    const items = S.pathItems(o, lesson, () => 0.4);
    ok(`${name}: makes a lesson, shown and then asked`, items.filter((x) => x.type === 'show').length >= 3 && items.some((x) => x.type === 'play') && items.every((x) => x.node));
    const { ideas } = S.openingBranchLine(o, `d${i}`);
    ok(`${name}: and every move before it has its reason too`, ideas.length === l.line.length && ideas.every(Boolean));
  });
  ok(`${id}: they are no part of finishing the path`, S.pathProgress(S.openingPathData({}), o).lessons.every((l) => l.kind !== 'deeper'));
}
const learnt = S.openingPathData({});
const [last] = S.deeperNodes(it)[0].nodes.slice(-1);
S.pathRemember(learnt, last.key, true, 1);
ok('what is learnt there comes up in practice', S.pathDue({ ...learnt, moves: { [last.key]: { ...learnt.moves[last.key], due: 1 } } }, S.OPENINGS).some((n) => n.key === last.key) && S.shufflePool(learnt, S.OPENINGS).length === 1);
const away = S.collectDeviations([{ at: 1, side: 'white', sans: 'e4 e5 Nf3 Nc6 Bc4 h6 a3'.split(' ') }], S.OPENINGS).rows[0];
ok('and a game that goes wrong there is seen, and can be put right', away.book === 'd4' && S.fixItems(away, it)?.length > 3, JSON.stringify(away));

// ── practiced again later ──────────────────────────────────────────────────
const data = S.openingPathData({});
same('nothing worked on yet', data.fixed, {});
const planned = S.planNodes(it)[0];
ok('a plan\'s moves have cards of their own', planned.key && !S.pathNodes(it).some((n) => n.key === planned.key));

// ── one count of days ──────────────────────────────────────────────────────
const DAY = 86400000, t = new Date(2026, 5, 10, 12).getTime();
const daily = { days: {} };
ok('a goal reached makes a day', S.practisedToday(daily, 'openings', t - DAY));
ok('a course lesson makes the next', S.practisedToday(daily, 'course', t));
ok('and only the first of a day does', !S.practisedToday(daily, 'openings', t) && daily.days[S.dayKey(t)].by === 'course');
same('they are one run', S.dailyRun(daily.days, t).run, 2);

console.log(`${pass} checks, ${fail} failed — ${Object.keys(S.OPENING_PLANS).length} plans, ${S.MODEL_GAMES.length} games`);
if (fail) process.exit(1);
