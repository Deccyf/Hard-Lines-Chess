// Start here, and the helps a beginner gets everywhere else, driven in a
// real browser.
//
// tests/course.test.mjs holds every position and every warning to the board
// in node. This is the page: what a copy nobody has used says first, where
// each answer to the welcome leads, a lesson taken across a board by taps,
// the placement, the hints and reasons on Weak spots, the warning before a
// move that gives something away, the review that follows a game, the level
// steps, and that all of it is kept — and is in a backup.
//
// What has to be true:
//
//   - a new copy opens on the welcome, above the panel about backups;
//   - "Not yet" goes straight to the rules, and switches on the warning, the
//     review after a game, the level that follows results, and plain words;
//   - a lesson takes a wrong move without playing it, says why where that can
//     be counted, takes the right one, gives a hint with the piece ringed, shows
//     the answer when asked, and is stored done with how many were right first
//     time; Today then names the next lesson;
//   - a "how is it written" question refuses a wrong option and says why;
//   - the placement's five puzzles set the course's start, the Weak spots
//     level and the opponent on Play;
//   - Weak spots gives a hint, then the piece, and says what a wrong move allowed;
//   - on Play a move that hangs the queen is asked about, "Think again" leaves
//     the board as it was, and "Play it anyway" plays it;
//   - a finished game is reviewed, put in three cards, stored once as a review
//     of the played game, and not read twice by the opening book;
//   - Easier and Harder move one level, and a win moves the next game up one;
//   - the course is in a backup, and nothing on the page throws.
const { launch, serve, DIST, gotoSection } = require('./browser.cjs');
const path = require('path');

const PORT = 8357;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };

