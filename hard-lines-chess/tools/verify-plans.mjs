// Asks Stockfish whether the plans in src/opening-plans.js are sound: each of
// your moves within four tenths of a point of the best, and none of the
// replies worse than nine tenths — so that a plan is not one that only works
// against mistakes. Exits 1 if any is not. About fifteen seconds.
import { readFileSync } from 'node:fs';
import { withStockfish, repo } from './stockfish-node.mjs';
const src = ['engine/core.js', 'notation.js', 'pgn.js', 'openings.js', 'opening-plans.js'].map((f) => readFileSync(repo('src/' + f), 'utf8').replace(/^export /gm, '')).join('\n');
const S = new Function(src + '; return { Board, toSan, sanToMove, moveFromUci, moveToUci, OPENINGS, OPENING_PLANS };')();
let bad = 0;
await withStockfish(S.OPENINGS.filter((o) => S.OPENING_PLANS[o.id]), async (e, o) => {
  const b = new S.Board();
  for (const san of o.line) b.make(S.sanToMove(b, san));
  const said = [];
  for (const san of S.OPENING_PLANS[o.id].line) {
    const move = S.sanToMove(b, san);
    if (!move) { bad++; said.push(`${san} IS NOT LEGAL`); break; }
    const mine = (b.turn === 8) === (o.side === 'white');
    const { lines } = await e.ask(b.fen(), { nodes: 150000, multi: 5 });
    let cp = lines.find((l) => l.move === S.moveToUci(move))?.cp;
    if (cp === undefined) { const c = new S.Board(b.fen()); c.make(move); cp = -(await e.ask(c.fen(), { nodes: 150000 })).lines[0].cp; }
    const loss = lines[0].cp - cp, no = loss > (mine ? 40 : 90);
    if (no) bad++;
    said.push(`${san}${mine ? ` ${(cp / 100).toFixed(2)}` : ''}${no ? ` NOT SO: ${(loss / 100).toFixed(2)} behind ${S.toSan(b, S.moveFromUci(b, lines[0].move))}` : ''}`);
    b.make(move);
  }
  console.log(`${o.id}: ${said.join('  ')}`);
});
console.log(`${Object.keys(S.OPENING_PLANS).length} plans, ${bad} moves Stockfish does not agree with`);
process.exit(bad ? 1 : 0);
