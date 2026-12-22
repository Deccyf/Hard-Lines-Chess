// ── openings, step by step ─────────────────────────────────────────────────
//
// The Openings screen could walk you through a line and then test the whole
// of it. Between those two there was nothing, and twelve moves at once is a
// lot to be left alone with. This cuts every opening in openings.js into
// lessons of a few minutes: meet three or four of your moves, say what one of
// them is for, play them back from the start; then the whole line; then each
// way the opponent leaves it; then all of it mixed up.
//
// THE PATH IS A PAWN'S. Seven or eight lessons, a square each, and on the
// last one it queens.
//
// NOTHING HERE IS NEW CHESS. Every move and every reason comes from
// openings.js, which verify-openings.mjs checks on a board. This file decides
// what is asked, in what order, and when it is asked again.
//
// THREE RULES ABOUT ASKING:
//
//   1. A MISS COMES BACK BEFORE THE LESSON ENDS, and again until it is right
//      first time. The mixed test is the exception: three misses end it.
//   2. EVERY MOVE HAS ITS OWN MEMORY. A line is not forgotten as a whole, one
//      move in it is, so each of your moves carries its own card on the
//      app's one scheduler, and practice asks for the moves that are due.
//   3. ONCE A DAY IS ENOUGH TO MOVE A CARD ON. Right three times in one
//      sitting is one thing remembered; a miss always counts.
//
// Nothing in this file touches the page.

/** How many of your moves one lesson may introduce on the main line. */
const PATH_CHUNK = 4;
/** Misses allowed in the mixed test, how much it asks, and how much a practice asks. */
const PATH_LIVES = 3;
const PATH_MIXED = 12;
const PATH_PRACTICE = 12;
/** XP: for a lesson, for one with no misses on top, for the mixed test, for a practice. */
const PATH_XP = { lesson: 10, clean: 5, mixed: 20, practice: 10 };
const PATH_GOALS = [10, 20, 40];

/** What is kept, with anything missing or unreadable filled in. */
function openingPathData(stored) {
  const plain = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const src = plain(stored);
  return {
    current: typeof src.current === 'string' ? src.current : null,
    done: plain(src.done),        // lesson id -> { at, right, of, times }
    moves: plain(src.moves),      // move key -> its card
    xp: Number.isFinite(src.xp) && src.xp > 0 ? src.xp : 0,
    goal: PATH_GOALS.includes(src.goal) ? src.goal : 20,
    days: plain(src.days),        // day -> { xp, done }
    fixed: plain(src.fixed),      // a place your games went wrong -> { at } when it was worked on
    // The shuffle: how many asked and right, the run going on, and the longest.
    shuffle: { asked: 0, right: 0, streak: 0, best: 0, ...plain(src.shuffle) },
  };
}

/** The moves and reasons of one line: the main one, or a branch written out from move one. */
function openingBranchLine(opening, branch) {
  if (branch === null) return { line: opening.line, ideas: opening.ideas };
  const v = typeof branch === 'string' ? deeperLines(opening)[Number(branch.slice(1))] : opening.variations[branch];
  // One of the common replies may leave a variation rather than the main line.
  const before = v.from === undefined ? opening.ideas : openingBranchLine(opening, v.from).ideas;
  return { line: v.line, ideas: [...before.slice(0, v.at), ...v.ideas] };
}

/** The replies people meet most that the lines above have no answer to (src/opening-deeper.js). */
const deeperLines = (opening) => OPENING_DEEPER[opening.id] ?? [];
/** Each as a line of its own, named 'd0', 'd1'… where a variation has a number. */
const deeperNodes = (opening) => deeperLines(opening).map((v, i) => ({ branch: `d${i}`, at: v.at, name: v.name, nodes: pathNodes(opening, `d${i}`) }));

/** A position as far as a repertoire cares: the board, whose move, castling, en passant. */
const pathPlace = (fen) => fen.split(' ').slice(0, 4).join(' ');

/**
 * Your moves in one line, in order: the position each is played from, the
 * reply before it with its reason, and the key its memory is kept under.
 * The key has the opening in it, because the first position of every opening
 * is the same and the move is not.
 */
