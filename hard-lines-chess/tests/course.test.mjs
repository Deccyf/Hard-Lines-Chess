// The course on Start here, and the move-safety count behind it, held to
// what they claim without a browser.
//
// A LESSON THAT IS WRONG IS WORSE THAN NO LESSON. A beginner cannot tell a
// broken position from a hard one: a "mate in one" with no mate in it, a
// move to play that is not legal, a "save your piece" where every square is
// attacked, simply reads as "I am bad at this". So every position in
// src/course.js is set up here, and every promise a task makes is checked on
// the board:
//
//   - every position reads, with both kings on it, and has legal moves;
//   - every move a task names is legal there, and a move asked for by its
//     notation is written exactly that way;
//   - where a mate is asked for there is one, and where a safe move is asked
//     for there is one — and a wrong one, or there is nothing to learn;
//   - a "which way is it written" question has exactly one right option, and
//     it is the move on the arrow;
//   - every practice set has enough puzzles at its level in the pack that ships.
//
// And src/safety.js: a loose piece, a piece defended too thinly and an
// allowed mate are found; a fair trade and a position where everything loses
// are not warned about.
import { readFileSync, existsSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const src = [read('src/engine/bundle.js'), read('src/notation.js'), read('src/weak-spots.js'), read('src/safety.js'), read('src/course.js')].join('\n');
const S = new Function(src + '; return { Board, WHITE, BLACK, toSan, moveFromUci, moveToUci, hasLegalReply, COURSE, courseLessons, courseLesson, courseData, courseNext, courseStartFor, courseMoveIsRight, courseChoiceAnswer, courseStageProgress, moveDanger, dangerWords, moveIsSafe, parsePuzzlePack, readPackRow, PUZZLE_THEME_WORDS };')();

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL', name, extra); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

const legal = (fen) => { const b = new S.Board(fen); return b.legalMoves().map((m) => ({ uci: S.moveToUci(m), san: S.toSan(b, m) })); };

// ── every position, every promise ───────────────────────────────────────────
const ids = new Set();
let tasks = 0;
for (const lesson of S.courseLessons()) {
  ok(`lesson ${lesson.id} has a unique id`, !ids.has(lesson.id));
  ids.add(lesson.id);
  ok(`lesson ${lesson.id} says what it teaches`, typeof lesson.idea === 'string' && lesson.idea.length > 40);
  ok(`lesson ${lesson.id} has something to do`, Boolean(lesson.tasks?.length || lesson.pack || lesson.link));
  for (const [i, task] of (lesson.tasks ?? []).entries()) {
    tasks++;
    const name = `${lesson.id} task ${i + 1}`;
    let board;
    try { board = new S.Board(task.fen); } catch (e) { ok(`${name}: position reads`, false, e.message); continue; }
    ok(`${name}: both kings`, board.kings[S.WHITE] >= 0 && board.kings[S.BLACK] >= 0);
    const moves = legal(task.fen);
    ok(`${name}: there are legal moves`, moves.length > 0);
    ok(`${name}: asks something`, typeof task.ask === 'string' && task.ask.length > 5);
    const right = moves.filter((m) => task.goal.type !== 'choose' && S.courseMoveIsRight(task.goal, task.fen, m.uci).ok);
    const wrong = moves.filter((m) => task.goal.type !== 'choose' && !S.courseMoveIsRight(task.goal, task.fen, m.uci).ok);
    const g = task.goal;
    if (g.type === 'moves') {
      for (const uci of g.moves) ok(`${name}: ${uci} is legal`, moves.some((m) => m.uci === uci));
      same(`${name}: exactly the listed moves are right`, right.map((m) => m.uci).sort(), [...g.moves].sort());
    } else if (g.type === 'play') {
      same(`${name}: ${g.san} is a legal move written that way`, right.map((m) => m.san), [g.san]);
    } else if (g.type === 'mate') {
      ok(`${name}: there is a mate`, right.length > 0);
      ok(`${name}: and a move that is not`, wrong.length > 0);
    } else if (g.type === 'safe' || g.type === 'win') {
      ok(`${name}: there is a right answer`, right.length > 0, JSON.stringify(right));
      ok(`${name}: and a wrong one`, wrong.length > 0);
    } else if (g.type === 'legal') {
      same(`${name}: every legal move is right`, wrong.length, 0);
    } else if (g.type === 'choose') {
      const answer = S.courseChoiceAnswer(g, task.fen);
      ok(`${name}: the move on the arrow is legal`, answer !== null);
      same(`${name}: exactly one option is how it is written`, g.options.filter((o) => o === answer).length, 1);
      same(`${name}: the options are all different`, new Set(g.options).size, g.options.length);
    } else {
      ok(`${name}: a goal this file knows`, false, g.type);
    }
  }
}
ok('the course has positions', tasks >= 35, String(tasks));

// The particular claims the prose makes, checked one by one.
const task = (id, n) => S.courseLesson(id).tasks[n];
{
  const t = task('stalemate', 0);
  const said = S.courseMoveIsRight(t.goal, t.fen, 'c1c7');
  ok('Qc7 is called stalemate, as the task warns', !said.ok && /stalemate/.test(said.why), said.why);
  ok('and Qc8 is the mate', S.courseMoveIsRight(t.goal, t.fen, 'c1c8').ok);
}
{
  const t = task('king', 0);
  ok('the king cannot stay on the rook\'s column', !legal(t.fen).some((m) => m.uci === 'e1e2'));
}
{
  const t = task('loose', 2);
  same('against the queen only Nb1 and Nf1 save the knight', legal(t.fen).filter((m) => S.courseMoveIsRight(t.goal, t.fen, m.uci).ok).map((m) => m.san).sort(), ['Nb1', 'Nf1']);
  const why = S.courseMoveIsRight(t.goal, t.fen, 'd2f3').why;
  ok('and Nf3 is told the queen takes it', /Qxf3/.test(why) && /knight on f3/.test(why), why);
}
{
  const t = task('free', 0);
  same('only the undefended knight is free', legal(t.fen).filter((m) => S.courseMoveIsRight(t.goal, t.fen, m.uci).ok).map((m) => m.san), ['Qxf5']);
  ok('and taking the defended one is told why', /axb5/.test(S.courseMoveIsRight(t.goal, t.fen, 'd3b5').why));
}

// ── the practice sets have puzzles to practise on ───────────────────────────
if (existsSync(new URL('../vendor/puzzles/pack.txt', import.meta.url))) {
  const pack = S.parsePuzzlePack(read('vendor/puzzles/pack.txt'));
  for (const lesson of S.courseLessons().filter((l) => l.pack)) {
    const { theme, max, count } = lesson.pack;
    ok(`${lesson.id}: ${theme} is a theme of the pack`, pack.byTheme.has(theme));
    ok(`${lesson.id}: ${theme} has words to say it`, Boolean(S.PUZZLE_THEME_WORDS[theme]));
    const easy = (pack.byTheme.get(theme) ?? []).filter((i) => pack.rating[i] <= max).length;
    ok(`${lesson.id}: at least ${count * 4} ${theme} puzzles rated ${max} or under`, easy >= count * 4, String(easy));
  }
}

// ── the next lesson, and where the placement starts you ─────────────────────
{
  const d = S.courseData(null);
  same('a new course starts at the first lesson', S.courseNext(d).id, 'rook');
  d.start = 'tactics';
  same('a placement that starts you at tactics gives the fork first', S.courseNext(d).id, 'fork');
  for (const l of S.courseLessons().filter((x) => x.stage === 'tactics' || x.stage === 'opening' || x.stage === 'endgames')) d.lessons[l.id] = { done: true };
  same('and when those are done, goes back to the start', S.courseNext(d).id, 'rook');
  for (const l of S.courseLessons()) d.lessons[l.id] = { done: true };
  same('and is finished when all are done', S.courseNext(d), null);
  same('a beginner who does not know the rules starts at the rules', S.courseStartFor({ rules: 'no' }, 1500), 'rules');
  same('placed under 800, keeping your pieces', S.courseStartFor({ rules: 'yes' }, 650), 'safety');
  same('placed at 1000, the mates', S.courseStartFor({ rules: 'yes' }, 1000), 'mates');
  same('placed at 1500, the opening', S.courseStartFor({ rules: 'yes' }, 1500), 'opening');
  same('stored rubbish reads as a new course', S.courseData('nonsense').lessons, {});
}

// ── is it safe? ─────────────────────────────────────────────────────────────
{
  const d = S.moveDanger('k7/8/8/4p3/8/8/8/K2Q4 w - - 0 1', 'd1d4');
  ok('a queen put where a pawn takes it is warned about', d?.kind === 'piece' && d.replySan === 'exd4' && d.loose && d.loss === 900, JSON.stringify(d));
  ok('and said so', /exd4 takes it for free, about 9 points/.test(S.dangerWords(d, 'Qd4')), S.dangerWords(d, 'Qd4'));
}
{
  // Fool's mate: after 1.f3 e5, 2.g4 lets the queen in.
  const fen = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq e6 0 2';
  const d = S.moveDanger(fen, 'g2g4');
  ok('a move that allows mate is warned about', d?.kind === 'mate' && d.replySan === 'Qh4#', JSON.stringify(d));
  ok('and said so', /Qh4#, and that is checkmate/.test(S.dangerWords(d, 'g4')));
  same('and a move that does not, is not', S.moveDanger(fen, 'b1c3'), null);
}
same('a fair trade is not warned about', S.moveDanger('k7/8/4p3/3n4/8/8/6B1/K7 w - - 0 1', 'g2d5'), null);
{
  // A rook defended once by the queen, attacked by a knight: the knight takes
  // it, the queen takes back, and that is five points for three.
  const d = S.moveDanger('k7/8/2n5/8/3R4/8/8/K2Q4 w - - 0 1', 'd1d2');
  ok('a piece defended too thinly is warned about', d?.kind === 'piece' && d.replySan === 'Nxd4' && !d.loose && d.loss === 200, JSON.stringify(d));
  ok('and said so', /taking back does not make up for it, and you come out about 2 points down/.test(S.dangerWords(d, 'Qd2')));
}
same('where every move loses as much, nothing is said', S.moveDanger('4r1k1/8/8/8/8/8/4Q3/4K3 w - - 0 1', 'e1d1') === null || S.moveDanger('4r1k1/8/8/8/8/8/4Q3/4K3 w - - 0 1', 'e1d1').better >= 200, true);
ok('a safe move is safe', S.moveIsSafe('k7/8/8/3p4/4N3/8/8/K7 w - - 0 1', 'e4c3'));
ok('a king move that leaves the knight to the pawn is not', !S.moveIsSafe('k7/8/8/3p4/4N3/8/8/K7 w - - 0 1', 'a1b1'));

console.log(`${pass} checks, ${fail} failed — ${tasks} positions in ${S.courseLessons().length} lessons`);
if (fail) process.exit(1);
