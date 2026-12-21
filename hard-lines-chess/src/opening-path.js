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
    days: plain(src.days),        // day -> { xp, done, run }, counted by daily.js
    best: Number.isFinite(src.best) ? src.best : 0,
  };
}

/** The moves and reasons of one line: the main one, or a branch written out from move one. */
function openingBranchLine(opening, branch) {
  if (branch === null) return { line: opening.line, ideas: opening.ideas };
  const v = opening.variations[branch];
  return { line: v.line, ideas: [...opening.ideas.slice(0, v.at), ...v.ideas] };
}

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

  if (lesson.kind === 'branch') {
    const { at, nodes } = lines[lesson.branch + 1];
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
    for (const { nodes } of pathLines(opening)) {
      for (const node of nodes) {
        if (met.has(node.key) || !data.moves[node.key]) continue;
        met.add(node.key);
        if (SRS.isDue(data.moves[node.key])) out.push(node);
      }
    }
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

// ── a lesson being done ────────────────────────────────────────────────────

/** Start a run through some items. `lives` is null where a miss is asked again instead. */
function pathRun(items, { lives = null } = {}) {
  return { queue: [...items], at: 0, missed: false, right: 0, of: items.filter((i) => i.type !== 'show').length, lives, out: false };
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
    if (run.missed && run.lives === null) run.queue.push({ ...item, again: true });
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

/** Add XP to the day, and mark the day once it reaches the goal — a day once reached stays reached. */
function pathEarn(data, xp, now = Date.now()) {
  const key = dayKey(now);
  const day = { ...(data.days[key] ?? {}) };
  day.xp = (day.xp ?? 0) + xp;
  day.done = Boolean(day.done) || day.xp >= data.goal;
  data.xp += xp;
  markDay(data, key, day);
  return day;
}
