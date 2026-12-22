"""Records what the lessons say, and packs it for the app.

    node tools/voice-lines.mjs > lines.json
    python3 tools/record-voice.py lines.json model.onnx voices.bin recorded/

THE VOICE IS KOKORO'S "EMMA", an open model (hexgrad/Kokoro-82M, Apache 2.0),
run here and not by the app: what ships is only sound. It needs kokoro-onnx,
soundfile and ffmpeg. `recorded/` keeps every sentence as a file of its own, so
that after a lesson is reworded only what changed is said again. All of them
take about an hour on four cores.

Written to vendor/voice: a file for each opening, one for the course and one
that every lesson shares, each named for what is in it so that a phone keeps
what it has already fetched; and voice.json, which says where each sentence is.
"""
import hashlib, json, os, re, subprocess, sys
from multiprocessing import Pool

LINES, MODEL, VOICES, KEPT = sys.argv[1:5]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'vendor', 'voice')
VOICE, LANG, RATE = 'bf_emma', 'en-gb', os.environ.get('RATE', '24k')
# Names it would read as they are spelt.
SAID_AS = {'Ruy Lopez': 'Roy Lopez', 'en passant': 'on passon', 'En passant': 'On passon', 'fianchetto': 'fianketto', 'Colle': 'Colley', 'Winawer': 'Vinaver'}


def begin():
    global kokoro, sf
    import onnxruntime as ort, soundfile as sf
    from kokoro_onnx import Kokoro
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    kokoro = Kokoro.from_session(ort.InferenceSession(MODEL, options, providers=['CPUExecutionProvider']), VOICES)


def record(line):
    path = os.path.join(KEPT, line['key'] + '.flac')
    if os.path.exists(path): return
    said = line['said']
    for name, sound in SAID_AS.items(): said = re.sub(rf'\b{name}\b', sound, said)
    sound, rate = kokoro.create(said, voice=VOICE, speed=1.0, lang=LANG)
    sf.write(path + '.part', sound, rate, format='FLAC')
    os.replace(path + '.part', path)


def shrink(key):
    """As it ships: small enough for a phone, and played by every browser."""
    return key, subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', os.path.join(KEPT, key + '.flac'), '-af', 'volume=1.5,alimiter=limit=0.95', '-c:a', 'libmp3lame', '-b:a', RATE, '-ac', '1',
                                '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0', '-f', 'mp3', '-'], check=True, stdout=subprocess.PIPE).stdout


if __name__ == '__main__':
    packs = json.load(open(LINES))
    os.makedirs(KEPT, exist_ok=True)
    # Shared ones first, then by opening, so that what is done is useful as it goes.
    every = {l['key']: l for lines in packs.values() for l in lines}
    todo = [l for l in every.values() if not os.path.exists(os.path.join(KEPT, l['key'] + '.flac'))]
    print(len(todo), 'to record', flush=True)
    if todo:
        with Pool(4, begin) as pool:
            for n, _ in enumerate(pool.imap_unordered(record, todo), 1):
                if n % 200 == 0: print(n, flush=True)
    with Pool(4) as pool: small = dict(pool.imap_unordered(shrink, list(every)))
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if re.fullmatch(r'voice-.*\.bin|voice\.json', f): os.remove(os.path.join(OUT, f))
    about = {'format': 1, 'voice': 'Kokoro-82M, bf_emma', 'files': [], 'lines': {}}
    for pack, lines in packs.items():
        whole = b''
        for l in lines:
            sound = small[l['key']]
            # A sentence two openings say is in both their files, and is listed at each.
            about['lines'].setdefault(l['key'], []).extend([len(about['files']), len(whole), len(sound)])
            whole += sound
        name = f"voice-{pack}-{hashlib.sha256(whole).hexdigest()[:8]}.bin"
        about['files'].append(name)
        open(os.path.join(OUT, name), 'wb').write(whole)
    json.dump(about, open(os.path.join(OUT, 'voice.json'), 'w'), separators=(',', ':'))
    print(len(about['lines']), 'sentences in', len(about['files']), 'files')
