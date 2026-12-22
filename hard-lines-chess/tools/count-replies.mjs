// What people play against the openings here, and which of it they have no
// answer to: where the shares in src/opening-deeper.js are from.
//
//   curl -r 0-1300000000 https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst \
//     | zstdcat | node tools/count-replies.mjs italian-game
//
// The start of a month is over a million games, and enough. Counted are rated
// games with both players between 800 and 1600, no more than 200 apart, at
// three minutes a side or more. A star marks a reply with no answer yet; the
// figure after it is how your side scored. Reading is most of the time: about
// fifteen minutes for that much of the file.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8').replace(/^export /gm, '');
const src = ['engine/bundle.js', 'notation.js', 'pgn.js', 'openings.js', 'store.js', 'daily.js', 'opening-traps.js', 'opening-plans.js', 'opening-deeper.js', 'model-games.js', 'opening-path.js', 'opening-more.js'].map(read).join('\n');
const S = new Function('window', 'localStorage', src + '; return { OPENINGS, openingMap, pathPlace, Board, sanToMove };')({}, undefined);
const wanted = process.argv.slice(2);

const root = new Map();
let head = {}, kept = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const tag = /^\[(WhiteElo|BlackElo|TimeControl|Result) "(.*)"\]/.exec(line);
  if (tag) { head[tag[1]] = tag[2]; continue; }
  if (!line.startsWith('1.')) continue;
  const w = Number(head.WhiteElo), b = Number(head.BlackElo);
  const result = { '1-0': 1, '0-1': 0, '1/2-1/2': 0.5 }[head.Result];
  if (w >= 800 && w < 1600 && b >= 800 && b < 1600 && Math.abs(w - b) <= 200 && parseInt(head.TimeControl, 10) >= 180 && result !== undefined) {
    kept++;
    let at = root;
    for (const san of line.slice(0, 1400).replace(/\{[^}]*\}|\d+\.+|[?!]+/g, ' ').trim().split(/\s+/).slice(0, 16)) {
      if (/^[01*]/.test(san)) break;
      const k = at.get(san) ?? at.set(san, { n: 0, white: 0, next: new Map() }).get(san);
      k.n++; k.white += result; at = k.next;
    }
  }
  head = {};
}
console.log(`${kept} games`);

for (const opening of S.OPENINGS.filter((o) => !wanted.length || wanted.includes(o.id))) {
  const map = S.openingMap(opening), white = opening.side === 'white';
  console.log(`\n## ${opening.name}`);
  (function walk(fen, next, path) {
    const known = map.get(S.pathPlace(fen));
    const all = [...next].reduce((n, [, k]) => n + k.n, 0);
    if (!known || all < 60) return;
    const mine = (path.length % 2 === 0) === white;
    const has = new Set([...known.values()].map((k) => k.san));
    if (!mine) console.log(`${path.join(' ') || '(the start)'} [${all}]  ${[...next].filter(([, k]) => k.n / all >= 0.04).sort((a, b) => b[1].n - a[1].n)
      .map(([san, k]) => `${has.has(san) ? '' : '*'}${san} ${Math.round(100 * k.n / all)}% (${Math.round(100 * (white ? k.white : k.n - k.white) / k.n)})`).join('  ')}`);
    for (const [san, k] of next) if (has.has(san)) { const b = new S.Board(fen); b.make(S.sanToMove(b, san)); walk(b.fen(), k.next, [...path, san]); }
  })(new S.Board().fen(), root, []);
}
