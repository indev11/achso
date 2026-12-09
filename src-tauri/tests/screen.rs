// The screen lens: reading German off a picture with the text recogniser built into Windows.
#![cfg(windows)]

mod common;
use learnrealquick_lib::live::screen::{capture, crop, read, Shot};

/// The fixture is a plain 24-bit BMP.
fn picture() -> Shot {
    let b = std::fs::read(common::root().join("tests/fixtures/screen_de.bmp")).unwrap();
    let int = |i: usize| i32::from_le_bytes(b[i..i + 4].try_into().unwrap());
    let (at, w, h) = (int(10) as usize, int(18) as usize, int(22) as usize);
    let row = (w * 3).div_ceil(4) * 4;
    let mut pixels = Vec::with_capacity(w * h * 4);
    for y in (0..h).rev() {
        for p in b[at + y * row..][..w * 3].chunks(3) {
            pixels.extend([p[0], p[1], p[2], 255]);
        }
    }
    Shot { width: w, height: h, pixels }
}

#[test]
fn german_lines_are_read_with_their_places() {
    let lines = read(&picture()).unwrap();
    assert_eq!(lines.len(), 2, "{lines:?}");
    assert!(lines[0].text.contains("Termin leider vergessen"), "{lines:?}");
    assert!(lines[1].text.contains("acht Uhr"), "{lines:?}");
    assert!(lines[1].y > lines[0].y + lines[0].height / 2.0);
    assert!((30.0..60.0).contains(&lines[0].x), "{lines:?}");
}

#[test]
fn a_box_is_cut_out_and_never_reaches_outside() {
    let all = picture();
    let top = crop(&all, 0, 0, all.width, 80);
    assert_eq!((top.width, top.height, top.pixels.len()), (all.width, 80, all.width * 80 * 4));
    assert_eq!(read(&top).unwrap().len(), 1);
    let edge = crop(&all, all.width - 10, all.height - 10, 500, 500);
    assert_eq!((edge.width, edge.height), (10, 10));
    assert!(read(&crop(&all, 5000, 5000, 10, 10)).unwrap().is_empty());
}

#[test]
fn a_very_wide_picture_is_still_read() {
    let small = picture();
    let width = 5000;
    let mut pixels = vec![20u8; width * small.height * 4];
    for y in 0..small.height {
        pixels[y * width * 4..][..small.width * 4].copy_from_slice(&small.pixels[y * small.width * 4..][..small.width * 4]);
    }
    let lines = read(&Shot { width, height: small.height, pixels }).unwrap();
    assert!(lines.iter().any(|l| l.text.contains("Termin")), "{lines:?}");
}

/// Takes a real screenshot. Skipped where there is no screen: `cargo test -- --ignored`.
#[test]
#[ignore = "needs a screen"]
fn the_main_screen_can_be_captured() {
    let s = capture().unwrap();
    assert!(s.width >= 800 && s.height >= 600);
    assert_eq!(s.pixels.len(), s.width * s.height * 4);
}
