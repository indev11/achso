// The in-app model download: checked, resumable, and only the files we expect.
#![cfg(windows)]

mod common;
use learnrealquick_lib::live::models::{self, fetch, unpack};
use sha2::{Digest, Sha256};
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::path::PathBuf;

fn temp(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("lrq-test-{}-{name}", std::process::id()));
    let _ = std::fs::remove_dir_all(&d);
    std::fs::create_dir_all(&d).unwrap();
    d
}
fn sha(b: &[u8]) -> String {
    Sha256::digest(b).iter().map(|x| format!("{x:02x}")).collect()
}
/// A one-file web server that understands "Range: bytes=N-".
fn serve(body: Vec<u8>, requests: usize) -> String {
    let l = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/file", l.local_addr().unwrap());
    std::thread::spawn(move || {
        for s in l.incoming().take(requests) {
            let mut s = s.unwrap();
            let mut from = 0;
            for line in BufReader::new(s.try_clone().unwrap()).lines().map(|l| l.unwrap()).take_while(|l| !l.is_empty()) {
                if let Some(r) = line.to_ascii_lowercase().strip_prefix("range: bytes=") {
                    from = r.trim_end_matches('-').parse().unwrap();
                }
            }
            let part = &body[from..];
            let status = if from > 0 { "206 Partial Content" } else { "200 OK" };
            let _ = write!(s, "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", part.len());
            let _ = s.write_all(part);
        }
    });
    url
}

#[test]
fn a_download_is_checked_and_lands_under_its_name() {
    let (dir, body) = (temp("whole"), vec![7u8; 300_000]);
    let mut seen = 0;
    fetch(&serve(body.clone(), 1), &dir.join("m.bin"), &sha(&body), &mut |n| seen = n).unwrap();
    assert_eq!(std::fs::read(dir.join("m.bin")).unwrap(), body);
    assert_eq!(seen, body.len() as u64);
}

#[test]
fn an_interrupted_download_carries_on_where_it_stopped() {
    let (dir, body) = (temp("resume"), (0..200_000u32).map(|i| i as u8).collect::<Vec<_>>());
    std::fs::write(dir.join("m.bin.part"), &body[..50_000]).unwrap();
    fetch(&serve(body.clone(), 1), &dir.join("m.bin"), &sha(&body), &mut |_| {}).unwrap();
    assert_eq!(std::fs::read(dir.join("m.bin")).unwrap(), body);
}

#[test]
fn a_wrong_file_is_thrown_away() {
    let dir = temp("wrong");
    let e = fetch(&serve(b"not the model".to_vec(), 1), &dir.join("m.bin"), &sha(b"the model"), &mut |_| {}).unwrap_err();
    assert!(e.contains("checksum"), "{e}");
    assert!(!dir.join("m.bin").exists() && !dir.join("m.bin.part").exists());
}

#[test]
fn only_the_wanted_files_leave_the_archive_and_none_can_escape() {
    let dir = temp("unpack");
    let mut tar = tar::Builder::new(bzip2::write::BzEncoder::new(Vec::new(), bzip2::Compression::fast()));
    for (name, data) in [("model-x/tokens.txt", "a"), ("model-x/test_wavs/de.wav", "b"), ("model-x/README.md", "c")] {
        let mut h = tar::Header::new_gnu();
        h.set_size(data.len() as u64);
        h.set_mode(0o644);
        h.set_cksum();
        tar.append_data(&mut h, name, data.as_bytes()).unwrap();
    }
    let packed = tar.into_inner().unwrap().finish().unwrap();
    std::fs::write(dir.join("a.tar.bz2"), packed).unwrap();
    let out = dir.join("out");
    unpack(&dir.join("a.tar.bz2"), &out, &["tokens.txt"]).unwrap();
    assert_eq!(std::fs::read_to_string(out.join("tokens.txt")).unwrap(), "a");
    assert_eq!(std::fs::read_dir(&out).unwrap().count(), 1);
    assert!(unpack(&dir.join("a.tar.bz2"), &out, &["encoder.int8.onnx"]).is_err(), "a missing file is an error");
}

#[test]
fn missing_files_are_named_until_everything_is_there() {
    let dir = temp("missing");
    assert_eq!(models::missing(&dir).len(), models::FILES.len());
    // the real models on this PC count as complete
    let real = common::root().join("vendor/models");
    if real.join("nemotron/encoder.int8.onnx").exists() {
        assert!(models::missing(&real).is_empty(), "{:?}", models::missing(&real));
    }
}
