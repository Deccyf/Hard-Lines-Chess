// Openings step by step: what is asked, in what order, and when again.
//
// None of this crashes when it is wrong. A lesson that never asks a move it
// taught, a "wrong" option that is the right reason, a miss that is not asked
// again, a card that goes a fortnight out in one sitting — each looks like a
// working lesson. So every lesson of every opening is built here, and each
// rule src/opening-path.js states is held to a case where breaking it shows.
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const src = ['engine/bundle.js', 'notation.js', 'pgn.js', 'openings.js', 'store.js', 'daily.js', 'opening-traps.js', 'opening-path.js'].map(read).join('\n');
const S = new Function('window', 'localStorage', src + `; return { OPENINGS, Board, SRS, toSan, moveFromUci, moveToUci, sanToMove, pathNodes, pathLines, pathLessons, pathItems, pathProgress,
  pathReason, pathPiece, pathPlace, pathDue, pathRemember, pathAlsoRight, pathRun, pathItem, pathMiss, pathNext, pathWorth, pathEarn, pathShare, openingPathData, dailyRun, PATH_LIVES, PATH_MIXED, PATH_XP };`)({}, undefined);

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL', name, extra); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
const seeded = (seed) => () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

// ── every lesson of every opening ──────────────────────────────────────────
let lessons = 0, whys = 0;
const ids = new Set();
for (const opening of S.OPENINGS) {
  const path = S.pathLessons(opening);
  ok(`${opening.id}: seven or eight lessons, a pawn's walk`, path.length === 7 || path.length === 8, String(path.length));
  same(`${opening.id}: it ends with all of it mixed`, path.at(-1).kind, 'mixed');
  const lines = S.pathLines(opening);
  const taught = new Set();
  for (const lesson of path) {
    lessons++;
    ok(`${lesson.id} has its own id`, !ids.has(lesson.id)); ids.add(lesson.id);
    for (const seed of [1, 7, 99]) {
      const items = S.pathItems(opening, lesson, seeded(seed));
      const plays = items.filter((i) => i.type === 'play');
      ok(`${lesson.id} asks for moves`, plays.length >= 3, String(plays.length));
      ok(`${lesson.id} is minutes, not an evening`, items.length <= 14, String(items.length));
      for (const item of items) {
        const n = item.node;
        const board = new S.Board(n.fen);
        ok(`${lesson.id}: ${n.san} is yours to play there`, (board.turn === 8) === (opening.side === 'white'));
        same(`${lesson.id}: and is written that way`, S.toSan(board, S.moveFromUci(board, n.uci)).replace(/[+#]$/, ''), n.san.replace(/[+#]$/, ''));
        if (n.before) {
          const b = new S.Board(n.before);
          b.make(S.moveFromUci(b, n.theirUci));
          same(`${lesson.id}: their move leads to it`, b.fen(), n.fen);
        }
        if (item.type === 'show') taught.add(n.key);
        if (item.type === 'why') {
          whys++;
          same(`${lesson.id}: three reasons, all different`, new Set(item.options).size, 3);
          ok(`${lesson.id}: the right one among them`, item.options.includes(item.answer) && item.idea.startsWith(item.answer));
          const all = lines.flatMap((l) => l.nodes.flatMap((x) => [[x.san, x.idea], [x.theirSan, x.theirIdea]])).filter(([, idea]) => idea);
          for (const option of item.options.filter((o) => o !== item.answer)) {
            ok(`${lesson.id}: a wrong reason is another piece's`, all.filter(([, idea]) => S.pathReason(idea) === option).every(([san]) => S.pathPiece(san) !== S.pathPiece(item.san)), option);
          }
        }
      }
      if (lesson.kind === 'mixed') {
        same(`${lesson.id} asks no position twice`, new Set(plays.map((i) => S.pathPlace(i.node.fen))).size, plays.length);
        for (const l of lines.slice(1)) {
          const answer = l.nodes.find((n) => n.ply >= l.at);
          ok(`${lesson.id} asks your answer to ${l.name}`, plays.some((i) => S.pathPlace(i.node.fen) === S.pathPlace(answer.fen)));
        }
      }
      // Nothing is asked that no lesson before it has shown.
      for (const i of plays) ok(`${lesson.id}: ${i.node.san} was shown first`, taught.has(i.node.key), i.node.key);
    }
  }
  const every = new Set(lines.flatMap((l) => l.nodes.map((n) => n.key)));
  same(`${opening.id}: the path shows every move of yours`, taught.size, every.size);
}

// ── a miss comes back, until it is right first time ────────────────────────
{
  const node = { san: 'e4' };
  const run = S.pathRun([{ type: 'show', node }, { type: 'play', node }, { type: 'play', node: { san: 'd4' } }]);
  S.pathMiss(run);
  ok('a move being shown cannot be missed', !run.missed);
  S.pathNext(run);
  S.pathMiss(run); S.pathMiss(run); S.pathNext(run);
  S.pathNext(run);
  same('the missed one is asked again', S.pathItem(run)?.node.san, 'e4');
  S.pathMiss(run); S.pathNext(run);
  same('and again when it is missed again', S.pathItem(run)?.node.san, 'e4');
  S.pathNext(run);
  same('and then the lesson is over', S.pathItem(run), null);
  same('one of the two was right first time', [run.right, run.of], [1, 2]);
  same('a lesson with a miss has no bonus', S.pathWorth('learn', run), S.PATH_XP.lesson);
  const clean = S.pathRun([{ type: 'play', node }]); S.pathNext(clean);
  same('one without has', S.pathWorth('learn', clean), S.PATH_XP.lesson + S.PATH_XP.clean);
}
{
  const run = S.pathRun(Array.from({ length: 6 }, () => ({ type: 'play', node: { san: 'e4' } })), { lives: S.PATH_LIVES });
  for (let i = 0; i < 2; i++) { S.pathMiss(run); S.pathNext(run); }
  ok('two misses leave the mixed test going', S.pathItem(run) !== null);
  same('and it does not grow', run.queue.length, 6);
  S.pathMiss(run); S.pathNext(run);
  same('the third ends it', [S.pathItem(run), run.out], [null, true]);
  same('worth nothing', S.pathWorth('mixed', run), 0);
}

// ── a move's memory ────────────────────────────────────────────────────────
{
  const italian = S.OPENINGS.find((o) => o.id === 'italian-game');
  const data = S.openingPathData(null);
  const [first, second] = S.pathNodes(italian);
  S.pathRemember(data, first.key, true, 100);
  const once = data.moves[first.key].due;
  S.pathRemember(data, first.key, true, 100);
  same('right twice in a day moves a card once', data.moves[first.key].due, once);
  same('it is not due yet', S.pathDue(data, S.OPENINGS).length, 0);
  S.pathRemember(data, first.key, true, 200);
  ok('right on another day moves it on', data.moves[first.key].due > once);
  S.pathRemember(data, first.key, false, 200);
  same('a miss always counts', data.moves[first.key].interval, 1);
  data.moves[first.key].due = 1000; S.pathRemember(data, second.key, true, 1); data.moves[second.key].due = 500;
  same('due moves come oldest first', S.pathDue(data, S.OPENINGS).map((n) => n.san), [second.san, first.san]);
  same('a move with no card is not due: it has not been taught', S.pathDue(S.openingPathData(null), S.OPENINGS), []);
  // 5.O-O and 5.Bb3 belong to the same Italian position, by two roads.
  const both = S.pathNodes(italian).find((n) => n.san === 'O-O');
  ok('the other line\'s move in the same place is known to be right too', S.pathAlsoRight(italian, both, 'Bb3'));
  ok('and a move of neither is not', !S.pathAlsoRight(italian, both, 'h3'));
  ok('nor is the move itself "also"', !S.pathAlsoRight(italian, both, 'O-O'));
}

// ── the day ────────────────────────────────────────────────────────────────
{
  const data = S.openingPathData({ goal: 20 });
  const day = (n) => new Date(2026, 11, n, 12).getTime();
  same('half the goal is not a day', S.pathEarn(data, 10, day(1)).done, false);
  same('the goal is', S.pathEarn(data, 10, day(1)).done, true);
  data.goal = 40;
  same('a day reached stays reached when the goal goes up', S.pathEarn(data, 10, day(1)).done, true);
  data.goal = 10; S.pathEarn(data, 10, day(2));
  same('two days running', S.dailyRun(data.days, day(2)).run, 2);
  same('a day gone past ends it', S.dailyRun(data.days, day(4)).run, 0);
  same('and it all adds up', data.xp, 40);
  same('stored rubbish reads as nothing done', S.openingPathData('x'), S.openingPathData(null));
}
{
  const o = S.OPENINGS[0], data = S.openingPathData(null);
  same('the first lesson is next', S.pathProgress(data, o).next.id, `${o.id}/learn/0`);
  for (const l of S.pathLessons(o)) data.done[l.id] = { at: 1 };
  same('and none is when all are done', S.pathProgress(data, o).next, null);
}

console.log(`${pass} checks, ${fail} failed — ${lessons} lessons in ${S.OPENINGS.length} openings, ${whys} questions about reasons`);
if (fail) process.exit(1);
