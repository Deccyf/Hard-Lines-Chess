// ── what now? ─────────────────────────────────────────────────────────────
//
// The line has been played, and nobody has said what happens next. Each
// opening's `plan` in openings.js says it in a paragraph; this is the start of
// it on the board: three of your moves, with a reason each, against replies
// that are sensible and not forced.
//
// `line` goes on from the end of the main line. `ideas` are for your own
// moves, in order. `aim` is the plan in a sentence — what to be thinking of
// when the replies are different, as they will be.
//
// tools/verify-plans.mjs asks Stockfish about every move: yours within
// four tenths of a point of the best, and theirs not a blunder. A plan that
// works only against bad replies is not one.
//
// Classic script: declares OPENING_PLANS and nothing else.
const OPENING_PLANS = {
  'italian-game': {
    aim: 'Put every piece behind the push d4, and only then play it.',
    line: ['Re1', 'a6', 'Bb3', 'Ba7', 'Nbd2', 'h6'],
    ideas: ['The rook backs up e4, so the d-pawn is free to leave it and go to d4 when the time comes.',
      'Step back before ...Na5 or ...b5 asks you to. The bishop keeps looking at f7 from here.',
      'The knight that lost c3 to a pawn goes round: d2, then f1 and g3, next to the black king.'],
  },
  'caro-kann-exchange': {
    aim: 'Finish developing with both bishops pointing at their king, then put a knight on e5.',
    line: ['h3', 'Bh5', 'Nd2', 'e6', 'Ngf3', 'Bd6'],
    ideas: ['Ask the bishop now, while it is only a pawn move and costs you nothing.',
      'This knight first, to d2: it leaves f3 for the other one, and holds it when it gets there.',
      'Now the king’s knight comes out to f3 with a friend behind it, on its way to e5.'],
  },
  'french-exchange': {
    aim: 'Own the open e-file, and give the pieces with nothing to do a job.',
    line: ['Re1', 'Bg4', 'Nbd2', 'Nbd7', 'c3', 'c6'],
    ideas: ['The e-file is the only open one, and whoever gets a rook there first has the use of it.',
      'The knight on f3 is pinned, so bring the other one to hold it. No pawn has to move for that.',
      'Hold d4 with a pawn, and let the queen out to c2 or b3 where she is not behind a pinned knight.'],
  },
  'scandinavian-nc3': {
    aim: 'You are ahead in development: get the king and both rooks in play, and put a knight on e5.',
    line: ['Qe2', 'Be7', 'O-O-O', 'O-O', 'Ne5', 'Nbd7'],
    ideas: ['The queen steps off the back row, and there is nothing left between king and rook.',
      'King safe and a rook on the d-file in one move. Their queen still has to find a home.',
      'The best square on the board. The d-pawn holds it, and so does the queen behind it.'],
  },
  'sicilian-alapin': {
    aim: 'The c3 pawn took the knight’s square, so bring the knight round by a3 and gain time on the queen.',
    line: ['Na3', 'cxd4', 'Nb5', 'Qd8', 'Nbxd4', 'O-O'],
    ideas: ['The edge is only a stop on the way: from a3 the knight looks at b5 and c4.',
      'Leave the pawn for a moment. From b5 the knight is a move from c7, and the queen has to come home to guard it.',
      'Now take, with a knight that has walked to the middle while their queen walked back.'],
  },
  'caro-kann-classical': {
    aim: 'Trade the bishop you got out early, then build with ...e6 and ...Ngf6 behind it.',
    line: ['h5', 'Bh7', 'Bd3', 'Bxd3', 'Qxd3', 'e6', 'Bf4', 'Ngf6'],
    ideas: ['This is what ...h6 was for: there is a square to go to.',
      'Trade. It has done its work, and with fewer pieces their space counts for less.',
      'Only now that the bishop is out does the e-pawn move.',
      'The knight comes to f6 with the other behind it, so if they trade there a knight takes back and not a pawn.'],
  },
  'queens-gambit-declined': {
    aim: 'You are solid and a little cramped: trade pieces, and free the bishop on c8.',
    line: ['Rc1', 'c6', 'Bd3', 'dxc4', 'Bxc4', 'Nd5'],
    ideas: ['A useful move that waits. It holds d5, and it gets ready to take on c4.',
      'Take once the bishop has moved: it has to move again to take back, and you have gained a move.',
      'Offer the trade of bishops. Each pair that goes gives your other pieces more room.'],
  },
  'london-system': {
    aim: 'Put a knight on e5, hold it with a pawn on f4, and look at their king.',
    line: ['Nbd2', 'b6', 'Ne5', 'Bb7', 'f4', 'Rc8'],
    ideas: ['c3 is taken by a pawn, so the knight goes to d2, where it can come to f3 once the other has left.',
      'The square the whole set-up is for. d4 holds it, and so does the bishop behind it.',
      'Now it is held for good: if they take on e5, the f-pawn takes back and your rook has a file.'],
  },
  'colle-system': {
    aim: 'Everything is for one push: e4.',
    line: ['dxc5', 'Bxc5', 'e4', 'Qc7', 'Qe2', 'h6'],
    ideas: ['First clear the d-pawn out of the way. Their bishop has to spend a move taking back.',
      'The push. It hits d5, and if they let it stand e5 comes next, at the knight on f6.',
      'Hold e4 with the queen, and get her off the d-file before a rook comes to it.'],
  },
  'kings-indian-attack': {
    aim: 'Push e5, and send everything to the kingside behind it.',
    line: ['Re1', 'b5', 'e5', 'Nd7', 'Nf1', 'a5'],
    ideas: ['The rook goes behind the pawn that is about to advance.',
      'It takes f6 away from the knight, and their king is short of a defender. They will be quicker on the queenside; let them.',
      'The knight starts round to h2 or e3 and then g4. The bishop on c1 is no longer shut in, either.'],
  },
  'scotch-game': {
    aim: 'You have a little more space: win their good bishop for a knight, then play f4.',
    line: ['O-O', 'h6', 'Na4', 'O-O', 'Nxb6', 'axb6'],
    ideas: ['King to safety, and f2 has a second defender against the bishop on b6.',
      'The bishop on b6 is their best piece. Go and get it.',
      'You have the two bishops now, in a position that will open, and it cost a knight that was on the edge.'],
  },
  'vienna-game': {
    aim: 'Trade their bishop off with the knight, keep yours, and build slowly.',
    line: ['Na4', 'Bb6', 'Nxb6', 'axb6', 'a3', 'h6'],
    ideas: ['Their bishop looks at f2. Offer to swap it for a knight that had no better work.',
      'Take it. You will have the two bishops for the rest of the game.',
      'A small move with one job: when ...Na5 comes, your bishop has a2 to go to and is not traded.'],
  },
  'ruy-lopez-d3': {
    aim: 'Keep the bishop, hold e4, and get ready for d4.',
    line: ['Re1', 'd6', 'c3', 'Na5', 'Bc2', 'c5', 'Nbd2'],
    ideas: ['The rook holds e4, so the d-pawn need not.',
      'Two jobs: it prepares d4, and it leaves c2 for the bishop when it is chased.',
      'Go back and keep it. On c2 it stands behind your centre pawns and waits for d4 to open the way.',
      'And the knight sets out on the long way round: f1, then g3.'],
  },
  'stonewall-dutch': {
    aim: 'A knight on e4, the queen round to the kingside, and patience.',
    line: ['Nc3', 'Ne4', 'Bb2', 'Nd7', 'Qc2', 'Qe8'],
    ideas: ['The hole that ...d5 and ...f5 were built to make. No white pawn can chase this knight without a lot of trouble.',
      'The other knight follows. From d7 it can come to f6 and stand behind the first.',
      'The queen is on her way to h5. She goes round the wall, not through it.'],
  },
  'scandinavian-qd6': {
    aim: 'Get the light-squared bishop to the long diagonal, then hit the centre with ...c5.',
    line: ['Re1', 'O-O', 'Bg5', 'b5', 'Bb3', 'Bb7'],
    ideas: ['King first: there is a rook on the e-file now, looking at yours.',
      '...a6 was for this. The pawn gains a move on the bishop and clears b7.',
      'And here is the piece that ...e6 shut in, on the best diagonal it could have.'],
  },
  'french-rubinstein': {
    aim: 'Trade in the centre, castle, and find a place for the bishop on c8.',
    line: ['O-O', 'cxd4', 'Nxd4', 'Be7', 'b3', 'O-O'],
    ideas: ['Take, and White has no pawn left in the middle of the board to lean on you with.',
      'Nothing clever: the bishop comes out and the king can castle.',
      'Safe. Now ...Bd7 or ...b6 brings out the last piece, and you are level.'],
  },
  'slav-defence': {
    aim: 'Finish developing, then break with ...c5 behind a rook.',
    line: ['O-O', 'Be7', 'b3', 'O-O', 'Bb2', 'Rc8'],
    ideas: ['A modest square, but it holds f6 and gets out of the king’s way.',
      'With the bishop traded and the king safe, you have no bad piece and no weak pawn.',
      'The rook goes behind the c-pawn now, so that when ...c5 opens the file it is yours.'],
  },
  'kings-indian-defence': {
    aim: 'When White closes the centre, everything goes to the kingside behind ...f5.',
    line: ['d5', 'Ne7', 'Ne1', 'Nd7', 'Nd3', 'f5'],
    ideas: ['Back, but not a retreat: from e7 the knight helps ...f5 and stands near the king you are going to attack.',
      'Out of the f-pawn’s way. It also slows down c5 on the other side.',
      'This is the move. White will come through on the queenside, and you go for the king.'],
  },
  'english-four-knights': {
    aim: 'Your e5 pawn gives you the space: hold it, and put the pieces round it.',
    line: ['d3', 'O-O', 'a3', 'Be6', 'b4', 'f6'],
    ideas: ['King first. Nothing is going to happen quickly here.',
      'The bishop takes the good diagonal, and looks across at a white queenside with holes in it.',
      'Hold e5 with a pawn, so that the knight on c6 is free to leave and go to d4.'],
  },
  'scholars-mate-defence': {
    aim: 'White has spent three moves on the queen: trade the bishop that was aimed at f7, then develop at her.',
    line: ['Nbc3', 'Na5', 'Bb3', 'Nxb3', 'axb3', 'Be6'],
    ideas: ['The whole attack was that bishop on c4. Go and ask it to leave.',
      'Take it. You have the two bishops, and nothing points at f7 any more.',
      'And the last minor piece comes out. You have more pieces working than the side that attacked you.'],
  },
  'pirc-150-attack': {
    aim: 'Trade their dark-squared bishop, open the h-file, and get there first.',
    line: ['Bh6', 'b4', 'Nce2', 'a5', 'h4', 'a4'],
    ideas: ['The bishop on g7 guards every dark square round their king. Offer to take it off.',
      'Step out of the way and no further: from e2 the knight can go to g3 or f4 and help.',
      'Now the pawn that opens the file. You are both attacking; yours is aimed at a king.'],
  },
  'queens-gambit-accepted': {
    aim: 'Rooks to the centre files, and be ready to push d5 or to take on c5.',
    line: ['Bb3', 'Bb7', 'Rd1', 'Nbd7', 'Nc3', 'Qb6'],
    ideas: ['Back out of reach. It still looks down the same diagonal, at d5 and e6.',
      'The rook goes opposite their queen. When the d-file opens, she is the one who has to move.',
      'The last knight comes out and looks at d5: the push gets stronger with every piece behind it.'],
  },
  'petrov-as-white': {
    aim: 'Go at the knight on e4 by taking away the pawn that holds it.',
    line: ['c4', 'Nb4', 'Be2', 'O-O', 'Nc3', 'Bf5'],
    ideas: ['Hit d5, which is all that keeps the knight on e4 there.',
      'The knight came to trade off your bishop. Step back; you keep it, and the knight has to go home in the end.',
      'Another piece looks at both e4 and d5. They have to start deciding things.'],
  },
  'london-vs-kid': {
    aim: 'Shut out the bishop on g7, finish the set-up, and take space on the queenside.',
    line: ['c3', 'b6', 'Nbd2', 'Bb7', 'a4', 'a6'],
    ideas: ['The bishop on g7 looks at d4 and b2. Now it is looking at a wall.',
      'The last piece out. It can go to c4, which looks at d6 and e5.',
      'Space on the side where their bishop cannot help. If ...b5 never comes, a5 may.'],
  },
  'vs-london-as-black': {
    aim: 'You have the open a-file and the space: hold c4, and play on the queenside.',
    line: ['Ngf3', 'b5', 'Be2', 'Bf5', 'O-O', 'e6'],
    ideas: ['One of the two b-pawns finds its job: it holds c4, and ...b4 is a threat for later.',
      'The bishop comes out before ...e6 closes the door, as it does in every opening of yours that can manage it.',
      'And now the door can close. The other bishop goes to e7 or d6, and the king can castle.'],
  },
};
