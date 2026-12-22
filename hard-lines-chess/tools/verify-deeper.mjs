// Asks Stockfish whether the lines in src/opening-deeper.js are sound: each of
// your moves within four tenths of a point of the best. Theirs are what people
// play and are allowed to be mistakes, but one that loses more than a point has
// to be named here, so that it is there on purpose. Exits 1 if any is not so.
// About half a minute. After changing a line, run it.
import { readFileSync } from 'node:fs';
import { withStockfish, repo } from './stockfish-node.mjs';
const src = ['engine/core.js', 'notation.js', 'pgn.js', 'openings.js', 'opening-deeper.js'].map((f) => readFileSync(repo('src/' + f), 'utf8').replace(/^export /gm, '')).join('\n');
const S = new Function(src + '; return { Board, toSan, sanToMove, moveFromUci, moveToUci, OPENINGS, OPENING_DEEPER };')();
/** Their mistakes that a line is about. */
const MEANT = new Set(['italian-game|3...h6, a pawn move instead of a piece|Nf6', 'italian-game|3...Bg4 in the Philidor|Nf6', 'caro-kann-classical|5.Ng5 and the knight that takes on f7|Nxf7', 'scandinavian-qd6|2.Nf3, leaving the pawn|Nf3']);
let bad = 0, n = 0;
await withStockfish(Object.entries(S.OPENING_DEEPER).flatMap(([id, lines]) => lines.map((l) => ({ id, l }))), async (e, { id, l }) => {
  const white = S.OPENINGS.find((o) => o.id === id).side === 'white', b = new S.Board(), said = [];
  n++;
  for (let i = 0; i < l.line.length; i++) {
    const move = S.sanToMove(b, l.line[i]);
    if (!move) { bad++; said.push(`${l.line[i]} IS NOT LEGAL`); break; }
    if (i >= l.at) {
      const mine = (i % 2 === 0) === white;
      const { lines } = await e.ask(b.fen(), { nodes: 300000, multi: 6 });
      let cp = lines.find((x) => x.move === S.moveToUci(move))?.cp;
      if (cp === undefined) { const c = new S.Board(b.fen()); c.make(move); cp = -(await e.ask(c.fen(), { nodes: 300000 })).lines[0].cp; }
      const loss = lines[0].cp - cp, no = mine ? loss > 40 : loss > 100 && !MEANT.has(`${id}|${l.name}|${l.line[i]}`);
      if (no) bad++;
      said.push(`${l.line[i]}${mine ? ` ${(cp / 100).toFixed(2)}` : ''}${no ? ` NOT SO: ${(loss / 100).toFixed(2)} behind ${S.toSan(b, S.moveFromUci(b, lines[0].move))}` : ''}`);
    }
    b.make(move);
  }
  console.log(`${id}, ${l.name}: ${said.join('  ')}`);
});
console.log(`${n} lines, ${bad} moves Stockfish does not agree with`);
process.exit(bad ? 1 : 0);
