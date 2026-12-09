#![allow(dead_code)] // each test file uses its own part of this
use learnrealquick_lib::live::vad::RATE;
use std::path::PathBuf;

pub fn root() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

/// Load the speech runtime from vendor/ by full path before first use (see build.rs).
pub fn load_runtime() {
    #[link(name = "kernel32")]
    extern "system" {
        fn LoadLibraryExW(name: *const u16, file: *const u8, flags: u32) -> *const u8;
    }
    const SEARCH_BESIDE_THE_DLL: u32 = 0x0000_0008;
    let dll = root().join("vendor/sherpa/lib/sherpa-onnx-c-api.dll");
    let wide: Vec<u16> = dll.to_string_lossy().replace('/', "\\").encode_utf16().chain([0]).collect();
    let handle = unsafe { LoadLibraryExW(wide.as_ptr(), std::ptr::null(), SEARCH_BESIDE_THE_DLL) };
    assert!(!handle.is_null(), "run: python tools/fetch_voice.py");
}

/// The test clip as 16 kHz mono samples (a plain 16-bit WAV).
pub fn speech() -> Vec<f32> {
    let b = std::fs::read(root().join("tests/fixtures/speech_de.wav")).unwrap();
    let data = b.windows(4).position(|w| w == b"data").unwrap() + 8;
    b[data..].chunks_exact(2).map(|s| i16::from_le_bytes([s[0], s[1]]) as f32 / 32768.0).collect()
}

pub fn silence(seconds: f32) -> Vec<f32> {
    vec![0.0; (seconds * RATE as f32) as usize]
}
