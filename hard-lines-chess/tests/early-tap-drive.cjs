// A tab tapped while the app is still starting. It used to be overruled: the
// start ended by going to Today, whatever had been tapped meanwhile, and the
// screen tapped was drawn before anything stored had been read.
const { launch, serve, DIST } = require('./browser.cjs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };
(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8393);
  await srv.ready;
  const browser = await launch();
  const open = async (tapId) => {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The tap comes the moment the tabs are there, which is before the store is read.
    if (tapId) await page.addInitScript((id) => {
      const watch = new MutationObserver(() => {
        const tab = document.getElementById(id);
        if (!tab) return;
        watch.disconnect();
        window.tappedEarly = typeof Store !== 'undefined' && !Play.view;
        tab.click();
      });
      watch.observe(document, { childList: true, subtree: true });
    }, tapId);
    await page.goto(`${srv.url}/index.html`);
    await page.waitForFunction(() => typeof Path !== 'undefined' && Path.view && Play.game);
    await page.waitForTimeout(150);
    const got = await page.evaluate(() => ({
      early: window.tappedEarly, section: App.section, tabs: GROUPS.map((g) => (g.sections.length === 1 ? 'tab-' + g.sections[0] : 'gtab-' + g.id)),
      shown: [...document.querySelectorAll('[id^="section-"]')].filter((s) => !s.hidden).map((s) => s.id),
      on: document.querySelector('#tabs .on')?.id, text: document.getElementById('section-' + App.section).innerText.length,
    }));
    await page.context().close();
    return { ...got, errors };
  };

  const plain = await open(null);
  ok('left alone, it opens on Today', plain.section === 'today' && plain.shown.join() === 'section-today' && !plain.errors.length, JSON.stringify(plain));
  for (const id of plain.tabs) {
    const got = await open(id);
    ok(`${id} tapped early stays`, got.early && got.on === id && got.shown.join() === `section-${got.section}`, JSON.stringify(got));
    ok(`${id}: and its screen is drawn, with nothing thrown`, got.text > 20 && !got.errors.length, got.errors.join(' | '));
  }
  await browser.close();
  srv.stop();
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
