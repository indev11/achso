//! The speech and translation models: where they come from, whether they are here, fetching and removing them.
//! Every download is pinned to a SHA-256 and unpacked file by file under names chosen here.

use sha2::{Digest, Sha256};
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

/// Everything captions need on disk, with its exact size.
pub const FILES: [(&str, u64); 7] = [
    ("nemotron/decoder.int8.onnx", 14978075),
    ("nemotron/encoder.int8.onnx", 657601403),
    ("nemotron/joiner.int8.onnx", 9504438),
    ("nemotron/tokens.txt", 131440),
    ("deen/model.deen.intgemm.alphas.bin", 31561787),
    ("deen/lex.50.50.deen.s2t.bin", 4945796),
    ("deen/vocab.deen.spm", 810073),
];
const SPEECH: (&str, &str) = (
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemotron-3.5-asr-streaming-0.6b-560ms-int8-2026-06-11.tar.bz2",
    "c6bf5e0df765f9d5b43bc9e0536d4b4b3e7d40bdf5ecf13e45f134c51c05ae3a",
);
const TRANSLATION: [(&str, &str, &str); 3] = [
    ("model.deen.intgemm.alphas.bin",
     "https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-models/f44b1b1b-9df6-4ece-971e-0e5ce96fae54.bin",
     "3e6f7c2c2425d10824797270b382bee718ff34af2cab9308841c82ca46dc6f20"),
    ("lex.50.50.deen.s2t.bin",
     "https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-models/d0e4efcb-6145-43db-a69e-568904cc2925.bin",
     "113b98460468360cca68c042e1cddf49c4e1931cbb975ed04349c9a3bd607010"),
    ("vocab.deen.spm",
     "https://firefox-settings-attachments.cdn.mozilla.net/main-workspace/translations-models/8ad4d93e-21e6-4862-81d5-c1c3a7d0767b.spm",
     "69f730becafa48e3bb2c244eab66456877c08959a02f2bd5519b5a3088b62f9c"),
];
/// What the first download costs, in bytes.
pub const DOWNLOAD: u64 = 512589419;

/// Files not yet there (or cut short).
pub fn missing(dir: &Path) -> Vec<&'static str> {
    FILES.iter().filter(|(f, size)| fs::metadata(dir.join(f)).map_or(true, |m| m.len() != *size)).map(|(f, _)| *f).collect()
}

/// Download whatever is missing. `progress` gets the bytes fetched so far, out of `DOWNLOAD`.
pub fn download(dir: &Path, progress: &mut dyn FnMut(u64)) -> Result<(), String> {
    let mut before = 0;
    for (name, url, sha) in TRANSLATION {
        let path = dir.join("deen").join(name);
        let size = FILES.iter().find(|(f, _)| f.ends_with(name)).map_or(0, |f| f.1);
        if fs::metadata(&path).map_or(true, |m| m.len() != size) {
            fetch(url, &path, sha, &mut |n| progress(before + n))?;
        }
        before += size;
    }
    if missing(dir).iter().any(|f| f.starts_with("nemotron/")) {
        let archive = dir.join("speech.tar.bz2");
        fetch(SPEECH.0, &archive, SPEECH.1, &mut |n| progress(before + n))?;
        let wanted: Vec<&str> = FILES.iter().filter_map(|(f, _)| f.strip_prefix("nemotron/")).collect();
        unpack(&archive, &dir.join("nemotron"), &wanted)?;
        fs::remove_file(&archive).map_err(text)?;
    }
    progress(DOWNLOAD);
    Ok(())
}

/// Remove the models again. Only our own folders.
pub fn delete(dir: &Path) -> Result<(), String> {
    for sub in ["nemotron", "deen"] {
        if dir.join(sub).exists() {
            fs::remove_dir_all(dir.join(sub)).map_err(text)?;
        }
    }
    let _ = fs::remove_file(dir.join("speech.tar.bz2"));
    let _ = fs::remove_file(dir.join("speech.tar.bz2.part"));
    Ok(())
}

fn text(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn part_of(path: &Path) -> PathBuf {
    let mut p = path.as_os_str().to_owned();
    p.push(".part");
    p.into()
}

/// One file: carry on from a half download, check it, only then give it its name.
pub fn fetch(url: &str, path: &Path, sha256: &str, progress: &mut dyn FnMut(u64)) -> Result<(), String> {
    fs::create_dir_all(path.parent().ok_or("no folder")?).map_err(text)?;
    let part = part_of(path);
    let have = fs::metadata(&part).map_or(0, |m| m.len());
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(30)).timeout_read(Duration::from_secs(60)).build();
    let mut request = agent.get(url).set("User-Agent", "lrq-app");
    if have > 0 {
        request = request.set("Range", &format!("bytes={have}-"));
    }
    match request.call() {
        Ok(reply) => {
            let resumed = reply.status() == 206;
            let mut file = OpenOptions::new().create(true).write(true).append(resumed).truncate(!resumed).open(&part).map_err(text)?;
            let mut total = if resumed { have } else { 0 };
            let mut from = reply.into_reader();
            let mut block = vec![0; 1 << 17];
            loop {
                let n = from.read(&mut block).map_err(text)?;
                if n == 0 {
                    break;
                }
                file.write_all(&block[..n]).map_err(text)?;
                total += n as u64;
                progress(total);
            }
        }
        // "nothing left to send": the half download was already whole; the check below decides
        Err(ureq::Error::Status(416, _)) => {}
        Err(e) => return Err(format!("download failed: {e}")),
    }
    let mut hash = Sha256::new();
    std::io::copy(&mut File::open(&part).map_err(text)?, &mut hash).map_err(text)?;
    let got: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if got != sha256 {
        fs::remove_file(&part).map_err(text)?;
        return Err("the downloaded file failed its checksum and was removed".into());
    }
    fs::rename(&part, path).map_err(text)
}

/// Take the `wanted` file names out of a .tar.bz2 into `out`. Paths inside the archive are ignored.
pub fn unpack(archive: &Path, out: &Path, wanted: &[&str]) -> Result<(), String> {
    fs::create_dir_all(out).map_err(text)?;
    let mut left: Vec<&str> = wanted.to_vec();
    let mut tar = tar::Archive::new(bzip2::read::BzDecoder::new(File::open(archive).map_err(text)?));
    for entry in tar.entries().map_err(text)? {
        let mut entry = entry.map_err(text)?;
        let path = entry.path().map_err(text)?.into_owned();
        if !entry.header().entry_type().is_file() || path.components().count() > 2 {
            continue;
        }
        let Some(i) = left.iter().position(|w| path.file_name().is_some_and(|n| n == *w)) else { continue };
        let name = left.swap_remove(i);
        std::io::copy(&mut entry, &mut File::create(out.join(name)).map_err(text)?).map_err(text)?;
    }
    if left.is_empty() { Ok(()) } else { Err(format!("the archive lacks {}", left.join(", "))) }
}
