// What a lesson says aloud: notation as a person would say it, sentences kept
// whole, and only what is really on the board pointed at. And every sentence
// of every opening, plan, trap and game, for notation left unsaid.
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
const src = ['engine/bundle.js', 'notation.js', 'pgn.js', 'openings.js', 'store.js', 'daily.js', 'opening-traps.js', 'opening-plans.js', 'opening-deeper.js', 'model-games.js', 'opening-path.js', 'opening-more.js', 'course.js', 'speak.js'].map((f) => read(f).replace(/^export /gm, '').replace(/^import .*$/gm, '')).join('\n');
const S = new Function('window', 'localStorage', 'navigator', src + '; return { spokenMove, spokenChess, sentencesOf, beatsOf, Speech, OPENINGS, OPENING_PLANS, OPENING_DEEPER, OPENING_TRAPS, MODEL_GAMES, COURSE, Board, nameToSquare };')({}, undefined, { language: 'en-GB' });
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL', name, extra); } };
const same = (name, got, want) => ok(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);

for (const [san, said] of [['Bc4', 'bishop C4'], ['Nxf7', 'knight takes F7'], ['exd5', 'E takes D5'], ['e4', 'E4'], ['Nbd2', 'knight from B to D2'], ['R1xa3', 'rook from 1 takes A3'],
  ['Qxf7#', 'queen takes F7, checkmate'], ['Bb5+', 'bishop B5, check'], ['O-O', 'castles kingside'], ['O-O-O+', 'castles queenside, check'], ['e8=Q', 'E8, and becomes a queen']]) same(san, S.spokenMove(san), said);

for (const [text, said] of [
  ['This invites 4.Ng5 and the Fried Liver - and you decline.', 'This invites knight G5 and the Fried Liver, and you decline.'],
  ['Compare 1...e5, where f7 stares at c4.', 'Compare E5, where F7 stares at C4.'],
  ['They play O-O. Now play Re1.', 'They castle kingside. Now play rook E1.'],
  ['You prepare ...d5 with the c-pawn.', 'You prepare D5 with the C pawn.'],
  ['It goes on 21...Qxf5 22.Rxb2 Rxe6.', 'It goes on queen takes F5, rook takes B2, rook takes E6.'],
  ['It goes on 22…Rxb2.', 'It goes on rook takes B2.'],
  ['A mistake: 5.Bd3?, losing a pawn.', 'A mistake: bishop D3, losing a pawn.'],
]) same(text, S.spokenChess(text), said);
same('a move number ends no sentence', S.sentencesOf('Then 4.Ng5 comes. It hits f7.'), ['Then 4.Ng5 comes.', 'It hits f7.']);

const start = new S.Board().fen();
const [b] = S.beatsOf('The knight goes Nf3 and later Ng5 hits f7.', { fen: start });
same('the squares named are lit', b.squares, ['f3', 'g5', 'f7'].map(S.nameToSquare));
same('and only a move that can be made has an arrow', b.arrows, [{ from: S.nameToSquare('g1'), to: S.nameToSquare('f3'), kind: 'threat' }]);

// ── everything the lessons can say ─────────────────────────────────────────
const texts = [
  ...S.OPENINGS.flatMap((o) => [o.plan, ...o.ideas, ...(o.variations ?? []).flatMap((v) => v.ideas)]),
  ...Object.values(S.OPENING_PLANS).flatMap((p) => [p.aim, ...p.ideas]), ...Object.values(S.OPENING_DEEPER).flat().flatMap((v) => v.ideas),
  ...S.OPENING_TRAPS.flatMap((t) => [t.ask, t.why, t.tempts]), ...S.MODEL_GAMES.flatMap((g) => g.keys.map((k) => k.note)),
  ...S.COURSE.flatMap((s) => s.lessons.flatMap((l) => [l.idea, ...(l.tasks ?? []).map((t) => t.ask)])),
].filter(Boolean);
const left = texts.map((t) => S.spokenChess(t)).filter((t) => /\b[KQRBN]x?[a-h][1-8]\b|\b[a-h]x[a-h][1-8]\b|O-O|\d\.\.\.|\.\.\.|\b\d+\.[A-Za-z]|…|undefined|\d[a-z]|[a-z]\d/.test(t));
ok(`${texts.length} texts have no notation left in them`, !left.length, left.slice(0, 6).join('\n    '));

// ── saying it ──────────────────────────────────────────────────────────────
same('with nothing to speak with there is no voice', S.Speech.engine(), null);
console.log(`${pass} checks, ${fail} failed — ${texts.length} texts`);
if (fail) process.exit(1);
