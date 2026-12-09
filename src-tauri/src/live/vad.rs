//! Voice detection: cuts a 16 kHz mono stream into stretches of speech (Silero VAD).

use sherpa_onnx::{SileroVadModelConfig, VadModelConfig, VoiceActivityDetector};
use std::path::Path;

/// Samples per second everywhere in the caption pipeline.
pub const RATE: usize = 16_000;
const WINDOW: usize = 512;

/// A stretch of speech. `start` counts samples from the beginning of the stream.
pub struct Segment {
    pub start: u64,
    pub samples: Vec<f32>,
}

pub struct Segmenter {
    vad: VoiceActivityDetector,
}

impl Segmenter {
    pub fn new(model: &Path) -> Result<Self, String> {
        // the C library is unkind to a bad path, so look first
        if !model.is_file() {
            return Err(format!("voice detection model not found: {}", model.display()));
        }
        let config = VadModelConfig {
            silero_vad: SileroVadModelConfig {
                model: Some(model.to_string_lossy().into_owned()),
                threshold: 0.5,
                min_silence_duration: 0.4, // a breath ends the caption
                min_speech_duration: 0.25, // shorter is a click or a cough
                window_size: WINDOW as i32,
                max_speech_duration: 12.0, // someone who never pauses still gets captions
            },
            sample_rate: RATE as i32,
            num_threads: 1,
            ..Default::default()
        };
        let vad = VoiceActivityDetector::create(&config, 30.0).ok_or("voice detection could not start")?;
        Ok(Self { vad })
    }

    /// Feed any amount of audio, get back the stretches of speech that have ended.
    pub fn push(&mut self, samples: &[f32]) -> Vec<Segment> {
        let mut done = Vec::new();
        // window by window, so one big block cannot overrun the detector's buffer
        for part in samples.chunks(WINDOW) {
            self.vad.accept_waveform(part);
            self.take(&mut done);
        }
        done
    }

    /// The stream is over: hand out whatever is still being spoken.
    pub fn flush(&mut self) -> Vec<Segment> {
        self.vad.flush();
        let mut done = Vec::new();
        self.take(&mut done);
        done
    }

    /// Is somebody talking right now?
    pub fn speaking(&self) -> bool {
        self.vad.detected()
    }

    fn take(&mut self, out: &mut Vec<Segment>) {
        while let Some(s) = self.vad.front() {
            out.push(Segment { start: s.start().max(0) as u64, samples: s.samples().to_vec() });
            drop(s);
            self.vad.pop();
        }
    }
}
