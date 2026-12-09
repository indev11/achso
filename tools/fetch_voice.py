"""Fetch what the live captions need at build time (speech runtime, voice detection model, translator), checked
against pinned SHA-256 sums. Speech and translation models are not here: the app downloads those itself.

Run once before building the Windows app:  python tools/fetch_voice.py
"""
import hashlib, sys, tarfile, urllib.request
from pathlib import Path

VENDOR = Path(__file__).resolve().parent.parent / 'src-tauri' / 'vendor'
REL = 'https://github.com/k2-fsa/sherpa-onnx/releases/download'
RUNTIME = 'sherpa-onnx-v2.0.3-win-x64-shared-MT-Release-lib'          # keep the version equal to the crate in Cargo.toml
FILES = {
    f'{RUNTIME}.tar.bz2': (f'{REL}/v2.0.3/{RUNTIME}.tar.bz2', '61a0b0371b54554c65068f994c83de482e78928fa9d0b7dfb7c35a451595e7fb'),
    'silero_vad.onnx': (f'{REL}/asr-models/silero_vad.onnx', '9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6'),
}

TRANSLATOR = 'browsermt-bergamot-translator-0.4.9.tgz'                  # MPL-2.0, runs in the app's web view
FILES[TRANSLATOR] = ('https://registry.npmjs.org/@browsermt/bergamot-translator/-/bergamot-translator-0.4.9.tgz',
                     '9011be93222d839d7448ffdf00549d53ce8f541fd782ffc79779d1756397c41f')
WEB = VENDOR.parent.parent / 'public' / 'bergamot'

def sha256(p):
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()

def fetch(name, url, want):
    p = VENDOR / name
    if p.exists() and sha256(p) == want:
        return p
    part = p.with_name(p.name + '.part')
    req = urllib.request.Request(url, headers={'User-Agent': 'lrq-build/1.0'})
    with urllib.request.urlopen(req, timeout=120) as r, open(part, 'wb') as f:
        for b in iter(lambda: r.read(1 << 20), b''):
            f.write(b)
    got = sha256(part)
    if got != want:
        part.unlink()
        sys.exit(f'CHECKSUM MISMATCH {name}: got {got}, expected {want}')
    part.replace(p)
    return p

def main():
    VENDOR.mkdir(exist_ok=True)
    got = {name: fetch(name, *spec) for name, spec in FILES.items()}
    out = VENDOR / 'sherpa' / 'lib'
    out.mkdir(parents=True, exist_ok=True)
    with tarfile.open(got[f'{RUNTIME}.tar.bz2']) as tar:
        # only the library files, flattened: nothing in the archive chooses where it lands
        for m in tar.getmembers():
            n = Path(m.name).name
            if m.isfile() and Path(m.name).parent.name == 'lib' and n.endswith(('.dll', '.lib')):
                (out / n).write_bytes(tar.extractfile(m).read())
    with tarfile.open(got[TRANSLATOR]) as tar:
        for name in ('translator.js', 'worker/translator-worker.js', 'worker/bergamot-translator-worker.js', 'worker/bergamot-translator-worker.wasm'):
            (WEB / name).parent.mkdir(parents=True, exist_ok=True)
            (WEB / name).write_bytes(tar.extractfile(f'package/{name}').read())
    for p in sorted(out.iterdir()):
        print(f'{p.stat().st_size / 1048576:7.1f} MB  {p.name}')
    print('ok')

if __name__ == '__main__':
    main()