function pathNodes(opening, branch = null) {
  const { line, ideas } = openingBranchLine(opening, branch);
  return lineNodes(opening, line, ideas, branch);
}

/** Your moves in any line of moves from the start, with a reason for each move that has one. */
function lineNodes(opening, line, ideas, branch = null) {
  const mine = opening.side === 'white' ? 0 : 1;
  const board = new Board();
  const nodes = [];
  let before = null;
  line.forEach((san, ply) => {
    const fen = board.fen();
    const move = sanToMove(board, san);
    if (ply % 2 === mine) {
      nodes.push({
        opening: opening.id, branch, ply, fen, san, uci: moveToUci(move), idea: ideas[ply],
        before: before?.fen ?? null, theirUci: before?.uci ?? null, theirSan: before?.san ?? null, theirIdea: before?.idea ?? null,
        key: `${opening.id}|${pathPlace(fen)}|${san}`,
      });
    }
    before = { fen, uci: moveToUci(move), san, idea: ideas[ply] };
    board.make(move);
  });
  return nodes;
}

/** Every line of an opening, main line first, as { branch, at, name, nodes }. */
function pathLines(opening) {
  return [
    { branch: null, at: 0, name: 'Main line', nodes: pathNodes(opening) },
    ...(opening.variations ?? []).map((v, branch) => ({ branch, at: v.at, name: v.name, nodes: pathNodes(opening, branch) })),
  ];
}

/**
 * An opening's lessons, in order:
 *   learn  — a stretch of the main line, `from`..`to` in your moves
 *   line   — the whole main line from memory
 *   branch — one way they leave it
 *   mixed  — any of it, out of order, with three misses
 */
function pathLessons(opening) {
  const mine = pathNodes(opening).length;
  const parts = Math.ceil(mine / PATH_CHUNK);
  const out = [];
  let from = 0;
  for (let i = 0; i < parts; i++) {
    const to = from + Math.ceil((mine - from) / (parts - i));
    out.push({ id: `${opening.id}/learn/${i}`, kind: 'learn', from, to, title: `Your moves ${from + 1} to ${to}` });
    from = to;
  }
  out.push({ id: `${opening.id}/line`, kind: 'line', title: 'The whole line, from memory' });
  (opening.variations ?? []).forEach((v, branch) => {
    out.push({ id: `${opening.id}/branch/${branch}`, kind: 'branch', branch, title: v.name });
  });
  out.push({ id: `${opening.id}/mixed`, kind: 'mixed', title: 'All of it, mixed up' });
  return out;
}

/** How far along an opening's path somebody is, and the lesson that is next (null when all are done). */
/** The lessons on the common replies: after the path, and no part of finishing it. */
function deeperLessons(opening) {
  return deeperLines(opening).map((v, at) => ({ id: `${opening.id}/deeper/${v.line.slice(0, v.at + 1).join('-')}`, kind: 'deeper', at, title: v.name, share: v.share }));
}

function pathProgress(data, opening) {
  const lessons = pathLessons(opening);
  return {
    lessons,
    done: lessons.filter((l) => data.done[l.id]).length,
    of: lessons.length,
    next: lessons.find((l) => !data.done[l.id]) ?? null,
  };
}

/** The first sentence of a reason — or two, when the first is too short to say anything by itself. */
function pathReason(idea) {
  const parts = String(idea).split(/(?<=[.?!]) (?=[A-Z])/);
  let text = parts[0];
  if (text.length < 70 && parts[1]) text += ` ${parts[1]}`;
  return text;
}

function pathShuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The piece a written move moves: its letter, 'O' for castling, 'P' for a pawn. */
const pathPiece = (san) => (/^[KQRBNO]/.test(san) ? san[0] : 'P');

/**
 * "What is this move for?" — the right reason among two that belong to other
 * moves of the same opening. ANOTHER PIECE'S REASONS, so that a wrong option
 * is wrong about the move on the board and not merely less apt: two bishop
 * moves can share a purpose, a bishop move and a pawn push here do not.
 * Null where the opening has not two such reasons to offer.
 */
