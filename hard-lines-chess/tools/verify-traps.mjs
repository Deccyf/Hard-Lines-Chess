// Asks Stockfish whether the traps in src/opening-traps.js are what they say.
//
//   node tools/verify-traps.mjs            exits 1 if any is not
//
// For each: the first punishing move is the best move and at least a point
// clear of the next (or mates); the position it leaves is worth at least a
// point and a half to whoever punishes; and for a trap to avoid, the mistake costs at
// least a point and a half against the best move, and `right` is exactly the moves
// within half a point of the best. 400,000 positions a question, four engines.
import { readFileSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const at = (f) => fileURLToPath(new URL('../' + f, import.meta.url));
const src = ['src/engine/core.js', 'src/notation.js', 'src/pgn.js', 'src/opening-traps.js'].map((f) => readFileSync(at(f), 'utf8').replace(/^export /gm, '')).join('\n');
const S = new Function(src + '; return { Board, sanToMove, moveToUci, moveFromUci, toSan, OPENING_TRAPS };')();
const NODES = 400000;

// Stockfish's loader is an older kind of script than this package's, so it is
// run from a copy outside it.
const home = mkdtempSync(join(tmpdir(), 'traps-'));
for (const f of ['stockfish.js', 'stockfish.wasm']) copyFileSync(at('vendor/stockfish/' + f), join(home, f));

function engine() {
  const p = spawn(process.execPath, [join(home, 'stockfish.js')], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buffer = '', wait = null, lines = {};
  p.stdout.on('data', (d) => {
    buffer += d;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(line);
      if (m) lines[m[1]] = { uci: m[4], cp: m[2] === 'cp' ? +m[3] : (m[3] > 0 ? 10000 - +m[3] : -10000 - +m[3]) };
      if (line.startsWith('bestmove') && wait) { const w = wait; wait = null; w(Object.values(lines)); }
    }
  });
  return {
    ask: (fen, multi) => new Promise((done) => { lines = {}; wait = done; p.stdin.write(`ucinewgame\nsetoption name MultiPV value ${multi}\nposition fen ${fen}\ngo nodes ${NODES}\n`); }),
    quit: () => p.kill(),
  };
}

let bad = 0;
async function check(e, t) {
  const board = new S.Board();
  for (const san of t.line) { const m = S.sanToMove(board, san); if (!m) throw new Error(`${t.id}: ${san} is not legal`); board.make(m); }
  const said = [];
  const no = (why) => { bad++; said.push('  NOT SO: ' + why); };
  let floor = null;
  if (t.kind === 'avoid') {
    const all = (await e.ask(board.fen(), 40)).sort((a, b) => b.cp - a.cp);
    const san = (l) => S.toSan(board, S.moveFromUci(board, l.uci));
    const right = all.filter((l) => l.cp >= all[0].cp - 50).map(san);
    const tempt = all.find((l) => san(l) === t.tempt);
    said.push(`  best ${san(all[0])} ${all[0].cp}, the mistake ${tempt?.cp}`);
    if (!tempt || tempt.cp > all[0].cp - 150) no(`${t.tempt} costs only ${all[0].cp - tempt?.cp}`);
    if ([...right].sort().join() !== [...t.right].sort().join()) no(`right is ${JSON.stringify(right)}`);
    board.make(S.sanToMove(board, t.tempt));
  }
  const two = (await e.ask(board.fen(), 2)).sort((a, b) => b.cp - a.cp);
  const first = S.toSan(board, S.moveFromUci(board, two[0].uci));
  said.push(`  then ${first} ${two[0].cp}, next ${two[1]?.cp} ${two[1] ? S.toSan(board, S.moveFromUci(board, two[1].uci)) : ''}`);
  if (first !== t.win[0]) no(`the best punishment is ${first}, not ${t.win[0]}`);
  const alike = two[1] && t.kind === 'punish' && t.right?.includes(S.toSan(board, S.moveFromUci(board, two[1].uci)));
  if (two[1] && !alike && two[1].cp > two[0].cp - 100) no('another move punishes it about as well');
  if (two[0].cp < 150) no(`it wins only ${two[0].cp}`);
  // And every later move of the punisher's is the best, or gives nothing away.
  for (let i = 0; i < t.win.length; i++) {
    const m = S.sanToMove(board, t.win[i]);
    if (!m) { no(`${t.win[i]} is not legal`); break; }
    if (i > 0 && i % 2 === 0) {
      const [a, b] = (await e.ask(board.fen(), 2)).sort((x, y) => y.cp - x.cp);
      const best = S.toSan(board, S.moveFromUci(board, a.uci));
      if (best !== t.win[i]) no(`at ${t.win[i]} the best move is ${best} (${a.cp}, next ${b?.cp})`);
      else if (b && b.cp > a.cp - 100 && b.cp < 9000) said.push(`  (at ${t.win[i]}: ${a.cp}, next ${b.cp} ${S.toSan(board, S.moveFromUci(board, b.uci))})`);
    }
    board.make(m);
  }
  console.log(`${t.id}\n${said.join('\n')}`);
}
const queue = [...S.OPENING_TRAPS];
await Promise.all(Array.from({ length: 4 }, async () => { const e = engine(); while (queue.length) await check(e, queue.shift()); e.quit(); }));
rmSync(home, { recursive: true, force: true });
console.log(`${S.OPENING_TRAPS.length} traps, ${bad} claims Stockfish does not agree with`);
process.exit(bad ? 1 : 0);
