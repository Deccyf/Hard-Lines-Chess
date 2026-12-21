// Stockfish as the page has it, run from node: several at once, each asked
// { fen, nodes, multi } and answering with its lines, best first, and with
// the same answer the page's driver gives explain.js.
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const repo = (f) => fileURLToPath(new URL('../' + f, import.meta.url));

/** Run `job(engine, item)` over every item, `count` engines at a time. */
export async function withStockfish(items, job, count = 4) {
  // Its loader is an older kind of script than this package's, so it is run
  // from a copy outside it.
  const home = mkdtempSync(join(tmpdir(), 'stockfish-'));
  for (const f of ['stockfish.js', 'stockfish.wasm']) copyFileSync(repo('vendor/stockfish/' + f), join(home, f));
  const queue = [...items];
  try {
    await Promise.all(Array.from({ length: count }, async () => {
      const e = start(join(home, 'stockfish.js'));
      while (queue.length) await job(e, queue.shift());
      e.quit();
    }));
  } finally { rmSync(home, { recursive: true, force: true }); }
}

function start(file) {
  const p = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buffer = '', wait = null, lines = {}, depth = 0;
  p.stdout.on('data', (d) => {
    buffer += d;
    for (let i; (i = buffer.indexOf('\n')) >= 0; buffer = buffer.slice(i + 1)) {
      const line = buffer.slice(0, i);
      const m = / depth (\d+).* multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/.exec(line);
      if (m && !/upperbound|lowerbound/.test(line)) {
        depth = +m[1];
        const pv = m[5].trim().split(' ');
        lines[m[2]] = { move: pv[0], pv, score: m[3] === 'cp' ? { cp: +m[4] } : { mate: +m[4] }, cp: m[3] === 'cp' ? +m[4] : (m[4] > 0 ? 10000 - +m[4] : -10000 - +m[4]) };
      }
      if (line.startsWith('bestmove') && wait) { const w = wait; wait = null; w({ best: line.split(' ')[1], depth, lines: Object.values(lines).sort((a, b) => b.cp - a.cp) }); }
    }
  });
  return {
    ask: (fen, { nodes = 250000, multi = 1 } = {}) => new Promise((done) => { lines = {}; wait = done; p.stdin.write(`ucinewgame\nsetoption name MultiPV value ${multi}\nposition fen ${fen}\ngo nodes ${nodes}\n`); }),
    quit: () => p.kill(),
  };
}
