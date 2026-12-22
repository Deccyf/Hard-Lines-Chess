// ── openings: after the lessons ────────────────────────────────────────────
//
// Four things that start from an opening you have begun to learn, and end
// nearer to a real game:
//
//   WHAT NOW?   the first moves of the plan, once the line has run out
//               (src/opening-plans.js).
//   A GAME      one somebody won with it, stopped where there was a move to
//               find (src/model-games.js).
//   YOUR GAMES  the place where YOU keep leaving the line, as a lesson, and
//               whether you still do (src/deviation.js finds the places).
//   PLAY IT     the computer plays into the opening, and then on.
//
// They are asked by the same runner as every other lesson, so this file only
// says what is asked. Nothing in it touches the page.

// ── what now? ──────────────────────────────────────────────────────────────

/** Your moves in the plan that follows the main line, or [] where there is none. */
function planNodes(opening) {
  const plan = OPENING_PLANS[opening.id];
  if (!plan) return [];
  const mine = opening.side === 'white' ? 0 : 1, start = opening.line.length;
  const ideas = [...opening.ideas];
  let n = 0;
  plan.line.forEach((_, i) => { ideas[start + i] = (start + i) % 2 === mine ? plan.ideas[n++] : ''; });
  return lineNodes(opening, [...opening.line, ...plan.line], ideas).filter((node) => node.ply >= start);
}

/** The lesson on it: each move with its reason, then from memory, starting a move back in the line you know. */
function planItems(opening) {
  const nodes = planNodes(opening);
  return [
    ...nodes.map((node) => ({ type: 'show', node })),
    ...[pathNodes(opening).at(-1), ...nodes].map((node) => ({ type: 'play', node })),
  ];
}

// ── a model game ───────────────────────────────────────────────────────────

const modelGame = (opening) => MODEL_GAMES.find((g) => g.opening === opening.id) ?? null;

/**
 * The game's questions. Each has the moves that lead up to it from the one
 * before (`lead`, from `leadFrom`), which are played out on the board first:
 * the game is watched, and stopped where there is something to find.
 */
function gameItems(game) {
  const board = new Board();
  const keys = new Map(game.keys.map((k) => [k.ply, k]));
  const items = [];
  let lead = [], leadFrom = board.fen(), before = null, last = null;
  game.moves.split(' ').forEach((san, ply) => {
    const move = sanToMove(board, san), uci = moveToUci(move), fen = board.fen(), key = keys.get(ply);
    if (key) {
      items.push({ type: 'play', node: {
        opening: game.opening, game: true, ply, fen, san, uci, before, theirUci: last?.uci ?? null, theirSan: last?.san ?? null,
        lead: lead.slice(0, -1), leadFrom, idea: key.note, key: null, pause: true, label: 'From the game',
        ask: `Move ${Math.floor(ply / 2) + 1}. They have just played ${last?.san}. What did ${ply % 2 ? 'Black' : 'White'} play here?`,
      } });
      lead = []; leadFrom = fen;
    }
    lead.push(uci);
    before = fen; last = { uci, san };
    board.make(move);
  });
  return items;
}

// ── your own games ─────────────────────────────────────────────────────────

/** Which of an opening's lines a row of the deviation report is about: null is the main one. */
function fixBranch(row, opening) {
  if (row.variation === null || row.variation === undefined) return null;
  const deeper = deeperLines(opening).findIndex((v) => v.name === row.variation);
  if (deeper >= 0) return `d${deeper}`;
  const at = (opening.variations ?? []).findIndex((v) => v.name === row.variation);
  return at < 0 ? null : at;
}

/**
 * A place your games keep leaving the line, as a lesson: the position as you
 * have had it, with what you play there; why the line plays something else;
 * and then the line from the start up to that move, so that it is met the way
 * it will be met. Null when the report's move is no longer in the book.
 */
function fixItems(row, opening, rng = Math.random) {
  const nodes = pathNodes(opening, fixBranch(row, opening));
  const node = nodes.find((n) => n.ply === row.ply - 1);
  if (!node || node.san !== row.book) return null;
  const times = row.times === 1 ? 'once' : (row.times === 2 ? 'twice' : `${row.times} times`);
  const why = pathWhy(node, node, pathLines(opening).flatMap((l) => l.nodes), rng);
  return [
    { type: 'play', node: { ...node, pause: true, label: 'From your own games', tempt: row.played,
      ask: `You have been here ${times} and played ${row.played}. Your line plays something else. What?` } },
    ...(why ? [why] : []),
    ...nodes.filter((n) => n.ply <= node.ply).map((n) => ({ type: 'play', node: n })),
  ];
}

/**
 * What has happened there since it was worked on: how many games reached the
 * position, and how many of those played the line's move, or the old one.
 * The games are the report's own: { at, side, sans }.
 */
function fixSince(row, games, since) {
  const out = { reached: 0, right: 0, again: 0 };
  for (const g of games) {
    if (!(g.at > since) || g.side !== row.side || g.sans.length <= row.prefix.length) continue;
    if (!row.prefix.every((san, i) => g.sans[i] === san)) continue;
    out.reached++;
    if (g.sans[row.prefix.length] === row.book) out.right++;
    if (g.sans[row.prefix.length] === row.played) out.again++;
  }
  return out;
}

// ── playing it against the computer ────────────────────────────────────────

/** Every position of an opening's lines, and the moves the lines play from it with how many lines do. */
function openingMap(opening) {
  const map = new Map();
  for (const { line } of [openingBranchLine(opening, null), ...(opening.variations ?? []).map((_, i) => openingBranchLine(opening, i)), ...deeperLines(opening).map((_, i) => openingBranchLine(opening, `d${i}`))]) {
    const board = new Board();
    for (const san of line) {
      const place = pathPlace(board.fen()), move = sanToMove(board, san);
      const next = map.get(place) ?? map.set(place, new Map()).get(place);
      next.set(moveToUci(move), { san, n: (next.get(moveToUci(move))?.n ?? 0) + 1 });
      board.make(move);
    }
  }
  return map;
}

/**
 * The computer's move while the game is still in the opening, or null when it
 * is not. EVERY WAY THEY LEAVE THE LINE COMES UP AS OFTEN AS THE NEXT, and the
 * line itself no more: what has to be practiced is telling them apart.
 */
function openingReply(map, fen, rng = Math.random) {
  const next = map.get(pathPlace(fen));
  if (!next) return null;
  const all = [...next.keys()];
  return all[Math.floor(rng() * all.length)];
}

/**
 * How the game stands against the opening, from its moves:
 *   in   — still in it (`book` is what it plays now, if it is your move)
 *   left — you left it, at `ply`, with `played` where it plays `book`
 *   over — it ran out, or they went somewhere it does not
 */
function openingStanding(map, ucis, mineIsWhite) {
  const board = new Board();
  for (let ply = 0; ply < ucis.length; ply++) {
    const next = map.get(pathPlace(board.fen()));
    if (!next) return { state: 'over', ply };
    const move = moveFromUci(board, ucis[ply]);
    if (!move) return { state: 'over', ply };
    if (!next.has(ucis[ply])) {
      return (ply % 2 === 0) === mineIsWhite
        ? { state: 'left', ply, played: toSan(board, move), book: [...next.values()].map((x) => x.san) }
        : { state: 'over', ply };
    }
    board.make(move);
  }
  const next = map.get(pathPlace(board.fen()));
  return next ? { state: 'in', ply: ucis.length } : { state: 'over', ply: ucis.length };
}
