// ── is it safe? ────────────────────────────────────────────────────────────
//
// The one question a beginner forgets to ask before every move, answered by
// counting on the board: after this move, can the other side take something
// and come out ahead, or give mate at once?
//
// It is a COUNT, NOT A SEARCH. Every capture the other side would have is
// played out on the board — the cheapest recapture each time, until nobody
// gains by going on — which is how a person counts attackers and defenders.
// That finds a piece left loose and a piece defended too thinly. It does not
// find a fork or a pin; those are what the puzzles are for. What it says, it
// has counted.
//
// AND ONLY WHERE THERE WAS A BETTER MOVE. A position in which every move loses
// something is not a mistake to warn about: the warning is for a move that
// gives away at least two points more than some other move would have. So
// `moveDanger` looks at every legal move when, and only when, the move asked
// about is a bad one.
//
// Used three ways: the Play screen's warning before a move that hangs
// something, the "is it safe?" lessons on Start here, and what a wrong answer
// in a lesson or a puzzle is told it allowed.

const SAFETY_VALUE = { [PAWN]: 100, [KNIGHT]: 300, [BISHOP]: 300, [ROOK]: 500, [QUEEN]: 900, [KING]: 0 };
const SAFETY_WORD = { [PAWN]: 'pawn', [KNIGHT]: 'knight', [BISHOP]: 'bishop', [ROOK]: 'rook', [QUEEN]: 'queen', [KING]: 'king' };
/** How much worse than the best other move a move has to be to be warned about: two points. */
const SAFETY_MARGIN = 200;

/**
 * What the side to move nets by starting the exchange on `sq`, never less
 * than nothing because nobody has to start it. Captures are made on the board
 * — the cheapest each time — so a pinned defender never joins in and a piece
 * behind another joins when the one in front has gone.
 */
function safetyExchangeAt(board, sq) {
  const victim = board.squares[sq];
  if (!victim) return 0;
  let cheapest = 0, cheapestValue = Infinity;
  for (const move of board.legalMoves()) {
    if (moveTo(move) !== sq || !(moveFlags(move) & FLAG_CAPTURE)) continue;
    const v = SAFETY_VALUE[typeOf(board.squares[moveFrom(move)])] || 10000;
    if (v < cheapestValue) { cheapestValue = v; cheapest = move; }
  }
  if (!cheapest) return 0;
  const gain = SAFETY_VALUE[typeOf(victim)];
  if (!board.make(cheapest)) return 0;
  const net = Math.max(0, gain - safetyExchangeAt(board, sq));
  board.unmake();
  return net;
}

/** What the capture `move` takes off the board, before anything is taken back. */
function safetyTaken(board, move) {
  const flags = moveFlags(move);
  if (!(flags & FLAG_CAPTURE)) return movePromo(move) ? SAFETY_VALUE[movePromo(move)] - SAFETY_VALUE[PAWN] : 0;
  const victim = flags & FLAG_EP ? PAWN : typeOf(board.squares[moveTo(move)]);
  return SAFETY_VALUE[victim] + (movePromo(move) ? SAFETY_VALUE[movePromo(move)] - SAFETY_VALUE[PAWN] : 0);
}

/** What the side to move gains by the capture `move`, recaptures counted. */
function safetyCaptureValue(board, move) {
  const flags = moveFlags(move);
  if (!(flags & FLAG_CAPTURE)) return 0;
  const to = moveTo(move);
  const victim = flags & FLAG_EP ? PAWN : typeOf(board.squares[to]);
  const promo = movePromo(move) ? SAFETY_VALUE[movePromo(move)] - SAFETY_VALUE[PAWN] : 0;
  if (!board.make(move)) return 0;
  const net = SAFETY_VALUE[victim] + promo - safetyExchangeAt(board, to);
  board.unmake();
  return net;
}

/**
 * The side to move's best capture: { gain, move, sq, piece, loose } — `loose`
 * when nothing of the other side's defends the square — or null when no
 * capture comes out ahead.
 */
function safetyBestCapture(board) {
  let best = null;
  for (const move of board.legalMoves()) {
    if (!(moveFlags(move) & FLAG_CAPTURE)) continue;
    const gain = safetyCaptureValue(board, move);
    if (gain <= 0) continue;
    if (!best || gain > best.gain) {
      const sq = moveTo(move);
      const owner = board.turn === WHITE ? BLACK : WHITE;
      const piece = moveFlags(move) & FLAG_EP ? (PAWN | owner) : board.squares[sq];
      best = { gain, move, sq, piece, loose: !board.attacked(sq, owner) };
    }
  }
  return best;
}

