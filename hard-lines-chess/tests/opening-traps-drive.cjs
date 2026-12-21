// Traps and the shuffle, by taps in a real browser: a trap punished, one
// avoided the whole way round, one fallen into, and a shuffle whose answers
// are there after the page is closed on them.
const { launch, serve, DIST, gotoSection } = require('./browser.cjs');
const path = require('path');
const SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };
(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8379);
  await srv.ready;
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const up = async () => { await page.goto(`${srv.url}/index.html`); await page.waitForFunction(() => typeof App !== 'undefined' && App.course && Store.ready && Path.view); await gotoSection(page, 'openings'); };
  const text = (sel) => page.textContent(sel);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png` }); };
  const item = async () => {
    await page.waitForFunction(() => !Path.run || !pathItem(Path.run) || Path.ready || !document.getElementById('pathOptions').hidden, null, { timeout: 8000 });
    return page.evaluate(() => { const i = Path.run && pathItem(Path.run); return i && { type: i.type, uci: i.node.uci, san: i.node.san, answer: i.answer, key: i.node.key }; });
  };
  const tap = async (uci) => { await page.click(`#pathBoard .sq[aria-label="${uci.slice(0, 2)}"]`); await page.click(`#pathBoard .sq[aria-label="${uci.slice(2, 4)}"]`); };
  const right = async (it) => {
    const turn = await page.evaluate(() => Path.turn);
    if (it.type === 'spot') await page.locator('#pathOptions button', { hasText: it.answer }).click(); else await tap(it.uci);
    await page.waitForFunction((t) => Path.turn !== t || !document.getElementById('pathNext').hidden, turn);
    if (await page.evaluate((t) => Path.turn === t, turn)) await page.click('#pathNext');
    await page.waitForFunction((t) => Path.turn !== t, turn);
  };

  await up();
  ok('nothing to shuffle before anything is learnt', !(await page.isVisible('#pathShuffle')));
  await page.click('#pathTraps');
  ok('every trap is listed', (await page.locator('#trapGroups [data-trap]').count()) === await page.evaluate(() => OPENING_TRAPS.length));
  await shot('trap-list');

  // ── theirs to punish ─────────────────────────────────────────────────────
  await page.click('#trapGroups [data-trap="colle-fork"]');
  let it = await item();
  ok('their mistake is played, and asked about', /did not look at your last move/.test(await text('#pathAsk')) && it.san === 'e5');
  await shot('trap-punish');
  await right(it);
  ok('it ends with why', /forks the bishop and the knight/.test(await text('#pathReasons')) && /\+15 XP/.test(await text('#pathAnswer')), await text('#pathAnswer'));
  await page.click('#pathNext');
  ok('and is ticked', await page.isVisible('#trapGroups .done[data-trap="colle-fork"]'));

  // ── yours to avoid, the whole way round ──────────────────────────────────
  await page.click('#trapGroups [data-trap="scholar-nd4"]');
  it = await item();
  ok('the losing move is asked for by name', it.type === 'spot' && it.answer === 'Nd4' && (await page.locator('#pathOptions button').count()) === 3);
  await shot('trap-spot');
  await page.evaluate(() => [...document.querySelectorAll('#pathOptions button')].find((b) => b.textContent !== 'Nd4').click());
  ok('a good move is said to be one', /is a good move here/.test(await text('#pathAnswer')));
  await right(it);
  it = await item();
  ok('then you are the other side', it.san === 'Qxf7#' && /Now you are White/.test(await text('#pathAsk')) && await page.evaluate(() => Path.view.board.turn === WHITE && Path.view.orientation === BLACK));
  await shot('trap-other-side');
  await right(it);
  it = await item();
  ok('and then your own again', /Back to your own side/.test(await text('#pathAsk')));
  await tap('c6d4');
  ok('the same mistake is known for one', /Nd4 is the trap/.test(await text('#pathAnswer')));
  await tap('d8e7');
  ok('another good move than the first is taken', /Qe7/.test(await text('#pathAnswer')) && await page.isVisible('#pathNext'), await text('#pathAnswer'));
  await page.click('#pathNext');
  for (let n = 0; n < 8 && (it = await item()); n++) await right(it);
  ok('its card says it went wrong', await page.evaluate(() => pathData().moves['trap|scholar-nd4'].lapses === 1));
  await page.click('#pathNext');
  await page.click('#trapsClose');
  await page.click('[data-path="italian-game"]');
  ok('an opening\'s path has its own traps', (await page.locator('#pathMapTrapRows [data-trap]').count()) === 3);
  await page.click('#pathMapTrapRows [data-trap="legal"]');
  for (let n = 0; n < 8 && (it = await item()); n++) await right(it);
  ok('a longer one is seen through to mate', await page.evaluate(() => Path.view.board.outcome() === 'checkmate') && /mate in the middle/.test(await text('#pathReasons')));
  await page.click('#pathNext');
  ok('and goes back to the path it came from', await page.isVisible('#pathMap'));

  // ── the shuffle ──────────────────────────────────────────────────────────
  await page.evaluate(async () => { for (const id of ['italian-game', 'slav-defence']) for (const n of pathNodes(pathOpening(id)).slice(0, 5)) pathRemember(pathData(), n.key, true, 1); await Store.set('openings', App.openings); });
  await page.click('#pathMapClose');
  await page.click('#pathShuffle');
  const asked = [];
  for (let n = 0; n < 6; n++) { it = await item(); asked.push(it.key); if (n === 5) break; await right(it); }
  ok('it mixes what it asks, and says from where', new Set(asked).size === 6 && /^(Italian|Slav|Colle|Scholar)/.test(await text('#pathAsk')), asked.join(' '));
  ok('the run is counted', /^5 in a row/.test(await text('#pathStreak')), await text('#pathStreak'));
  await shot('shuffle');
  await page.click('#pathHint');
  await page.waitForTimeout(150);
  // CLOSED ON A MISS, with nothing pressed: that is when it used to be possible to lose one.
  await up();
  const kept = await page.evaluate(() => pathData().shuffle);
  ok('closing the page loses none of it, the miss included', JSON.stringify(kept) === JSON.stringify({ asked: 6, right: 5, streak: 0, best: 5 }), JSON.stringify(kept));
  ok('and Openings says how it is going', /5 of 6 right so far, 5 in a row at best/.test(await text('#pathHome')));

  await browser.close();
  srv.stop();
  ok('nothing on the page threw', errors.length === 0, errors.join(' | '));
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
