// That everything a lesson says has been recorded, and nothing else has: a
// lesson reworded and not recorded again would go quiet at the new sentence,
// and nothing on the screen would say why.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { voiceLines, voiceKey } from '../tools/voice-lines.mjs';
const dir = new URL('../vendor/voice/', import.meta.url);
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) pass++; else { fail++; console.log('  FAIL', name, extra); } };

const packs = voiceLines(), all = [...new Map(Object.values(packs).flat().map((l) => [l.key, l])).values()];
ok('no two sentences share a name', new Set(all.map((l) => l.said)).size === all.length);
ok('a name depends on every letter', voiceKey('Knight F3.') !== voiceKey('Knight F4.') && voiceKey('a') === voiceKey('a'));
ok('there are recordings', existsSync(new URL('voice.json', dir)));
const about = JSON.parse(readFileSync(new URL('voice.json', dir), 'utf8'));
const files = about.files.map((f) => readFileSync(new URL(f, dir)));
about.files.forEach((f, i) => ok(`${f} is named for what is in it`, f.endsWith(`-${createHash('sha256').update(files[i]).digest('hex').slice(0, 8)}.bin`)));
ok('no file is left over', readdirSync(dir).filter((f) => f.endsWith('.bin')).every((f) => about.files.includes(f)));

const missing = all.filter((l) => !about.lines[l.key]);
ok('every sentence a lesson says is recorded', !missing.length, `${missing.length} are not. Record them (vendor/voice/README.md):\n    ${missing.slice(0, 5).map((l) => l.said).join('\n    ')}`);
const wanted = new Set(all.map((l) => l.key));
ok('and nothing that none does', Object.keys(about.lines).every((k) => wanted.has(k)));

// An opening's own file has everything it says but what every lesson does.
const own = Object.entries(packs).filter(([id, lines]) => { const i = about.files.findIndex((f) => f.startsWith(`voice-${id}-`)); return i < 0 || lines.some((l) => !(about.lines[l.key] ?? []).some((n, k) => k % 3 === 0 && n === i)); });
ok('each opening\'s file has all of its own', !own.length, own.map(([id]) => id).join(' '));

let seconds = 0;
const wrong = [];
for (const { key, said } of all) {
  if (!about.lines[key]) continue;
  const [file, at, length] = about.lines[key], sound = files[file]?.subarray(at, at + length);
  // An MP3 begins on a frame: eleven bits set, and layer three.
  if (!sound || sound.length !== length || sound[0] !== 0xff || (sound[1] & 0xe6) !== 0xe2) { wrong.push(`${said} is not a sound`); continue; }
  const rate = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160][sound[2] >> 4];
  const long = (length * 8) / (rate * 1000);
  seconds += long;
  // Said in about the time it takes to say. One cut short, or that ran on, would not be.
  if (long < said.length / 32 || long > 2.5 + said.length / 6) wrong.push(`${said} lasts ${long.toFixed(1)}s`);
}
ok('each is a whole sound, about as long as it should be', !wrong.length, wrong.slice(0, 8).join('\n    '));
ok('an opening\'s own file is small enough to wait for', files.every((f) => f.length < 6e6), Math.max(...files.map((f) => f.length)));
console.log(`${pass} checks, ${fail} failed — ${all.length} sentences, ${Math.round(seconds / 60)} minutes, ${(files.reduce((n, f) => n + f.length, 0) / 1e6).toFixed(1)} MB`);
if (fail) process.exit(1);
