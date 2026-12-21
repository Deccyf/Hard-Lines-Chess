// Chooses the model games: one real game for each opening, and the moves in it
// worth stopping at.
//
//   zstdcat lichess_db_broadcast_*.pgn.zst | node tools/make-model-games.mjs
//
// The games are the Lichess broadcast archive (database.lichess.org), games
// from real tournaments, released under CC BY-SA 4.0: each keeps the players,
// the event and the link it came with, and src/model-games.js says so.
//
// A GAME IS CHOSEN FOR WHAT IT TEACHES THE SIDE YOU PLAY. That side won it,
// inside 31 moves; it followed one of our lines, or for the two systems whose
// move order varies, their set-up; and it has moments where the other side
// had just gone wrong and one move was clearly the best. Each moment is put to
// Stockfish, and kept only where the move played was its first choice and
// nearly a point ahead of the next. Youth events are left out: a child's
// loss is not teaching material.
//
// THE NOTES ARE MEASURED, NOT WRITTEN. They come out of src/explain.js, as on
// the Watch screen, which says only what the board or the engine's lines show.
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync } from 'node:fs';
import { withStockfish, repo } from './stockfish-node.mjs';

const src = ['engine/core.js', 'engine/search.js', 'notation.js', 'pgn.js', 'openings.js', 'motifs.js', 'review.js', 'stockfish-driver.js', 'explain.js', 'opening-path.js']
  .map((f) => readFileSync(repo('src/' + f), 'utf8').replace(/^export /gm, '').replace(/import \{[\s\S]*?\} from '\.\/core\.js';\n/, '')).join('\n');
const S = new Function('window', src + '; return { Board, toSan, sanToMove, moveToUci, moveFromUci, OPENINGS, explainMove, lineAsSan };')({});

const bare = (s) => s.replace(/[+#!?]+$/, '');
const sideOf = Object.fromEntries(S.OPENINGS.map((o) => [o.id, o.side === 'white' ? 0 : 1]));
const lines = S.OPENINGS.map((o) => ({ id: o.id, me: sideOf[o.id], all: [o.line, ...o.variations.map((v) => v.line)].map((l) => l.map(bare)) }));
const YOUTH = /\bU-?\d|youth|junior|cadet|school|under[ -]?\d|kids|child|U7|sub-?\d|jugend|jeunes/i;
// Two known names not to put on a loss here, and king moves, which are seldom
// what a game is remembered for.
const SKIP = /Rozman|Atwell/i;
const value = (x) => (x.startsWith('#') ? (x[1] === '-' ? -30 : 30) : +x);
const has = (set, moves) => set.every((m) => moves.includes(m));

const games = {};
let head = {}, read = 0;
for await (const line of createInterface({ input: process.stdin })) {
  if (line[0] === '[') { const i = line.indexOf(' '); head[line.slice(1, i)] = line.slice(i + 2, -2); continue; }
  if (!line.trim()) continue;
  const h = head; head = {}; read++;
  const won = h.Result === '1-0' ? 0 : (h.Result === '0-1' ? 1 : -1);
  if (won < 0 || h.FEN || (h.Variant && h.Variant !== 'Standard') || !line.includes('%eval')) continue;
  const elo = [Number(h.WhiteElo), Number(h.BlackElo)];
  if (!(elo[won] >= 2300 && elo[1 - won] >= 2100) || YOUTH.test(`${h.BroadcastName} ${h.Event}`) || SKIP.test(`${h.White} ${h.Black}`) || / - /.test(`${h.White}${h.Black}`)) continue;
  const evals = [...line.matchAll(/%eval ([^\]]+)\]/g)].map((m) => value(m[1]));
  const moves = line.replace(/\{[^}]*\}|\d+\.+|\$\d+/g, ' ').split(/\s+/).filter((t) => t && !/^(1-0|0-1)$/.test(t)).map((t) => t.replace(/[!?]+$/, ''));
  if (moves.length < 30 || moves.length > 62 || evals.length < moves.length - 1) continue;
  const m = moves.map(bare), own = m.filter((_, i) => i % 2 === won).slice(0, 9), opp = m.filter((_, i) => i % 2 !== won).slice(0, 9);
  for (const o of lines) {
    if (o.me !== won) continue;
    let same = 0;
    for (const l of o.all) { let n = 0; while (n < l.length && l[n] === m[n]) n++; same = Math.max(same, n); }
    if (o.id === 'stonewall-dutch' && has(['f5', 'e6', 'd5', 'c6'], own) && opp.includes('d4')) same = Math.max(same, 8);
    if (o.id === 'london-vs-kid' && m[0] === 'd4' && has(['Bf4', 'e3', 'Nf3'], own) && !own.includes('c4') && has(['g6', 'Bg7', 'Nf6', 'd6'], opp)) same = Math.max(same, 8);
    if (o.id === 'london-system' && m[0] === 'd4' && has(['Bf4', 'e3', 'Nf3'], own) && !own.includes('c4') && has(['d5', 'Nf6', 'e6'], opp)) same = Math.max(same, 8);
    if (same < 7) continue;
    const sign = won === 0 ? 1 : -1, moments = [];
    for (let p = Math.max(same, 8); p < m.length; p++) {
      if (p % 2 !== won || moves[p][0] === 'K') continue;
      const was = sign * evals[p - 2], now = sign * evals[p - 1], kept = sign * (evals[p] ?? evals[p - 1]);
      if ((now - was >= 1 && now >= 1 && kept >= now - 0.5) || moves[p].endsWith('#')) moments.push(p);
    }
    if (moments.length < 2) continue;
    const mate = moves.at(-1).endsWith('#'), shaky = evals.some((x, p) => p > same && sign * x < -1.2);
    const score = Math.min(moments.length, 5) * 3 + Math.min(same, 10) - m.length / 8 + (mate ? 4 : 0) - (shaky ? 4 : 0) - (/blitz|bullet/i.test(h.BroadcastName) ? 2 : 0);
    (games[o.id] ??= new Map()).set(m.join(' '), { id: o.id, won, same, moves, moments, mate, score, h });
  }
}
console.error(`${read} games read`);

