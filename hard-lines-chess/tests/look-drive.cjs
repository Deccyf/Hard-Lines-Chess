// The look, where it can go wrong without anything throwing: a screen wider
// than the phone, words that cannot be read on their colour, a lesson that
// leaves the menus up or takes them away for good.
const { launch, serve, DIST, gotoSection } = require('./browser.cjs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };
(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8398);
  await srv.ready;
  const browser = await launch();
  const errors = [];
  const open = async (width, colorScheme) => {
    const page = await (await browser.newContext({ viewport: { width, height: 780 }, colorScheme, reducedMotion: 'reduce' })).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${srv.url}/index.html`);
    await page.waitForFunction(() => typeof App !== 'undefined' && App.ready);
    return page;
  };
  // How far the words of an element stand out from what is behind them.
  const contrast = (page, sel) => page.evaluate((s) => {
    const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const over = (colours) => { cv.clearRect(0, 0, 1, 1); for (const c of colours) { cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); } return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    let worst = 99, which = '';
    for (const e of document.querySelectorAll(s)) {
      if (!e.offsetParent || !e.textContent.trim()) continue;
      const behind = []; for (let n = e; n; n = n.parentElement) behind.unshift(getComputedStyle(n).backgroundColor);
      const a = lum(over(behind)), b = lum(over([...behind, getComputedStyle(e).color]));
      const c = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (c < worst) { worst = c; which = e.textContent.trim().slice(0, 30); }
    }
    return { worst: Math.round(worst * 100) / 100, which };
  }, sel);

  for (const [width, scheme] of [[360, 'light'], [390, 'dark']]) {
    const page = await open(width, scheme);
    const wide = [], faint = [];
    for (const id of await page.evaluate(() => GROUPS.flatMap((g) => g.sections))) {
      await gotoSection(page, id);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) wide.push(`${id} by ${over}`);
      const c = await contrast(page, '.banner h2, .banner h3, .banner .note, .btn:not([disabled]), .subtab, #tabs .tab.on, .task-kind, .task-go, .step-flag, .step-words b, .step-words small, .note');
      if (c.worst < 4.5) faint.push(`${id}: ${c.which} ${c.worst}`);
    }
    ok(`${scheme}, ${width} wide: nothing runs off the side`, !wide.length, wide.join(', '));
    ok(`${scheme}: every word can be read on its colour`, !faint.length, faint.join(', '));
    // The first screen anybody sees: nothing on it on top of anything else.
    await gotoSection(page, 'today');
    await page.click('#welcome button');
    const piled = await page.evaluate(() => {
      const bits = [...document.querySelectorAll('#welcome p, #welcome h3, #welcome button')].filter((e) => e.offsetParent && e.textContent.trim() && !e.querySelector('button'));
      const at = bits.map((e) => e.getBoundingClientRect());
      return bits.filter((e, i) => at.some((r, j) => j !== i && !e.contains(bits[j]) && !bits[j].contains(e) && r.left < at[i].right - 1 && r.right > at[i].left + 1 && r.top < at[i].bottom - 1 && r.bottom > at[i].top + 1)).map((e) => e.textContent.trim().slice(0, 20));
    });
    ok(`${scheme}: the welcome is laid out, not piled up`, !piled.length, piled.join(', '));
    // every opening's and stage's own colour, with white on it
    const hues = await page.evaluate(() => HUES.length);
    await gotoSection(page, 'openings');
    const cards = await contrast(page, '.step-go');
    ok(`${scheme}: and on all ${hues} colours`, cards.worst >= 4.5, JSON.stringify(cards));
    await page.context().close();
  }

  const page = await open(390, 'light');
  const menus = () => page.evaluate(() => Boolean(document.getElementById('tabs').offsetParent) || document.getElementById('tabs').getClientRects().length > 0);
  await gotoSection(page, 'course');
  ok('the course has its steps, each with a name', (await page.locator('#coursePath .step').count()) === await page.evaluate(() => courseLessons().length));
  await page.click('#coursePath [data-lesson="rook"]');
  ok('a lesson has the whole screen', !(await menus()));
  const low = () => page.evaluate(() => { const r = document.getElementById('courseDock').getBoundingClientRect(); return Math.abs(r.bottom - innerHeight) < 2; });
  ok('with the bar along the bottom', await low());
  await page.evaluate(() => { const c = Course.cur.item.task; const u = courseTaskAnswer(c); const m = Course.view.board.legalMoves().find((x) => moveToUci(x) !== u); onCourseMove({ move: m, san: toSan(Course.view.board, m), uci: moveToUci(m) }); });
  ok('which says wrong', await page.isVisible('#courseDock.bad'));
  await page.evaluate(() => { const u = courseTaskAnswer(Course.cur.item.task), m = moveFromUci(Course.view.board, u); onCourseMove({ move: m, san: toSan(Course.view.board, m), uci: u }); });
  ok('and stops saying it once it is right', !(await page.isVisible('#courseDock.bad')));
  await page.click('#courseNext');
  ok('and says nothing about the next one yet', await page.evaluate(() => document.getElementById('courseDock').className === 'dock'));
  await page.evaluate(() => { const u = courseTaskAnswer(Course.cur.item.task), m = moveFromUci(Course.view.board, u); onCourseMove({ move: m, san: toSan(Course.view.board, m), uci: u }); });
  ok('right the first time is green', await page.isVisible('#courseDock.good'));
  await page.click('#courseNext');
  await page.waitForSelector('#courseDone h2');
  ok('it ends on what it came to', /1\/2/.test(await page.textContent('#courseDone')) && await page.isVisible('#courseNext'));
  await page.click('#courseBack');
  ok('and the menus come back', await menus() && await page.isVisible('#coursePath .done[data-lesson="rook"]'));
  // Left by another way than its own.
  await page.click('#coursePath [data-lesson="bishop"]');
  await page.evaluate(() => show('today'));
  ok('leaving a lesson for another screen brings them back too', await menus());
  ok('and the day is lit at the top', await page.isVisible('#topStats .lit'));

  await browser.close();
  srv.stop();
  ok('nothing on the page threw', errors.length === 0, errors.join(' | '));
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