/** A move that mates on the spot for the side to move, or null. */
function safetyMateInOne(board) {
  for (const move of board.legalMoves()) {
    if (!board.make(move)) continue;
    const mate = board.inCheck() && !hasLegalReply(board);
    board.unmake();
    if (mate) return move;
  }
  return null;
}

/**
 * What one move costs, counted: { loss, mate, capture } where `loss` is what
 * the other side's best capture nets afterwards less what the move itself
 * took, `mate` is a mate in one it allows, and `capture` is that best capture.
 *
 * WHAT THE MOVE TOOK, NOT WHAT IT NETTED: a bishop that takes a defended
 * knight took three points, and the pawn that takes the bishop back takes
 * three. Counting the capture's own net (nothing) as well as the recapture
 * would charge the same exchange twice and call a fair trade a blunder.
 */
function safetyCost(board, move) {
  const took = safetyTaken(board, move);
  if (!board.make(move)) return null;
  let out;
  if (board.outcome()) {
    out = { loss: -took, mate: null, capture: null };
  } else {
    const mate = safetyMateInOne(board);
    const capture = safetyBestCapture(board);
    out = { loss: (capture?.gain ?? 0) - Math.max(0, took), mate, capture };
  }
  board.unmake();
  return out;
}

/**
 * Is this move a gift? `fen` is the position before it, `uci` the move.
 *
 * Returns null when it is not, and otherwise
 *   { kind: 'mate' | 'piece', loss, piece, sq, loose, reply, replySan, better }
 * — the mate it allows, or the piece the other side can take with what that
 * nets them; `better` is how much less the best other move gives away.
 */
function moveDanger(fen, uci) {
  let board;
  try { board = new Board(fen); } catch { return null; }
  const move = moveFromUci(board, uci);
  if (!move) return null;
  const cost = safetyCost(board, move);
  if (!cost) return null;
  const bad = cost.mate || cost.loss >= SAFETY_MARGIN;
  if (!bad) return null;

  // Only where something else was better: the other moves, counted the same way.
  let bestOther = Infinity, mateFree = false;
  for (const other of board.legalMoves()) {
    if (other === move) continue;
    const c = safetyCost(board, other);
    if (!c) continue;
    if (!c.mate) { mateFree = true; bestOther = Math.min(bestOther, c.loss); }
  }

  if (cost.mate) {
    if (!mateFree) return null;
    const after = new Board(fen);
    after.make(move);
    return { kind: 'mate', loss: Infinity, reply: moveToUci(cost.mate), replySan: toSan(after, cost.mate), better: Infinity };
  }
  if (!(bestOther <= cost.loss - SAFETY_MARGIN)) return null;
  const after = new Board(fen);
  after.make(move);
  const c = cost.capture;
  return {
    kind: 'piece', loss: cost.loss, piece: c.piece, sq: c.sq, loose: c.loose,
    reply: moveToUci(c.move), replySan: toSan(after, c.move), better: cost.loss - bestOther,
  };
}

/** A danger, said to the person about to make the move. */
function dangerWords(danger, san) {
  if (!danger) return '';
  if (danger.kind === 'mate') return `After ${san}, they have ${danger.replySan}, and that is checkmate.`;
  const what = `your ${SAFETY_WORD[typeOf(danger.piece)]} on ${squareName(danger.sq)}`;
  const points = Math.round(danger.loss / 100);
  const worth = `${points} ${points === 1 ? 'point' : 'points'}`;
  return danger.loose
    ? `After ${san}, ${what} has nothing defending it: ${danger.replySan} takes it for free, about ${worth}.`
    : `After ${san}, ${danger.replySan} wins ${what}: taking back does not make up for it, and you come out about ${worth} down.`;
}

/**
 * Whether the side to move keeps everything after this move: nothing the
 * other side can win by capturing, and no mate in one. The "is it safe?"
 * lessons accept any move that does this.
 */
function moveIsSafe(fen, uci) {
  let board;
  try { board = new Board(fen); } catch { return false; }
  const move = moveFromUci(board, uci);
  if (!move) return false;
  const cost = safetyCost(board, move);
  return Boolean(cost) && !cost.mate && cost.loss < 100;
}
