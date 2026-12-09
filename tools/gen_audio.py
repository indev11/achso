"""Pre-generate audio -> public/audio/de/<hash>.mp3 and public/audio/en/<hash>.mp3
  python gen_audio.py de-piper <voice.onnx>                          # Piper German (pip install piper-tts)
  python gen_audio.py de-chatterbox [reference.wav]                  # Chatterbox multilingual (needs py3.11 + CUDA torch + chatterbox-tts)
  python gen_audio.py en-kokoro <kokoro-v1.0.onnx> <voices.bin> [voice=af_heart]   # Kokoro English (pip install kokoro-onnx soundfile)
Needs ffmpeg on PATH. Re-run safe: skips files that already exist.
"""
import re, sys, subprocess, tempfile, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data"

def fnv(s):  # must match hash() in src/lib/data.ts
    h = 0x811c9dc5
    for b in s.encode("utf-8"):
        h = ((h ^ b) * 0x01000193) & 0xFFFFFFFF
    return format(h, "08x")

def clean_de(s):  # must match spokenDe() in data.ts
    s = re.sub(r"\s*\.{3}\s*", " ", s); s = re.sub(r"\s+", " ", s); s = re.sub(r" ([,.?!])", r"\1", s)
    return s.strip()

def clean_en(s):  # must match spokenEn() in data.ts
    return re.sub(r"\s+", " ", s.replace(";", ",")).strip()

def entries():
    for f in sorted(DATA.glob("*.txt")):
        is_word = f.name.startswith(("words-", "adverbs-")); is_verb = f.name.startswith("verbs-")
        for ln in f.read_text(encoding="utf-8").strip().splitlines():
            parts = ln.split("|")
            if len(parts) < 2: continue
            de = parts[0].split(",")[0] if is_word else parts[0]
            if is_verb:   # three separate clips: infinitive, Praeteritum, Perfekt (must match spokenForms())
                yield clean_de(parts[0].strip()), clean_en(parts[1].strip())
                yield clean_de(parts[2].strip()), ""
                yield clean_de(parts[3].strip()), ""
                continue
            yield clean_de(de.strip()), clean_en(parts[1].strip())
    for f in sorted((DATA / "stories").glob("*.txt")):      # reader stories: "German || English", # = header
        for ln in f.read_text(encoding="utf-8").splitlines():
            if "||" in ln and not ln.startswith("#"):
                de, en = ln.split("||")
                yield clean_de(de.strip()), clean_en(en.strip())

pairs = list(entries())
mode = sys.argv[1]
lang = "de" if mode.startswith("de") else "en"
texts = sorted({d for d, _ in pairs} if lang == "de" else {e for _, e in pairs if e})

if mode == "de-piper":
    from piper import PiperVoice
    voice = PiperVoice.load(sys.argv[2])
    def synth(t, wav):
        with wave.open(str(wav), "wb") as w: voice.synthesize_wav(t, w)
        return None
elif mode == "de-chatterbox":
    import torch, torchaudio as ta
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    model = ChatterboxMultilingualTTS.from_pretrained(device="cuda")
    ref = sys.argv[2] if len(sys.argv) > 2 else None
    def synth(t, wav):
        # Chatterbox sometimes rambles on very short inputs: re-roll until the length is plausible
        limit = 1.8 + 0.55 * len(t.split())
        for _ in range(5):
            w = model.generate(t, language_id="de", audio_prompt_path=ref)
            dur = w.shape[-1] / model.sr
            if dur <= limit: break
        ta.save(str(wav), w.cpu(), model.sr)
else:
    import soundfile as sf
    from kokoro_onnx import Kokoro
    k = Kokoro(sys.argv[2], sys.argv[3]); vname = sys.argv[4] if len(sys.argv) > 4 else "af_heart"
    def synth(t, wav):
        samples, sr = k.create(t, voice=vname, speed=0.95, lang="en-us"); sf.write(str(wav), samples, sr)

out = ROOT / "public" / "audio" / lang; out.mkdir(parents=True, exist_ok=True)
todo = [t for t in texts if not (out / f"{fnv(t)}.mp3").exists()]
print(len(texts), "texts,", len(todo), "to generate", flush=True)
wav = Path(tempfile.mkdtemp()) / "x.wav"
for i, t in enumerate(todo, 1):
    synth(t, wav)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-b:a", "48k", str(out / f"{fnv(t)}.mp3")], check=True)
    if i % 100 == 0: print(i, "/", len(todo), flush=True)
if "--prune" in sys.argv:   # remove clips no card uses any more
    keep = {fnv(t) for t in texts}
    gone = [f for f in out.glob("*.mp3") if f.stem not in keep]
    for f in gone: f.unlink()
    print("pruned", len(gone))
print("done")