const worth = (g) => Math.min(g.keys.length, 4) * 4 + Math.min(g.same, 9) - g.moves.length / 10 + (g.mate ? 3 : 0) - (/blitz|bullet/i.test(g.h.BroadcastName) ? 1 : 0);
const found = {};
const shortlist = Object.values(games).flatMap((list) => [...list.values()].sort((a, b) => b.score - a.score).slice(0, 6));
await withStockfish(shortlist, async (e, g) => {
  const b = new S.Board();
  g.keys = [];
  for (let p = 0; p < g.moves.length; p++) {
    const move = S.sanToMove(b, g.moves[p]);
    if (!move) return;
    const uci = S.moveToUci(move);
    if (g.moments.includes(p)) {
      const { lines: two } = await e.ask(b.fen(), { nodes: 150000, multi: 2 });
      const gap = two[1] ? two[0].cp - two[1].cp : 9999;
      if (two[0].move === uci && gap >= 90) g.keys.push({ p, fen: b.fen(), uci, gap, top: two[0].cp, next: two[1] ? { san: S.toSan(b, S.moveFromUci(b, two[1].move)), cp: two[1].cp } : null, pv: two[0].pv });
    }
    g.at ??= []; g.at.push({ fen: b.fen(), uci });
    b.make(move);
  }
  if (g.keys.length >= 2) (found[g.id] ??= []).push(g);
});

/** What the move does, how it goes on for two moves, and how far ahead of the next it is — each short. */
function noteOf(k, sentences, after) {
  const does = sentences.filter((s) => !/^The line |next best| was just as good/.test(s)).join(' ');
  const line = S.lineAsSan(after, k.pv.slice(1, 5));
  const points = (cp) => (cp / 100).toFixed(1);
  const mates = k.top > 9000 ? 10000 - k.top : 0;
  const by = mates ? `It forces mate in ${mates}.`
    : (!k.next ? '' : (k.next.cp < -9000 ? 'Anything else gets mated.' : `The next best move, ${k.next.san}, is ${points(k.gap)} points worse.`));
  return [does, line ? `It goes on ${line}.` : '', by].filter(Boolean).join(' ');
}

const chosen = S.OPENINGS.map((o) => (found[o.id] ?? []).sort((a, b) => worth(b) - worth(a))[0]).filter(Boolean);
await withStockfish(chosen, async (e, g) => {
  // The five clearest, in the order they came.
  g.keys = g.keys.sort((a, b) => b.gap - a.gap).slice(0, 5).sort((a, b) => a.p - b.p);
  for (const k of g.keys) {
    const prev = g.at[k.p - 1], after = new S.Board(k.fen);
    after.make(S.moveFromUci(after, k.uci));
    const over = after.outcome();
    const said = S.explainMove({
      fenBefore: k.fen, uci: k.uci, prevFen: prev.fen, prevUci: prev.uci,
      aPrev: await e.ask(prev.fen), a0: await e.ask(k.fen, { multi: 3 }), a1: over ? null : await e.ask(after.fen()), outcome: over, isEngine: true,
    });
    k.note = over === 'checkmate' ? 'Checkmate.' : noteOf(k, said.sentences, after);
  }
});

const event = (name) => name.split(' | ')[0].trim();
const rows = chosen.map((g) => ({
  opening: g.id, white: g.h.White, black: g.h.Black, elo: [Number(g.h.WhiteElo), Number(g.h.BlackElo)],
  event: event(g.h.BroadcastName ?? g.h.Event ?? ''), date: (g.h.UTCDate ?? g.h.Date ?? '').replace(/\./g, '-'), url: g.h.GameURL,
  known: g.same, moves: g.moves.join(' '), keys: g.keys.map((k) => ({ ply: k.p, san: g.moves[k.p], note: k.note })),
}));
writeFileSync(repo('src/model-games.js'), `// Generated by tools/make-model-games.mjs: one real game for each opening, won by
// the side you play, and the moves in it worth finding.
//
// The games are from the Lichess broadcast archive (database.lichess.org) and
// are licensed CC BY-SA 4.0 (creativecommons.org/licenses/by-sa/4.0): this
// selection of them, with its notes, is under the same licence. \`url\` is
// where each came from. \`known\` is how many moves of either side follow our
// line. The notes are from src/explain.js on Stockfish's analysis.
const MODEL_GAMES = ${JSON.stringify(rows, null, 1)};
`);
for (const g of rows) console.log(`\n${g.opening}: ${g.white} – ${g.black}, ${g.event}, ${g.date} (${g.known}/${g.moves.split(' ').length})\n${g.keys.map((k) => `  ${k.san}: ${k.note}`).join('\n')}`);
console.log(`\n${rows.length} games`);
