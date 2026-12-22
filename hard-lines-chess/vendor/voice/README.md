# The lessons' voice

`voice-*.bin` are the sentences the lessons say, recorded once and played by
`src/speak.js`: MP3s end to end, a file to an opening, one for the course, and
one (`always`) that every lesson shares. `voice.json` says which file each
sentence is in, where it starts and how long it is — in each of them, where two
openings say the same. Each file is named for
what is in it.

They were made by `tools/record-voice.py` with
[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open speech model
released under the Apache License 2.0, in its voice `bf_emma`. It is a made
voice and not a recording of a person. The model itself is not part of the app.

After changing the words of a lesson, record it again:

    node tools/voice-lines.mjs > lines.json
    python3 tools/record-voice.py lines.json model.onnx voices.bin recorded/
    python3 build.py

Only what changed is recorded. `tests/voice.test.mjs` fails until it has been.
