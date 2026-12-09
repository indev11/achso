//! German speech to caption text (Nemotron streaming on the processor). The recogniser only runs while someone speaks.

use super::captions::{Caption, Splitter};
use super::vad::{Segmenter, RATE};
use sherpa_onnx::{OnlineRecognizer, OnlineRecognizerConfig, OnlineStream};
use std::collections::VecDeque;
use std::path::Path;

const WINDOW: usize = 512;
const BEFORE: usize = RATE * 8 / 10; // voice detection notices speech a little late
const AFTER: usize = RATE * 8 / 10; // the recogniser looks ahead; silence pushes the last words out

pub struct Captioner {
    vad: Segmenter,
    recognizer: OnlineRecognizer,
    stream: Option<OnlineStream>,
    before: VecDeque<f32>,
    split: Splitter,
    shown: String,
}

impl Captioner {
    pub fn new(model: &Path, vad_model: &Path) -> Result<Self, String> {
        let file = |name: &str| {
            let p = model.join(name);
            if p.is_file() { Ok(Some(p.to_string_lossy().into_owned())) } else { Err(format!("speech model file missing: {}", p.display())) }
        };
        let mut config = OnlineRecognizerConfig::default();
        config.model_config.transducer.encoder = file("encoder.int8.onnx")?;
        config.model_config.transducer.decoder = file("decoder.int8.onnx")?;
        config.model_config.transducer.joiner = file("joiner.int8.onnx")?;
        config.model_config.tokens = file("tokens.txt")?;
        config.model_config.num_threads = 4;
        let vad = Segmenter::new(vad_model)?;
        let recognizer = OnlineRecognizer::create(&config).ok_or("the speech model could not be loaded")?;
        Ok(Self { vad, recognizer, stream: None, before: VecDeque::new(), split: Splitter::default(), shown: String::new() })
    }

    /// Feed system sound, get back captions that are new or have grown.
    pub fn push(&mut self, samples: &[f32]) -> Vec<Caption> {
        let mut out = Vec::new();
        for window in samples.chunks(WINDOW) {
            self.vad.push(window); // only `speaking` matters here; the segments themselves are not used
            let speaking = self.vad.speaking();
            if let Some(stream) = &self.stream {
                stream.accept_waveform(RATE as i32, window);
            } else {
                self.before.extend(window);
                let extra = self.before.len().saturating_sub(BEFORE);
                self.before.drain(..extra);
                if speaking {
                    let stream = self.recognizer.create_stream();
                    stream.set_option("language", "de");
                    stream.accept_waveform(RATE as i32, self.before.make_contiguous());
                    self.before.clear();
                    self.stream = Some(stream);
                }
            }
            if !speaking {
                self.end(&mut out);
            } else if let Some(text) = self.decode() {
                self.say(&text, false, &mut out);
            }
        }
        out
    }

    /// Speech is over (or capture stops): finish the open caption.
    pub fn end(&mut self, out: &mut Vec<Caption>) {
        let Some(stream) = &self.stream else { return };
        stream.accept_waveform(RATE as i32, &[0.0; AFTER]);
        stream.input_finished();
        let text = self.decode().unwrap_or_else(|| self.text());
        self.say(&text, true, out);
        self.stream = None;
        self.shown.clear();
    }

    fn decode(&mut self) -> Option<String> {
        let stream = self.stream.as_ref()?;
        let mut worked = false;
        while self.recognizer.is_ready(stream) {
            self.recognizer.decode(stream);
            worked = true;
        }
        worked.then(|| self.text())
    }

    fn text(&self) -> String {
        self.stream.as_ref().and_then(|s| self.recognizer.get_result(s)).map(|r| r.text).unwrap_or_default()
    }

    fn say(&mut self, text: &str, last: bool, out: &mut Vec<Caption>) {
        for c in self.split.feed(text, last) {
            if !c.done {
                if c.text == self.shown {
                    continue;
                }
                self.shown.clone_from(&c.text);
            }
            out.push(c);
        }
    }
}
