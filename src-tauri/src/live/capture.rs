//! What the PC is playing, as 16 kHz mono samples (WASAPI loopback). Nothing is written to disk.

use super::vad::RATE;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};
use wasapi::{initialize_mta, DeviceEnumerator, Direction, SampleType, StreamMode, WaveFormat};

const POLL: Duration = Duration::from_millis(20);
const QUIET: Duration = Duration::from_millis(100);
type Res<T> = Result<T, Box<dyn std::error::Error>>;

/// Capture runs until this is dropped.
pub struct Capture {
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl Drop for Capture {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(t) = self.thread.take() {
            let _ = t.join();
        }
    }
}

/// Start listening to the default output device. `on_audio` is called on the capture thread.
/// If the device goes away (headphones unplugged) it keeps trying the new default.
// ponytail: switching the default while the old device stays plugged in is not noticed; restart captions.
pub fn start(mut on_audio: impl FnMut(Vec<f32>) + Send + 'static) -> Result<Capture, String> {
    let stop = Arc::new(AtomicBool::new(false));
    let (ready_tx, ready_rx) = mpsc::channel::<Result<(), String>>();
    let flag = stop.clone();
    let thread = thread::Builder::new()
        .name("sound-capture".into())
        .spawn(move || {
            if let Err(e) = initialize_mta().ok() {
                let _ = ready_tx.send(Err(e.to_string()));
                return;
            }
            let mut ready = Some(ready_tx);
            while !flag.load(Ordering::Relaxed) {
                if let Err(e) = listen(&flag, &mut ready, &mut on_audio) {
                    // the first failure goes back to the caller, later ones are retried
                    if let Some(tx) = ready.take() {
                        let _ = tx.send(Err(e.to_string()));
                        return;
                    }
                    on_audio(vec![0.0; RATE]); // one second of silence ends any half sentence
                    thread::sleep(Duration::from_secs(1));
                }
            }
        })
        .map_err(|e| e.to_string())?;
    let capture = Capture { stop, thread: Some(thread) };
    ready_rx.recv().map_err(|_| "sound capture stopped unexpectedly".to_string())??;
    Ok(capture)
}

fn listen(stop: &AtomicBool, ready: &mut Option<mpsc::Sender<Result<(), String>>>, on_audio: &mut impl FnMut(Vec<f32>)) -> Res<()> {
    let device = DeviceEnumerator::new()?.get_default_device(Direction::Render)?;
    let mut client = device.get_iaudioclient()?;
    // Windows converts whatever the device plays into the format the speech engine wants
    let format = WaveFormat::new(32, 32, SampleType::Float, RATE, 1, None);
    let mode = StreamMode::PollingShared { autoconvert: true, buffer_duration_hns: 2_000_000 };
    client.initialize_client(&format, Direction::Capture, mode, None)?; // capture on an output device = loopback
    let reader = client.get_audiocaptureclient()?;
    client.start_stream()?;
    if let Some(tx) = ready.take() {
        let _ = tx.send(Ok(()));
    }

    let mut bytes = VecDeque::new();
    let mut heard = Instant::now();
    while !stop.load(Ordering::Relaxed) {
        while reader.get_next_packet_size()?.unwrap_or(0) > 0 {
            reader.read_from_device_to_deque(&mut bytes)?;
        }
        let samples = to_samples(&mut bytes);
        if !samples.is_empty() {
            heard = Instant::now();
            on_audio(samples);
        } else {
            let n = silence_due(heard.elapsed());
            if n > 0 {
                heard = Instant::now();
                on_audio(vec![0.0; n]);
            }
        }
        thread::sleep(POLL);
    }
    client.stop_stream()?;
    Ok(())
}

/// Whole 32-bit float samples out of the byte queue; a split sample stays for next time.
pub fn to_samples(bytes: &mut VecDeque<u8>) -> Vec<f32> {
    let whole = bytes.len() / 4 * 4;
    let raw: Vec<u8> = bytes.drain(..whole).collect();
    raw.chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect()
}

/// Loopback delivers nothing while nothing plays. After a short gap, this many samples of silence stand in.
pub fn silence_due(idle: Duration) -> usize {
    if idle < QUIET {
        return 0;
    }
    (idle.min(Duration::from_secs(1)).as_millis() as usize) * RATE / 1000
}
