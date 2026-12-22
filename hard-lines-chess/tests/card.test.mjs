// What a shared link shows: that the tags are in the page as it is sent, before
// anything runs, and that the picture they name is there and the size they say.
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../dist/' + f, import.meta.url));
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL', name, extra); } };
const page = read('pwa/index.html').toString(), head = page.slice(0, page.indexOf('<style'));
const tag = (name) => new RegExp(`<meta (?:name|property)="${name}" content="([^"]+)">`).exec(head)?.[1];
for (const name of ['description', 'og:title', 'og:description', 'og:type', 'og:url', 'og:image:alt', 'twitter:card']) ok(`${name} is said`, tag(name));
ok('near the top, where they are looked for', page.indexOf('og:image') < 20000);
const image = tag('og:image') ?? '';
ok('the picture has its whole address, on the site', image.startsWith('https://') && image.startsWith(tag('og:url')));
const png = read('pwa/' + image.split('/').pop());
ok('it is there, and a PNG', png.subarray(1, 4).toString() === 'PNG');
ok('it is the size it is said to be', String(png.readUInt32BE(16)) === tag('og:image:width') && String(png.readUInt32BE(20)) === tag('og:image:height'));
ok('and small enough that none of them passes it over', png.length < 300000, png.length);
ok('the app itself has none of it', !read('hard-lines-chess-app.html').includes('og:image'));
console.log(`${pass} checks, ${fail} failed`);
if (fail) process.exit(1);