function pathWhy(node, { san, idea, uci, fen, theirs = false }, pool, rng) {
  const answer = pathReason(idea);
  const others = [];
  for (const p of pathShuffle(pool, rng)) {
    const reason = pathReason(p.idea);
    if (pathPiece(p.san) === pathPiece(san) || reason === answer || others.includes(reason)) continue;
    others.push(reason);
    if (others.length === 2) break;
  }
  if (others.length < 2) return null;
  return { type: 'why', node, san, uci, fen, theirs, answer, idea, options: pathShuffle([answer, ...others], rng) };
}

/** What a lesson asks, in order. */
function pathItems(opening, lesson, rng = Math.random) {
  const lines = pathLines(opening);
  const main = lines[0].nodes;
  const show = (node) => ({ type: 'show', node });
  const play = (node) => ({ type: 'play', node });

  if (lesson.kind === 'line') return main.map(play);

  if (lesson.kind === 'learn') {
    const taught = main.slice(lesson.from, lesson.to);
    // The move asked about is not the last one shown, which is still in mind —
    // nor castling, whose reason begins with the word.
    const asked = pathShuffle(taught.slice(0, -1).filter((n) => pathPiece(n.san) !== 'O'), rng)[0] ?? taught[0];
    const why = pathWhy(asked, asked, main, rng);
    return [...taught.map(show), ...(why ? [why] : []), ...main.slice(0, lesson.to).map(play)];
  }

  if (lesson.kind === 'branch' || lesson.kind === 'deeper') {
    const { at, nodes } = lesson.kind === 'deeper' ? deeperNodes(opening)[lesson.at] : lines[lesson.branch + 1];
    const taught = nodes.filter((n) => n.ply >= at);
    // What THEY are up to, set beside what the other departures are up to.
    const first = taught[0];
    const theirs = lines.slice(1).map((l) => l.nodes.find((n) => n.ply >= l.at)).filter(Boolean)
      .map((n) => ({ san: n.theirSan, idea: n.theirIdea }));
    const why = pathWhy(first, { san: first.theirSan, idea: first.theirIdea, uci: first.theirUci, fen: first.before, theirs: true }, theirs, rng)
      ?? pathWhy(first, first, taught, rng);
    return [...taught.map(show), ...(why ? [why] : []), ...taught.map(play)];
  }

  // MIXED: every way the game can go is in it, starting with your answer to
  // each departure, and then whatever else fills it up. A position that two
  // lines share is asked once.
  const seen = new Set();
  const once = (nodes) => nodes.filter((n) => !seen.has(pathPlace(n.fen)) && seen.add(pathPlace(n.fen)));
  const answers = once(lines.slice(1).map((l) => l.nodes.find((n) => n.ply >= l.at)).filter(Boolean));
  const rest = once(pathShuffle(lines.flatMap((l) => l.nodes.filter((n) => n.ply >= Math.max(2, l.at))), rng));
  return pathShuffle([...answers, ...rest.slice(0, Math.max(0, PATH_MIXED - answers.length))], rng).map(play);
}

/** The moves whose memory is due, from every opening begun, oldest first: up to one practice's worth. */
function pathDue(data, openings, limit = PATH_PRACTICE) {
  const out = [];
  for (const opening of openings) {
    if (!Object.keys(data.moves).some((k) => k.startsWith(`${opening.id}|`))) continue;
    const met = new Set();
    for (const { nodes } of [...pathLines(opening), ...deeperNodes(opening), { nodes: planNodes(opening) }]) {
      for (const node of nodes) {
        if (met.has(node.key) || !data.moves[node.key]) continue;
        met.add(node.key);
        if (SRS.isDue(data.moves[node.key])) out.push(node);
      }
    }
  }
  for (const trap of OPENING_TRAPS) {
    const card = data.moves[trapKey(trap)];
    if (card && SRS.isDue(card)) out.push(trapQuestion(trap));
  }
  return out.sort((a, b) => (data.moves[a.key].due ?? 0) - (data.moves[b.key].due ?? 0)).slice(0, limit);
}

