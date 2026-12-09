//! Keys that work while another program is in front (Ctrl+Alt+Shift plus a letter).

use std::sync::mpsc;
use windows::Win32::UI::Input::KeyboardAndMouse::*;
use windows::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};

/// (letter, what it does)
pub const KEYS: [(char, &str); 4] = [('C', "captions"), ('W', "pause"), ('E', "english"), ('L', "lens")];

/// The media play/pause key, which pauses or resumes whatever player the system is controlling (a browser tab, for one).
pub fn play_pause() {
    let key = |flags| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VK_MEDIA_PLAY_PAUSE, dwFlags: flags, ..Default::default() } },
    };
    unsafe {
        SendInput(&[key(KEYBD_EVENT_FLAGS(0)), key(KEYEVENTF_KEYUP)], std::mem::size_of::<INPUT>() as i32);
    }
}

/// Register the keys and call `on` when one is pressed. Returns the letters another program already holds.
pub fn listen(mut on: impl FnMut(&'static str) + Send + 'static) -> Vec<char> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || unsafe {
        let mut taken = Vec::new();
        for (i, (letter, _)) in KEYS.iter().enumerate() {
            if RegisterHotKey(None, i as i32, MOD_CONTROL | MOD_ALT | MOD_SHIFT | MOD_NOREPEAT, *letter as u32).is_err() {
                taken.push(*letter);
            }
        }
        let _ = tx.send(taken);
        // hot keys arrive as messages on the thread that asked for them
        let mut m = MSG::default();
        while GetMessageW(&mut m, None, 0, 0).0 > 0 {
            if m.message == WM_HOTKEY {
                if let Some((_, what)) = KEYS.get(m.wParam.0) {
                    on(what);
                }
            }
        }
    });
    rx.recv().unwrap_or_default()
}
