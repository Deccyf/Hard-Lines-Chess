// Openings step by step, taken across a real browser by taps.
//
// tests/opening-path.test.mjs holds what is asked to its rules in node. This
// is the page: finding it, a lesson done well, one done badly, the test that
// ends on a third miss, moves coming back when they are due, and all of it
// still there after a reload and in a backup.
const { launch, serve, DIST, gotoSection } = require('./browser.cjs');
const path = require('path');
const SHOTS = process.env.SHOTS;

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };

(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8377);
  await srv.ready;
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const up = () => page.waitForFunction(() => typeof App !== 'undefined' && App.course && Store.ready && Path.view);
  await page.goto(`${srv.url}/index.html`);
  await up();
  const text = (sel) => page.textContent(sel);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
  const data = () => page.evaluate(() => App.openings.path);
  // What is on the board now: waits until it can be answered, or the run is over.
  const item = async () => {
    await page.waitForFunction(() => !Path.run || !pathItem(Path.run) || (Path.ready && !Path.settled) || (pathItem(Path.run).type === 'why' && !Path.settled), null, { timeout: 8000 });
    return page.evaluate(() => { const i = Path.run && pathItem(Path.run); return i && { type: i.type, again: Boolean(i.again), uci: i.node.uci, san: i.node.san, answer: i.answer }; });
  };
  const tap = async (uci) => {
    await page.click(`#pathBoard .sq[aria-label="${uci.slice(0, 2)}"]`);
    await page.click(`#pathBoard .sq[aria-label="${uci.slice(2, 4)}"]`);
  };
  // A legal move that is not wanted here, by either line.
  const wrongMove = () => page.evaluate(() => { const n = pathItem(Path.run).node, b = Path.view.board, o = pathOpening(n.opening);
    return b.legalMoves().filter((m) => moveToUci(m) !== n.uci && !movePromo(m) && !pathAlsoRight(o, n, toSan(b, m))).map(moveToUci)[0]; });
  const moveOn = async () => { const t = await page.evaluate(() => Path.turn); await page.waitForFunction((x) => Path.turn !== x, t, { timeout: 8000 }); };
  /** Answer one item rightly. */
  const right = async (it) => {
    if (it.type === 'why') {
      await page.evaluate((a) => [...document.querySelectorAll('#pathOptions button')].find((b) => b.textContent === a).click(), it.answer);
      await page.click('#pathNext');
      return;
    }
    const on = moveOn();
    await tap(it.uci);
    await page.waitForFunction(() => Path.settled || !document.getElementById('pathNext').hidden);
    if (await page.isVisible('#pathNext')) await page.click('#pathNext');
    await on;
  };
  const finish = async () => { for (let n = 0; n < 60; n++) { const it = await item(); if (!it) return; await right(it); } throw new Error('the lesson never ended'); };

  // ── finding it ────────────────────────────────────────────────────────────
  await gotoSection(page, 'openings');
  ok('Openings offers to learn one step by step', /step by step/.test(await text('#pathHome')));
  ok('and so does every opening', await page.evaluate(() => document.querySelectorAll('[data-path]').length === OPENINGS.length));
  await page.click('[data-path="italian-game"]');
  ok('an opening opens as a walk of seven squares', (await page.locator('#pathSquares .trail-step').count()) === 7);
  ok('with the pawn on the first', await page.evaluate(() => /♟/.test(document.querySelector('#pathSquares li.next .sqr').textContent) && document.querySelector('#pathSquares .trail-step').classList.contains('next')));
  ok('and the queen on the last', /♛/.test(await page.textContent('#pathSquares li:last-child')));
  await shot('path-map');

  // ── a lesson done well ────────────────────────────────────────────────────
  await page.click('#pathStart');
  let it = await item();
  ok('the first thing is a move to be shown', it.type === 'show' && it.san === 'e4');
  ok('with its reason', /opens a road for your queen/.test(await text('#pathReasons')));
  ok('drawn on the board', await page.evaluate(() => Path.view.arrows.length === 1));
  await tap('d2d4');
  ok('another move is not taken', /follow the arrow/.test(await text('#pathAnswer')) && await page.evaluate(() => Path.view.board.fullmove === 1 && Path.view.board.turn === WHITE));
  ok('and is not a miss', await page.evaluate(() => !Path.run.missed));
  await right(it);
  it = await item();
  ok('their reply is played, and said', it.san === 'Nf3' && /They play e5\. Now play Nf3/.test(await text('#pathAsk')) && /Their e5: /.test(await text('#pathReasons')));
  await shot('path-show');
  while (it.type === 'show') { await right(it); it = await item(); }
  ok('then what one of them is for', it.type === 'why' && (await page.locator('#pathOptions button').count()) === 3);
  await shot('path-why');
  await right(it);
  it = await item();
  ok('then from memory, with no arrow', it.type === 'play' && await page.evaluate(() => Path.view.arrows.length === 0) && /What do you play/.test(await text('#pathAsk')));
  await finish();
  ok('a lesson without a miss says so', /3 of 3|4 of 4|5 of 5/.test(await text('#pathAsk')), await text('#pathAsk'));
  ok('and is worth fifteen', /\+15 XP/.test(await text('#pathAnswer')), await text('#pathAnswer'));
  await shot('path-done');
  await page.click('#pathNext');
  ok('the pawn has moved up a square', await page.evaluate(() => { const l = document.querySelectorAll('#pathSquares .trail-step'); return l[0].classList.contains('done') && l[1].classList.contains('next'); }));
  let kept = await data();
  ok('it is kept, with a memory for each move', kept.done['italian-game/learn/0']?.times === 1 && Object.keys(kept.moves).length === 3, JSON.stringify(kept.moves));
  ok('none of them due before tomorrow', await page.evaluate(() => pathDue(pathData(), OPENINGS).length === 0));

  // ── and one done badly ────────────────────────────────────────────────────
  await page.click('#pathStart');
  it = await item();
  while (it.type !== 'why') { await right(it); it = await item(); }
  await page.evaluate((a) => [...document.querySelectorAll('#pathOptions button')].find((b) => b.textContent !== a).click(), it.answer);
  ok('a wrong reason is refused, and the others stay', /different move/.test(await text('#pathAnswer')) && (await page.locator('#pathOptions button:not([disabled])').count()) === 2);
  await right(it);
  it = await item();
  await tap(await wrongMove());
  ok('a wrong move is not played', /^Not /.test(await text('#pathAnswer')) && await page.evaluate(() => Path.view.board.fullmove === 1));
  await tap(await wrongMove());
  ok('a second one brings the answer', /The move is e4/.test(await text('#pathAnswer')) && await page.evaluate(() => Path.view.arrows.length === 1));
  await shot('path-miss');
  await tap(it.uci);
  ok('which stops, with the reason', await page.isVisible('#pathNext') && /opens a road/.test(await text('#pathAnswer')));
  await page.click('#pathNext');
  it = await item();
  await page.click('#pathHint');
  ok('a hint names the piece and rings it', /your knight/.test(await text('#pathAnswer')) && await page.evaluate(() => Path.view.marks.length === 1));
  await right(it);
  let again = 0;
  for (let n = 0; n < 40; n++) { it = await item(); if (!it) break; if (it.again) again++; await right(it); }
  ok('what was missed is asked again before the end', again === 3, String(again));
  ok('and there is no bonus', /\+10 XP/.test(await text('#pathAnswer')), await text('#pathAnswer'));
  ok('the goal for the day is reached, and said', /your goal for the day/.test(await text('#pathAnswer')), await text('#pathAnswer'));
  await page.click('#pathNext');
  kept = await data();
  ok('the missed move is marked as one', await page.evaluate(() => Object.entries(pathData().moves).find(([k]) => k.endsWith('|e4'))[1].lapses === 1));

  // ── the whole line is the test Today asks for ─────────────────────────────
  await page.click('#pathStart');
  ok('the whole line comes next', (await item()).san === 'e4');
  await finish();
  await page.click('#pathNext');
  ok('it goes on the line\'s own card', await page.evaluate(() => { const c = App.openings.cards['italian-game']; return c.seen === 1 && c.interval === 1; }));

  // ── a branch, and the mixed test ──────────────────────────────────────────
  await page.click('[data-lesson="italian-game/branch/1"]');
  it = await item();
  ok('a branch starts where they leave the line', it.san === 'd4' && /They play d6/.test(await text('#pathAsk')));
  await finish();
  await page.click('#pathNext');
  await page.click('[data-lesson="italian-game/mixed"]');
  await item();
  ok('the mixed test shows three pawns', (await text('#pathLives')).replace(/\uFE0E/g, '') === '♟♟♟');
  for (let n = 0; n < 3; n++) { it = await item(); await page.click('#pathShow'); await right(it); }
  ok('and ends on the third miss', /third miss/.test(await text('#pathAsk')));
  await page.click('#pathNext');
  ok('it is not passed', !(await data()).done['italian-game/mixed']);
  for (const branch of [0, 2]) { await page.click(`[data-lesson="italian-game/branch/${branch}"]`); await finish(); await page.click('#pathNext'); }
  await page.click('[data-lesson="italian-game/mixed"]');
  await finish();
  ok('passed last of all, the pawn queens', /Your pawn has queened/.test(await text('#pathAsk')), await text('#pathAsk'));
  await page.click('#pathNext');
  ok('and the path says so', /has queened/.test(await text('#pathSaid')) && !(await page.isVisible('#pathStart')));
  await shot('path-queened');

  // ── practice, Today, and what is kept ─────────────────────────────────────
  await page.evaluate(async () => { for (const c of Object.values(pathData().moves).slice(0, 7)) c.due = 1; await Store.set('openings', App.openings); });
  await gotoSection(page, 'today');
  ok('Today has the moves that are due', /7 opening moves to practise/.test(await text('#todayList')), await text('#todayList'));
  await page.locator('#todayList .task', { hasText: 'opening moves to practise' }).click();
  await item();
  ok('practice names the opening', /Italian Game/.test(await text('#pathAsk')));
  await page.click('#pathLeave');
  ok('leaving goes back to Openings', await page.isVisible('#openingBrowse') && await page.isVisible('#pathPractise'));
  await page.click('#pathPractise');
  await finish();
  ok('a practice is worth something', /\+10 XP/.test(await text('#pathAnswer')));
  await page.click('#pathNext');
  ok('and nothing is due after it', !(await page.isVisible('#pathPractise')));
  await page.selectOption('#pathGoal', '40');
  await page.click('[data-path="scholars-mate-defence"]');
  await page.click('#pathStart');
  it = await item();
  ok('an opening for Black is played from Black\'s side', await page.evaluate(() => Path.view.orientation === BLACK && Path.view.board.turn === BLACK));
  await shot('path-black');
  // A lesson has the whole screen, so another one is only got to from inside the app.
  await page.evaluate(() => show('today'));
  await gotoSection(page, 'openings');
  ok('a lesson is still there after looking elsewhere', await page.isVisible('#pathLesson'));
  await page.reload();
  await up();
  await gotoSection(page, 'openings');
  kept = await data();
  ok('all of it is there after a reload', kept.current === 'scholars-mate-defence' && kept.goal === 40 && Object.keys(kept.done).length === 7, JSON.stringify(Object.keys(kept.done)));
  ok('and in a backup', await page.evaluate(() => Object.keys(JSON.parse(buildBackup().text).areas.openings.payload.path.done).length === 7));
  await shot('path-home');
  // The older way in still works, and puts the path away.
  await page.locator('.opening .btn:has-text("Learn it")').first().click();
  ok('reading a line through still works', await page.isVisible('#openingStudy') && !(await page.isVisible('#pathMap')));

  await browser.close();
  srv.stop();
  ok('nothing on the page threw', errors.length === 0, errors.join(' | '));
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