/** One move remembered, or not. A clean answer moves its card once a day, unless it is due; a miss always counts. */
function pathRemember(data, key, clean, today) {
  const card = data.moves[key] ?? SRS.fresh();
  if (clean && card.set_on === today && !SRS.isDue(card)) return;
  data.moves[key] = { ...SRS.review(card, clean), set_on: today };
}

/**
 * Another move of this opening that belongs in this position — the same place
 * reached by two lines that go on differently. It is not the move asked for,
 * and it is not wrong either.
 */
function pathAlsoRight(opening, node, san) {
  const bare = (s) => s.replace(/[+#]$/, '');
  if (bare(san) === bare(node.san)) return false;
  return pathLines(opening).some((l) => l.nodes.some((n) => pathPlace(n.fen) === pathPlace(node.fen) && bare(n.san) === bare(san)));
}

// ── traps ──────────────────────────────────────────────────────────────────
//
// src/opening-traps.js has them. One is one lesson:
//
//   THEY went wrong — find what punishes it, and see it through.
//   YOU would — pick the losing move out from the good ones; then change
//   sides and punish it yourself, because a trap you have sprung is one you
//   see coming; then go back and play something better.
//
// A trap has one card, like a move, and once it has been met it turns up in
// practice and in the shuffle as a single question that does not say it is a
// trap.

const trapKey = (trap) => `trap|${trap.id}`;

/** Play a line out: the position after it, and the last move with the position before that. */
function trapReach(line) {
  const board = new Board();
  let before = null, uci = null, san = null;
  for (const text of line) {
    const move = sanToMove(board, text);
    before = board.fen(); uci = moveToUci(move); san = text;
    board.make(move);
  }
  return { fen: board.fen(), before, theirUci: uci, theirSan: san };
}

/** A question from a trap: the move wanted after `line`, and any others that will do. */
function trapNode(trap, line, san, { right = [san], ask, label } = {}) {
  const reached = trapReach(line);
  const uciOf = (text) => moveToUci(sanToMove(new Board(reached.fen), text));
  return { ...reached, opening: trap.opening, trap: trap.id, san, uci: uciOf(san), accept: right.map(uciOf), idea: trap.why, ask, label, key: trapKey(trap) };
}

/** A trap as one question, for practice and the shuffle: your move, with no word that anything is up. */
function trapQuestion(trap) {
  const right = trap.right ?? [trap.win[0]];
  return trapNode(trap, trap.line, right[0], { right });
}

/** A trap as a lesson. */
function trapItems(trap, rng = Math.random) {
  const play = (node) => ({ type: 'play', node });
  const punish = (line, label, first) => trap.win.filter((_, i) => i % 2 === 0).map((san, i) => play(
    trapNode(trap, [...line, ...trap.win.slice(0, i * 2)], san, { label, ask: i ? null : first, right: i === 0 && trap.kind === 'punish' ? trap.right : undefined }),
  ));
  if (trap.kind === 'punish') return punish(trap.line, 'They have gone wrong', trap.ask);
  const options = pathShuffle([trap.tempt, ...pathShuffle(trap.right, rng).slice(0, 2)], rng);
  const them = trap.line.length % 2 === 0 ? 'Black' : 'White';
  return [
    { type: 'spot', node: trapQuestion(trap), answer: trap.tempt, options, ask: 'One of these moves loses something at once. Which?' },
    // Why it tempts is said only now: before the question it would be the answer.
    ...punish([...trap.line, trap.tempt], 'Now be the other side', `Suppose you play ${trap.tempt}. Now you are ${them}: punish it.`)
      .map((item, i) => (i ? item : { ...item, tempts: trap.ask })),
    play(trapNode(trap, trap.line, trap.right[0], { right: trap.right, label: 'Your side again', ask: 'Back to your own side. What do you play instead?' })),
  ];
}

// ── the shuffle ────────────────────────────────────────────────────────────

/**
 * One question from everything learnt so far: every move of yours in every
 * opening begun, and every trap met. `recent` are the last keys asked, which
 * are not asked again yet. WHAT GOES WRONG COMES UP MORE: a move is likelier
 * the more often it has been missed, and likelier again when it is due.
 */
function shufflePool(data, openings) {
  const pool = new Map();
  for (const opening of openings) {
    if (!Object.keys(data.moves).some((k) => k.startsWith(`${opening.id}|`))) continue;
    for (const { nodes } of [...pathLines(opening), ...deeperNodes(opening), { nodes: planNodes(opening) }]) for (const n of nodes) if (data.moves[n.key] && !pool.has(n.key)) pool.set(n.key, n);
  }
  for (const trap of OPENING_TRAPS) if (data.moves[trapKey(trap)]) pool.set(trapKey(trap), trapQuestion(trap));
  return [...pool.values()];
}

function shuffleNext(data, pool, recent, rng = Math.random) {
  const rest = pool.filter((n) => !recent.includes(n.key));
  const from = rest.length ? rest : pool;
  const weight = (n) => { const c = data.moves[n.key]; return 1 + 4 * ((c.lapses ?? 0) / Math.max(1, c.seen ?? 1)) + (SRS.isDue(c) ? 2 : 0); };
  let at = rng() * from.reduce((sum, n) => sum + weight(n), 0);
  return from.find((n) => (at -= weight(n)) < 0) ?? from[from.length - 1] ?? null;
}

/**
 * One shuffle answer, kept as it is given. A right answer moves a card only
 * when it was due — seeing a move early is no proof it would have been
 * remembered later — and a miss always counts.
 */
function shuffleAnswer(data, key, clean, today) {
  if (!clean || SRS.isDue(data.moves[key])) pathRemember(data, key, clean, today);
  const s = data.shuffle;
  s.asked += 1;
  if (clean) { s.right += 1; s.streak += 1; s.best = Math.max(s.best, s.streak); } else s.streak = 0;
}

// ── a lesson being done ────────────────────────────────────────────────────

/** Start a run through some items. `lives` is null where a miss is asked again instead. */
function pathRun(items, { lives = null, endless = false } = {}) {
  return { queue: [...items], endless, at: 0, missed: false, right: 0, of: items.filter((i) => i.type !== 'show').length, lives, out: false };
}

/** The item being asked, or null at the end. */
const pathItem = (run) => (run.out ? null : run.queue[run.at] ?? null);

/** The item on the board was missed. Counted once however many tries it takes. */
function pathMiss(run) {
  if (run.missed || pathItem(run)?.type === 'show') return;
  run.missed = true;
  if (run.lives !== null) run.lives -= 1;
}

/** The item on the board is finished with: on to the next, and a missed one goes to the back. */
function pathNext(run) {
  const item = run.queue[run.at];
  if (!item) return;
  if (item.type !== 'show') {
    if (!run.missed && !item.again) run.right += 1;
    if (run.missed && run.lives === null && !run.endless) run.queue.push({ ...item, again: true });
  }
  if (run.lives !== null && run.lives <= 0) run.out = true;
  run.at += 1;
  run.missed = false;
}

/** How far along a run is, 0 to 1. A miss makes the lesson longer, never the bar shorter than it was at the last step. */
const pathShare = (run) => (run.queue.length ? run.at / run.queue.length : 1);

/** What finishing something is worth. */
function pathWorth(kind, run) {
  if (run.out) return 0;
  if (kind === 'mixed') return PATH_XP.mixed;
  if (kind === 'practice') return PATH_XP.practice;
  return PATH_XP.lesson + (run.of > 0 && run.right === run.of ? PATH_XP.clean : 0);
}

/** Add XP to the day, and mark the day once it reaches the goal — a day once reached stays reached. Days running are counted in daily.js, with every other kind of practice. */
function pathEarn(data, xp, now = Date.now()) {
  const key = dayKey(now);
  const day = { ...(data.days[key] ?? {}) };
  day.xp = (day.xp ?? 0) + xp;
  day.done = Boolean(day.done) || day.xp >= data.goal;
  data.xp += xp;
  data.days[key] = day;
  for (const old of Object.keys(data.days).sort().slice(0, -DAILY_KEEP_DAYS)) delete data.days[old];
  return day;
}