(async () => {
  const srv = serve(path.join(DIST, 'pwa'), PORT);
  await srv.ready;
  const browser = await launch();
  const errors = [];
  const fresh = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${srv.url}/index.html`);
    await page.waitForFunction(() => typeof App !== 'undefined' && App.course && Store.ready);
    await page.waitForTimeout(600);
    return { ctx, page };
  };
  const text = (page, sel) => page.textContent(sel);
  const tap = async (page, board, from, to) => {
    await page.click(`#${board} .sq[aria-label="${from}"]`);
    await page.click(`#${board} .sq[aria-label="${to}"]`);
  };

  // ── the welcome, for somebody who has never played ───────────────────────
  {
    const { ctx, page } = await fresh();
    ok('a new copy opens on the welcome', await page.isVisible('#welcome'));
    const order = await page.evaluate(() => {
      const w = document.getElementById('welcome'), n = document.getElementById('newCopy');
      return Boolean(w.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    ok('and the backup panel comes after it', order);
    await page.click('[data-answer="rules:no"]');
    await page.click('[data-answer="online:no"]');
    ok('"Not yet" offers the rules', /Start with the rules/.test(await text(page, '#welcomeGo')));
    await page.click('#welcomeGo');
    await page.waitForTimeout(400);
    ok('and opens the first lesson', (await text(page, '#courseLessonTitle')) === 'The rook');
    const prefs = await page.evaluate(() => ({ ...App.prefs, plainOn: PlainWords.on, profile: App.course.profile }));
    ok('the helps are switched on', prefs.warn && prefs.autoReview && prefs.adapt && prefs.plain && prefs.plainOn, JSON.stringify(prefs));
    ok('the answers are kept', prefs.profile?.rules === 'no' && prefs.profile?.online === 'no');
    ok('and the opponent is the weakest', await page.evaluate(() => Play.band.elo === 0));

    // A lesson, by taps.
    ok('it asks', /Take the black knight/.test(await text(page, '#coursePrompt')));
    await tap(page, 'courseBoard', 'a1', 'a3');
    ok('a wrong move is refused', /^Not Ra3/.test(await text(page, '#courseAnswer')));
    ok('and not played', await page.evaluate(() => Course.view.board.squares[nameToSquare('a1')] !== 0));
    await tap(page, 'courseBoard', 'a1', 'a6');
    ok('the right one is taken', /Rxa6/.test(await text(page, '#courseAnswer')));
    await page.click('#courseNext');
    await page.waitForTimeout(200);
    await page.click('#courseHint');
    ok('a hint names the piece', /your rook on a1/.test(await text(page, '#courseAnswer')));
    ok('and rings its square', await page.evaluate(() => Course.view.marks.includes(nameToSquare('a1'))));
    await page.click('#courseShow');
    ok('the answer is shown when asked', /The move is Rxh1/.test(await text(page, '#courseAnswer')));
    await page.click('#courseNext');
    await page.waitForTimeout(300);
    ok('the lesson ends with how it went', /Lesson done: 0 of 2 right first time/.test(await text(page, '#coursePrompt')), await text(page, '#coursePrompt'));
    const stored = await page.evaluate(async () => (await Store.get('course', null))?.lessons?.rook);
    ok('and is stored done', stored?.done && stored.right === 0 && stored.of === 2, JSON.stringify(stored));
    ok('Next goes to the next lesson', /The bishop/.test(await text(page, '#courseNext')));
    await page.click('#courseNext');
    await page.waitForTimeout(300);
    ok('and opens it', (await text(page, '#courseLessonTitle')) === 'The bishop');

    // Stalemate, said.
    await page.click('#courseBack');
    await page.click('[data-lesson="stalemate"]');
    await page.waitForTimeout(200);
    await tap(page, 'courseBoard', 'c1', 'c7');
    ok('Qc7 is called stalemate', /stalemate/.test(await text(page, '#courseAnswer')));

    // How is it written?
    await page.click('#courseBack');
    await page.click('[data-lesson="writing"]');
    await page.waitForTimeout(200);
    await page.click('#courseChoices button:has-text("Ng3")');
    ok('a wrong option is refused and said why', /Not Ng3/.test(await text(page, '#courseAnswer')) && await page.isDisabled('#courseChoices button:has-text("Ng3")'));
    await page.click('#courseChoices button:has-text("Nf3")');
    ok('the right one is taken', /Yes: Nf3/.test(await text(page, '#courseAnswer')));

    // Today names the next lesson, and the path marks what is done.
    await page.click('#courseBack');
    ok('the path ticks the rook', await page.isVisible('#coursePath .done[data-lesson="rook"]'));
    await gotoSection(page, 'today');
    await page.waitForTimeout(200);
    const rows = await page.$$eval('#todayList .task-kind', (xs) => xs.map((x) => x.textContent));
    ok('Today has the course on it', rows.includes('Start here'));
    ok('and the welcome is gone', !(await page.isVisible('#welcome')));
    ok('this week counts the lesson', /lesson/.test(await text(page, '#weekCard')));
    await gotoSection(page, 'openings');
    ok('Openings starts a beginner on two', await page.isVisible('#openingStarters'));

    // Plain words.
    const plain = await page.evaluate(() => plainEval(520, 'White'));
    ok('plain words say it in pieces', /rook’s worth/.test(plain), plain);

    // In the backup.
    const backup = await page.evaluate(() => { const f = JSON.parse(buildBackup().text); return f.areas.course?.payload?.lessons?.rook?.done; });
    ok('the course is in a backup', backup === true);
    await ctx.close();
  }

  // ── the placement ─────────────────────────────────────────────────────────
  {
    const { ctx, page } = await fresh();
    await page.click('[data-answer="rules:yes"]');
    await page.click('[data-answer="online:yes"]');
    await page.click('#welcomeGo');
    for (let i = 0; i < 5; i++) {
      await page.waitForFunction(() => !document.getElementById('courseShow').hidden, null, { timeout: 15000 });
      if (i === 0) {
        // The first one solved: the move that is the answer, by taps.
        const uci = await page.evaluate(() => Course.cur.opened.line[0].uci);
        await tap(page, 'courseBoard', uci.slice(0, 2), uci.slice(2, 4));
        if (uci.length > 4) await page.click('#promoChoices button >> nth=0').catch(() => {});
      } else {
        await page.click('#courseShow');
      }
      await page.waitForTimeout(150);
      await page.click('#courseNext');
    }
    await page.waitForSelector('#placementResult');
    const placed = await page.evaluate(() => ({ course: App.course, weak: App.weak.level, band: Play.band.elo }));
    ok('the placement is stored', placed.course.placement?.results?.length === 5 && placed.course.placement.results[0].ok === true, JSON.stringify(placed.course.placement));
    ok('it moved the puzzle level', placed.weak === placed.course.placement.level);
    ok('it chose where to start', typeof placed.course.start === 'string' && placed.course.start !== 'rules', placed.course.start);
    ok('it chose an opponent', Number.isFinite(placed.band));
    ok('and said all three', /course starts at/.test(await text(page, '#placementResult')));

    // ── Weak spots teaches ──────────────────────────────────────────────────
    await gotoSection(page, 'weak');
    await page.waitForSelector('#weakStart:not([hidden])');
    await page.click('#weakStart');
    await page.waitForFunction(() => !document.getElementById('weakHint').hidden, null, { timeout: 15000 });
    await page.click('#weakHint');
    ok('a hint says what to look for', /^Hint: /.test(await text(page, '#weakAnswer')));
    await page.click('#weakHint');
    ok('and then which piece', /It is your \w+ on [a-h][1-8]/.test(await text(page, '#weakAnswer')));
    ok('with its square ringed', await page.evaluate(() => Weak.view.marks.length === 1));
    // A wrong move: any legal move that is not the answer and not a mate.
    const wrong = await page.evaluate(() => {
      const cur = Weak.current, step = cur.opened.line[cur.step];
      return Weak.view.board.legalMoves().map(moveToUci).find((u) => !packMoveIsRight(step, u));
    });
    await tap(page, 'weakBoard', wrong.slice(0, 2), wrong.slice(2, 4));
    await page.click('#promoChoices button >> nth=0').catch(() => {});
    ok('a wrong move is said to be one', /^Not /.test(await text(page, '#weakAnswer')));
    await page.click('#weakShow');
    ok('the answer comes with what it was', /The move is/.test(await text(page, '#weakAnswer')));
    await ctx.close();
  }

  // ── Play: the warning, the review, the level ──────────────────────────────
  {
    const { ctx, page } = await fresh();
    await page.evaluate(async () => {
      Object.assign(App.prefs, { warn: true, autoReview: true, adapt: true });
      await Store.set('prefs', App.prefs);
    });
    await page.evaluate(() => { for (const [id, k] of [['warnToggle', 'warn'], ['autoReviewToggle', 'autoReview'], ['adaptToggle', 'adapt']]) document.getElementById(id).checked = App.prefs[k]; });
    await gotoSection(page, 'play');
    // Level steps.
    const before = await page.evaluate(() => Play.band.elo);
    await page.click('#levelHarder');
    ok('Harder is one level up', await page.evaluate((b) => Play.band.elo === b + 100, before));
    await page.click('#levelEasier');
    await page.click('#levelEasier');
    ok('Easier is one level down', await page.evaluate((b) => Play.band.elo === b - 100, before));
    ok('and the level is kept', await page.evaluate(async (b) => (await Store.get('prefs', {})).playBand === b - 100, before));

    // A queen offered to a knight.
    await page.evaluate(() => newPlayGame('rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2'));
    await page.waitForTimeout(300);
    await tap(page, 'playBoard', 'd1', 'g4');
    await page.waitForTimeout(200);
    ok('a move that gives the queen away is asked about', await page.isVisible('#playWarn') && /Nxg4 takes it for free/.test(await text(page, '#playWarnText')));
    await page.click('#playWarnBack');
    ok('"Think again" leaves the board as it was', await page.evaluate(() => Play.moves.length === 0 && Play.view.board.squares[nameToSquare('d1')] !== 0));
    await tap(page, 'playBoard', 'd1', 'g4');
    await page.click('#playWarnGo');
    await page.waitForTimeout(200);
    ok('"Play it anyway" plays it', await page.evaluate(() => Play.moves[0]?.san === 'Qg4'));

    // A game to its end, reviewed: four moves each and resign.
    await page.evaluate(() => { App.prefs.warn = false; newPlayGame(); });
    for (let i = 0; i < 4; i++) {
      await page.waitForFunction(() => !Play.thinking && Play.view.board.turn === Play.myColour && !Play.over, null, { timeout: 30000 });
      const uci = await page.evaluate(() => moveToUci(Play.view.board.legalMoves()[0]));
      await tap(page, 'playBoard', uci.slice(0, 2), uci.slice(2, 4));
      await page.click('#promoChoices button >> nth=0').catch(() => {});
      await page.waitForTimeout(100);
    }
    await page.waitForFunction(() => !Play.thinking, null, { timeout: 30000 });
    page.once('dialog', (d) => d.accept());
    await page.click('#playResign');
    await page.waitForFunction(() => /Your biggest mistake/.test(document.getElementById('playSummary').textContent), null, { timeout: 60000 });
    const summary = await text(page, '#playSummary');
    ok('a finished game is reviewed into cards', /Your biggest mistake/.test(summary) && /One thing to practise|None: the review found no mistake/.test(summary), summary);
    const filed = await page.evaluate(() => {
      const game = App.history.games[App.history.games.length - 1];
      const reviews = App.reviews.games.filter((g) => g.played === game.at);
      buildBook();
      const sources = Object.keys(Book.read ? Object.fromEntries(Book.read) : {}).filter((k) => k.startsWith('r:'));
      return { reviews: reviews.length, judge: reviews[0]?.judge, scanned: App.puzzles.scanned.includes(puzzleKey('play', game.at)), bookReviews: sources.length, reviewed: game.reviewed };
    });
    ok('it is stored once, as a review of the game played', filed.reviews === 1 && filed.reviewed === true, JSON.stringify(filed));
    ok('its tactics are filed as the played game', filed.scanned);
    ok('and the opening book does not read it twice', filed.bookReviews === 0, JSON.stringify(filed));
    await page.click('#playSummary .summary-card.bad button').catch(() => {});
    await page.waitForTimeout(400);
    ok('"Try it yourself" opens the mistake to try', await page.evaluate(() => App.section === 'review' && (Review.trying || !document.querySelector('#playSummary .summary-card.bad button'))));

    // A win moves the next game up one.
    const up = await page.evaluate(() => {
      const band = BANDS[3];
      Play.band = band;
      const said = adaptAfterGame({ band, startFen: null, teach: false }, 'w');
      return { elo: Play.band.elo, said };
    });
    ok('a win moves the next game one level up', up.elo === 400 && /one level harder/.test(up.said), JSON.stringify(up));
    await ctx.close();
  }

  await browser.close();
  srv.stop();
  ok('nothing on the page threw', errors.length === 0, errors.join(' | '));
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });

