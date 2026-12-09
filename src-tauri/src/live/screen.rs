//! The screen lens: one picture of the main screen, and the text Windows can read on it. Nothing is saved.

use windows::core::HSTRING;
use windows::Globalization::Language;
use windows::Graphics::Imaging::{BitmapPixelFormat, SoftwareBitmap};
use windows::Media::Ocr::OcrEngine;
use windows::Security::Cryptography::CryptographicBuffer;
use windows::Win32::Graphics::Gdi::*;
use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN};

/// A picture, four bytes a pixel (blue, green, red, unused), top row first.
pub struct Shot {
    pub width: usize,
    pub height: usize,
    pub pixels: Vec<u8>,
}

#[derive(Debug, serde::Serialize)]
pub struct Line {
    pub text: String,
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// The main screen as it looks right now.
pub fn capture() -> Result<Shot, String> {
    unsafe {
        let (w, h) = (GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN));
        if w <= 0 || h <= 0 {
            return Err("no screen found".into());
        }
        let screen = GetDC(None);
        let memory = CreateCompatibleDC(Some(screen));
        let bitmap = CreateCompatibleBitmap(screen, w, h);
        let before = SelectObject(memory, bitmap.into());
        let copied = BitBlt(memory, 0, 0, w, h, Some(screen), 0, 0, SRCCOPY | CAPTUREBLT);
        SelectObject(memory, before);
        let mut info = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER { biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, ..Default::default() },
            ..Default::default()
        };
        let mut pixels = vec![0u8; w as usize * h as usize * 4];
        let rows = GetDIBits(memory, bitmap, 0, h as u32, Some(pixels.as_mut_ptr().cast()), &mut info, DIB_RGB_COLORS);
        let _ = DeleteObject(bitmap.into());
        let _ = DeleteDC(memory);
        ReleaseDC(None, screen);
        copied.map_err(|e| format!("the screen could not be captured: {e}"))?;
        if rows != h {
            return Err("the screen could not be captured".into());
        }
        Ok(Shot { width: w as usize, height: h as usize, pixels })
    }
}

/// The part of a picture inside a box; the box is trimmed to the picture.
pub fn crop(shot: &Shot, x: usize, y: usize, width: usize, height: usize) -> Shot {
    let (x, y) = (x.min(shot.width), y.min(shot.height));
    let (width, height) = (width.min(shot.width - x), height.min(shot.height - y));
    let mut pixels = Vec::with_capacity(width * height * 4);
    for row in y..y + height {
        pixels.extend_from_slice(&shot.pixels[(row * shot.width + x) * 4..][..width * 4]);
    }
    Shot { width, height, pixels }
}

/// Read the lines of text in a picture, with where they are (in the picture's own pixels).
pub fn read(shot: &Shot) -> Result<Vec<Line>, String> {
    if shot.width < 8 || shot.height < 8 {
        return Ok(Vec::new());
    }
    recognise(shot).map_err(|e| format!("text could not be read: {e}"))
}

fn recognise(shot: &Shot) -> windows::core::Result<Vec<Line>> {
    // the recogniser has a size limit: shrink by a whole factor when the picture is over it
    let limit = OcrEngine::MaxImageDimension()? as usize;
    let step = shot.width.max(shot.height).div_ceil(limit).max(1);
    let (w, h) = (shot.width / step, shot.height / step);
    let mut pixels = Vec::with_capacity(w * h * 4);
    for y in 0..h {
        for x in 0..w {
            let mut sum = [0usize; 3];
            for dy in 0..step {
                for dx in 0..step {
                    let at = ((y * step + dy) * shot.width + x * step + dx) * 4;
                    for c in 0..3 {
                        sum[c] += shot.pixels[at + c] as usize;
                    }
                }
            }
            pixels.extend(sum.map(|s| (s / (step * step)) as u8));
            pixels.push(255);
        }
    }
    let bitmap = SoftwareBitmap::CreateCopyFromBuffer(&CryptographicBuffer::CreateFromByteArray(&pixels)?, BitmapPixelFormat::Bgra8, w as i32, h as i32)?;
    // German if the pack is installed; otherwise the user's own language reads Latin letters well enough
    let german = Language::CreateLanguage(&HSTRING::from("de-DE"))?;
    let engine = if OcrEngine::IsLanguageSupported(&german)? { OcrEngine::TryCreateFromLanguage(&german)? } else { OcrEngine::TryCreateFromUserProfileLanguages()? };
    let mut lines = Vec::new();
    for line in engine.RecognizeAsync(&bitmap)?.join()?.Lines()? {
        let (mut left, mut top, mut right, mut bottom) = (f64::MAX, f64::MAX, 0f64, 0f64);
        for word in line.Words()? {
            let r = word.BoundingRect()?;
            left = left.min(r.X as f64);
            top = top.min(r.Y as f64);
            right = right.max((r.X + r.Width) as f64);
            bottom = bottom.max((r.Y + r.Height) as f64);
        }
        if right > 0.0 {
            let s = step as f64;
            lines.push(Line { text: line.Text()?.to_string(), x: left * s, y: top * s, width: (right - left) * s, height: (bottom - top) * s });
        }
    }
    Ok(lines)
}
