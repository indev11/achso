// German speech to caption text. The recogniser tests need the 650 MB model in vendor/models/nemotron:
// `cargo test --test speech -- --include-ignored`
#![cfg(windows)]

mod common;
use common::{load_runtime, root, silence, speech};
use learnrealquick_lib::live::captions::{Caption, Splitter};
use learnrealquick_lib::live::speech::Captioner;
use learnrealquick_lib::live::vad::RATE;

fn done(c: &[Caption]) -> Vec<&str> {
    c.iter().filter(|c| c.done).map(|c| c.text.as_str()).collect()
}
fn open(text: &str) -> Caption {
    Caption { text: text.into(), done: false }
}

#[test]
fn a_sentence_is_finished_once_the_next_one_begins() {
    let mut s = Splitter::default();
    assert_eq!(s.feed("Das ist gut", false), vec![open("Das ist gut")]);
    assert_eq!(s.feed("Das ist gut.", false), vec![open("Das ist gut.")]);
    let out = s.feed("Das ist gut. Wir ge", false);
    assert_eq!(done(&out), ["Das ist gut."]);
    assert_eq!(out.last(), Some(&open("Wir ge")));
    let out = s.feed("Das ist gut. Wir gehen jetzt", true);
    assert_eq!(done(&out), ["Wir gehen jetzt"]);
    assert_eq!(out.len(), 1);
}

#[test]
fn german_abbreviations_and_dates_do_not_end_a_sentence() {
    for text in ["Obst, z. B. Äpfel", "Das ist d. h. Montag", "Wir sehen Dr. Weber", "Er kommt am 3. Mai", "Autos, Busse usw. Alles", "Das kostet ca. Zehn Euro"] {
        assert_eq!(done(&Splitter::default().feed(text, false)), Vec::<&str>::new(), "{text}");
    }
    assert_eq!(done(&Splitter::default().feed("Wirklich? Ja! Gut… Dann los", false)), ["Wirklich?", "Ja!", "Gut…"]);
}

#[test]
fn talk_without_full_stops_is_still_cut_into_readable_pieces() {
    let long = "und dann sind wir noch weiter gefahren, weil das Wetter so schön war und niemand nach Hause wollte ".repeat(3);
    let out = Splitter::default().feed(&long, false);
    assert!(done(&out).len() >= 2);
    assert!(out.iter().all(|c| c.text.chars().count() <= 140), "{out:?}");
    assert!(done(&out)[0].ends_with(','), "a comma is the nicer place to cut: {}", done(&out)[0]);
}

#[test]
fn nothing_is_said_twice_and_empty_text_says_nothing() {
    let mut s = Splitter::default();
    assert!(s.feed("", false).is_empty());
    assert_eq!(done(&s.feed("Hallo. Wie", false)), ["Hallo."]);
    assert_eq!(done(&s.feed("Hallo. Wie geht es? Gut", false)), ["Wie geht es?"]);
    assert_eq!(done(&s.feed("Hallo. Wie geht es? Gut", true)), ["Gut"]);
    assert!(s.feed("", true).is_empty());
}

fn captioner() -> Captioner {
    load_runtime();
    Captioner::new(&root().join("vendor/models/nemotron"), &root().join("vendor/silero_vad.onnx")).expect("speech model in vendor/models/nemotron")
}
/// Every caption, with the number of samples that had been heard when it appeared.
fn hear(c: &mut Captioner, audio: &[f32]) -> Vec<(usize, Caption)> {
    let mut out = Vec::new();
    for (i, chunk) in audio.chunks(RATE / 10).enumerate() {
        out.extend(c.push(chunk).into_iter().map(|x| ((i + 1) * RATE / 10, x)));
    }
    out
}

#[test]
#[ignore = "needs the speech model"]
fn german_speech_becomes_a_caption_soon_and_completely() {
    let mut c = captioner();
    let out = hear(&mut c, &[silence(2.0), speech(), silence(2.0)].concat());
    let first = out.first().expect("something is shown").0;
    assert!(first <= 4 * RATE, "first words within two seconds of speech, got {:.1} s", first as f32 / RATE as f32 - 2.0);
    assert!(!out[0].1.done, "words appear while the sentence is still being spoken");
    let said: Vec<Caption> = out.into_iter().map(|x| x.1).collect();
    let text = done(&said).join(" ");
    assert!(text.contains("ersten Fälle der Krankheit"), "{text}");
    assert!(text.contains("Juli gemeldet"), "the last words are not cut off: {text}");
}

#[test]
#[ignore = "needs the speech model"]
fn two_sentences_stay_apart_and_silence_stays_silent() {
    let mut c = captioner();
    assert!(hear(&mut c, &silence(5.0)).is_empty());
    let out: Vec<Caption> = hear(&mut c, &[speech(), silence(1.5), speech(), silence(1.5)].concat()).into_iter().map(|x| x.1).collect();
    let text = done(&out).join(" | ");
    assert_eq!(text.matches("Krankheit").count(), 2, "{text}");
    assert!(done(&out).len() >= 2, "{text}");
}
