// Sound capture and voice detection for live captions. Needs `python tools/fetch_voice.py` once.
#![cfg(windows)]

use learnrealquick_lib::live::capture::{self, silence_due, to_samples};
use learnrealquick_lib::live::vad::{Segment, Segmenter, RATE};
mod common;
use common::{load_runtime, root, silence, speech};
use std::sync::mpsc;
use std::time::Duration;

fn segmenter() -> Segmenter {
    load_runtime();
    Segmenter::new(&root().join("vendor/silero_vad.onnx")).expect("run: python tools/fetch_voice.py")
}
fn run(audio: &[f32], chunk: usize) -> Vec<Segment> {
    let mut s = segmenter();
    let mut out: Vec<Segment> = audio.chunks(chunk).flat_map(|c| s.push(c)).collect();
    out.extend(s.flush());
    out
}
fn seconds(n: usize) -> f32 {
    n as f32 / RATE as f32
}

#[test]
fn finds_the_sentence_inside_silence() {
    let clip = speech();
    let audio = [silence(2.0), clip.clone(), silence(2.0)].concat();
    let found = run(&audio, 480);
    assert!(!found.is_empty(), "no speech found");
    let start = seconds(found[0].start as usize);
    assert!((1.5..3.0).contains(&start), "speech starts after the two silent seconds, got {start}");
    let spoken: usize = found.iter().map(|s| s.samples.len()).sum();
    assert!(seconds(spoken) > 0.6 * seconds(clip.len()), "most of the sentence is kept");
    assert!(seconds(spoken) < seconds(clip.len()) + 1.0, "the silence around it is not");
}

#[test]
fn silence_and_hiss_are_not_speech() {
    assert!(run(&silence(5.0), 480).is_empty());
    let mut x = 12345u32;
    let hiss: Vec<f32> = (0..5 * RATE).map(|_| { x = x.wrapping_mul(1_103_515_245).wrapping_add(12345); ((x >> 16) as f32 / 32768.0 - 1.0) * 0.05 }).collect();
    assert!(run(&hiss, 480).is_empty());
}

#[test]
fn a_pause_separates_two_sentences() {
    let audio = [speech(), silence(1.5), speech(), silence(1.5)].concat();
    let found = run(&audio, 480);
    let second = seconds(speech().len()) + 1.0;
    assert!(found.len() >= 2);
    assert!(found.iter().any(|s| seconds(s.start as usize) > second), "something starts in the second sentence");
}

#[test]
fn chunk_size_does_not_matter() {
    let audio = [silence(1.0), speech(), silence(1.0)].concat();
    let shape = |c| run(&audio, c).iter().map(|s| (s.start, s.samples.len())).collect::<Vec<_>>();
    let small = shape(160);
    assert_eq!(small, shape(1234));
    assert_eq!(small, shape(audio.len()));
}

#[test]
fn endless_speech_is_cut_so_captions_keep_coming() {
    let audio: Vec<f32> = std::iter::repeat(speech()).take(8).flatten().collect();
    let found = run(&audio, 480);
    assert!(found.len() >= 2);
    assert!(found.iter().all(|s| seconds(s.samples.len()) < 20.0), "no segment runs on forever");
}

#[test]
fn a_missing_model_is_an_error_not_a_crash() {
    assert!(Segmenter::new(&root().join("vendor/nothing.onnx")).is_err());
}

#[test]
fn raw_bytes_become_samples() {
    let bytes: Vec<u8> = [0.5f32, -0.25].iter().flat_map(|v| v.to_le_bytes()).chain([7, 7]).collect();
    let mut queue = bytes.into_iter().collect();
    assert_eq!(to_samples(&mut queue), vec![0.5, -0.25]);
    assert_eq!(queue.len(), 2, "half a sample waits for its other half");
}

#[test]
fn a_quiet_pc_still_moves_the_clock() {
    // system sound capture delivers nothing while nothing plays, yet a sentence has to end
    assert_eq!(silence_due(Duration::from_millis(50)), 0);
    assert_eq!(silence_due(Duration::from_millis(200)), RATE / 5);
    assert_eq!(silence_due(Duration::from_secs(60)), RATE, "never a huge block after sleep");
}

/// Opens the real default output device. Skipped where there is none (CI): `cargo test -- --ignored`.
#[test]
#[ignore = "needs a sound device"]
fn captures_the_default_output() {
    let (tx, rx) = mpsc::channel();
    let capture = capture::start(move |s| {
        let _ = tx.send(s.len());
    }).expect("capture starts");
    std::thread::sleep(Duration::from_secs(2));
    drop(capture);
    let got: usize = rx.try_iter().sum();
    assert!((RATE..=3 * RATE).contains(&got), "about two seconds of audio or silence, got {got} samples");
}
