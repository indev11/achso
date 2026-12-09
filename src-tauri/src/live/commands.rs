//! What the app's windows may ask of the live features.

use super::{capture, hotkeys, models, screen, speech::Captioner};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Mutex};
use std::time::Duration;
use tauri::ipc::Response;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};

#[derive(Default)]
pub struct Live {
    session: Mutex<Option<capture::Capture>>,
    shot: Mutex<Option<screen::Shot>>,
    taken_keys: Mutex<Vec<char>>,
    downloading: AtomicBool,
    /// x, y, width, height of the visible caption box inside its window (web pixels); only there does the mouse reach it
    hit: Mutex<(f64, f64, f64, f64)>,
    /// the main window was minimised for the lens, so the lens puts it back
    hid_main: AtomicBool,
}

#[derive(serde::Serialize)]
pub struct Info {
    ready: bool,
    running: bool,
    downloading: bool,
    download: u64,
    taken_keys: Vec<char>,
}

type Res<T> = Result<T, String>;
fn text(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn models_dir(app: &AppHandle) -> Res<PathBuf> {
    Ok(app.path().app_data_dir().map_err(text)?.join("models"))
}

/// Called once at start-up.
pub fn setup(app: &AppHandle) {
    let handle = app.clone();
    let taken = hotkeys::listen(move |what| {
        if what == "pause" {
            hotkeys::play_pause();
        } else {
            let _ = handle.emit_to("main", "hotkey", what);
        }
    });
    *app.state::<Live>().taken_keys.lock().unwrap() = taken;
    if let Err(e) = tray(app) {
        eprintln!("no tray icon: {e}");
    }
}

fn bring_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// A tray icon, so captions can be started and the app opened without hunting for its window.
fn tray(app: &AppHandle) -> tauri::Result<()> {
    let menu = Menu::with_items(
        app,
        &[
            &MenuItem::with_id(app, "captions", "Start or stop captions", true, None::<&str>)?,
            &MenuItem::with_id(app, "show", "Open Achso", true, None::<&str>)?,
            &MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?,
        ],
    )?;
    let mut icon = TrayIconBuilder::new().tooltip("Achso").menu(&menu).show_menu_on_left_click(false);
    if let Some(i) = app.default_window_icon() {
        icon = icon.icon(i.clone());
    }
    icon.on_menu_event(|app, e| match e.id.as_ref() {
        "captions" => {
            let _ = app.emit_to("main", "hotkey", "captions");
        }
        "show" => bring_main(app),
        _ => app.exit(0),
    })
    .on_tray_icon_event(|t, e| {
        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
            bring_main(t.app_handle());
        }
    })
    .build(app)?;
    Ok(())
}

#[tauri::command]
pub fn app_show(app: AppHandle) {
    bring_main(&app);
}

#[tauri::command]
pub fn media_toggle() {
    hotkeys::play_pause();
}

#[tauri::command]
pub fn live_info(app: AppHandle, live: State<Live>) -> Res<Info> {
    Ok(Info {
        ready: models::missing(&models_dir(&app)?).is_empty(),
        running: live.session.lock().unwrap().is_some(),
        downloading: live.downloading.load(Ordering::SeqCst),
        download: models::DOWNLOAD,
        taken_keys: live.taken_keys.lock().unwrap().clone(),
    })
}

#[tauri::command]
pub async fn models_download(app: AppHandle) -> Res<()> {
    if app.state::<Live>().downloading.swap(true, Ordering::SeqCst) {
        return Err("a download is already running".into());
    }
    let handle = app.clone();
    let done = tauri::async_runtime::spawn_blocking(move || {
        let mut told = 0;
        models::download(&models_dir(&handle)?, &mut |n| {
            if n >= told + 1_000_000 || n == models::DOWNLOAD {
                told = n;
                let _ = handle.emit_to("main", "models-progress", n);
            }
        })
    })
    .await;
    app.state::<Live>().downloading.store(false, Ordering::SeqCst);
    done.map_err(text)?
}

#[tauri::command]
pub fn models_delete(app: AppHandle, live: State<Live>) -> Res<()> {
    if live.session.lock().unwrap().is_some() || live.downloading.load(Ordering::SeqCst) {
        return Err("stop captions and downloads first".into());
    }
    models::delete(&models_dir(&app)?)
}

/// The translation model for the web view. Only these three files can be asked for.
#[tauri::command]
pub async fn model_file(app: AppHandle, name: String) -> Res<Response> {
    let known = models::FILES.iter().any(|(f, _)| f.strip_prefix("deen/") == Some(name.as_str()));
    if !known {
        return Err("unknown model file".into());
    }
    Ok(Response::new(std::fs::read(models_dir(&app)?.join("deen").join(name)).map_err(text)?))
}

#[tauri::command]
pub async fn live_start(app: AppHandle) -> Res<()> {
    if app.state::<Live>().session.lock().unwrap().is_some() {
        return Ok(());
    }
    let handle = app.clone();
    let session = tauri::async_runtime::spawn_blocking(move || start(handle)).await.map_err(text)??;
    *app.state::<Live>().session.lock().unwrap() = Some(session);
    Ok(())
}

fn start(app: AppHandle) -> Res<capture::Capture> {
    let models = models_dir(&app)?;
    let vad = app.path().resource_dir().map_err(text)?.join("silero_vad.onnx");
    // sound is captured on one thread and recognised on another, so a slow moment never loses audio
    // ponytail: the queue between them is unbounded; a PC that cannot keep up would lag further and further behind.
    let (audio_tx, audio_rx) = mpsc::channel::<Vec<f32>>();
    let (ready_tx, ready_rx) = mpsc::channel::<Res<()>>();
    std::thread::Builder::new()
        .name("captions".into())
        .spawn(move || {
            let mut captioner = match Captioner::new(&models.join("nemotron"), &vad) {
                Ok(c) => c,
                Err(e) => {
                    let _ = ready_tx.send(Err(e));
                    return;
                }
            };
            let _ = ready_tx.send(Ok(()));
            // ends when capture is dropped, which drops the sender
            for samples in audio_rx {
                for caption in captioner.push(&samples) {
                    let _ = app.emit_to("main", "caption", caption);
                }
            }
            let mut last = Vec::new();
            captioner.end(&mut last);
            for caption in last {
                let _ = app.emit_to("main", "caption", caption);
            }
        })
        .map_err(text)?;
    ready_rx.recv().map_err(|_| "captions stopped while starting".to_string())??;
    capture::start(move |samples| {
        let _ = audio_tx.send(samples);
    })
}

#[tauri::command]
pub async fn live_stop(app: AppHandle) -> Res<()> {
    let session = app.state::<Live>().session.lock().unwrap().take();
    drop(session);
    Ok(())
}

// window commands are async on purpose: creating a window from a blocking command deadlocks on Windows
#[tauri::command]
pub async fn overlay_open(app: AppHandle) -> Res<()> {
    if let Some(w) = app.get_webview_window("overlay") {
        return w.show().map_err(text);
    }
    // a wide, see-through window; the captions are a box inside it that is only as big as the words
    let w = WebviewWindowBuilder::new(&app, "overlay", WebviewUrl::App("index.html#overlay".into()))
        .title("Captions")
        .inner_size(1000.0, 300.0)
        .resizable(false)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .visible(false)
        .build()
        .map_err(text)?;
    let own = w.outer_size().map_err(text)?;
    // where it was left last time, else low on the main screen but above a video player's controls
    let spot = saved_spot(&app).filter(|p| on_screen(&app, *p)).or_else(|| {
        let m = w.primary_monitor().ok()??;
        let screen = m.size();
        Some(PhysicalPosition::new(
            m.position().x + (screen.width.saturating_sub(own.width) / 2) as i32,
            m.position().y + screen.height.saturating_sub(own.height + screen.height / 8) as i32,
        ))
    });
    if let Some(p) = spot {
        let _ = w.set_position(p);
    }
    if let Ok(file) = spot_file(&app) {
        w.on_window_event(move |e| {
            if let WindowEvent::Moved(p) = e {
                let _ = std::fs::write(&file, format!("{} {}", p.x, p.y));
            }
        });
    }
    *app.state::<Live>().hit.lock().unwrap() = (0.0, 0.0, 0.0, 0.0);
    w.set_ignore_cursor_events(true).map_err(text)?;
    watch_mouse(app.clone());
    w.show().map_err(text)
}

fn spot_file(app: &AppHandle) -> Res<PathBuf> {
    Ok(app.path().app_data_dir().map_err(text)?.join("captions-position.txt"))
}

fn saved_spot(app: &AppHandle) -> Option<PhysicalPosition<i32>> {
    let text = std::fs::read_to_string(spot_file(app).ok()?).ok()?;
    let (x, y) = text.split_once(' ')?;
    Some(PhysicalPosition::new(x.trim().parse().ok()?, y.trim().parse().ok()?))
}

/// A saved place is only used when some screen still shows it (a monitor may have been unplugged).
fn on_screen(app: &AppHandle, p: PhysicalPosition<i32>) -> bool {
    app.available_monitors().is_ok_and(|all| {
        all.iter().any(|m| {
            let (at, size) = (m.position(), m.size());
            p.x >= at.x && p.y >= at.y && p.x < at.x + size.width as i32 - 100 && p.y < at.y + size.height as i32 - 100
        })
    })
}

/// Clicks go through the captions to the video underneath, except while the mouse is over the box:
/// then the window takes the mouse, and the web page shows its toolbar.
fn watch_mouse(app: AppHandle) {
    std::thread::spawn(move || {
        let mut over = false;
        loop {
            std::thread::sleep(Duration::from_millis(50));
            let Some(w) = app.get_webview_window("overlay") else { return };
            let (Ok(mouse), Ok(at), Ok(scale)) = (w.cursor_position(), w.outer_position(), w.scale_factor()) else { continue };
            let (x, y, width, height) = *app.state::<Live>().hit.lock().unwrap();
            let (mx, my) = ((mouse.x - at.x as f64) / scale, (mouse.y - at.y as f64) / scale);
            let now = width > 0.0 && mx >= x && mx <= x + width && my >= y && my <= y + height;
            if now != over {
                over = now;
                let _ = w.set_ignore_cursor_events(!now);
                let _ = app.emit_to("overlay", "overlay-hover", now);
            }
        }
    });
}

#[tauri::command]
pub fn overlay_box(live: State<Live>, x: f64, y: f64, width: f64, height: f64) {
    *live.hit.lock().unwrap() = (x, y, width, height);
}

#[tauri::command]
pub async fn overlay_close(app: AppHandle) -> Res<()> {
    match app.get_webview_window("overlay") {
        Some(w) => w.close().map_err(text),
        None => Ok(()),
    }
}

#[tauri::command]
pub async fn lens_open(app: AppHandle, hide_main: bool) -> Res<()> {
    if app.get_webview_window("lens").is_some() {
        return Ok(());
    }
    if hide_main {
        // the app's own window must not be in the picture; the lens brings it back when it closes
        if let Some(m) = app.get_webview_window("main") {
            let _ = m.minimize();
            app.state::<Live>().hid_main.store(true, Ordering::SeqCst);
        }
        tauri::async_runtime::spawn_blocking(|| std::thread::sleep(Duration::from_millis(400))).await.map_err(text)?;
    }
    // the picture is taken before the lens window exists, so it is not in it
    let shot = screen::capture().inspect_err(|_| {
        restore_main(&app);
    })?;
    *app.state::<Live>().shot.lock().unwrap() = Some(shot);
    let w = WebviewWindowBuilder::new(&app, "lens", WebviewUrl::App("index.html#lens".into()))
        .title("Lens")
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .visible(false)
        .build()
        .map_err(text)?;
    if let Ok(Some(m)) = w.primary_monitor() {
        let _ = w.set_position(*m.position());
    }
    w.set_fullscreen(true).map_err(text)?;
    w.show().map_err(text)?;
    w.set_focus().map_err(text)
}

/// Width and height (four bytes each, little end first), then red, green, blue, alpha for every pixel.
#[tauri::command]
pub async fn lens_image(app: AppHandle) -> Res<Response> {
    let live = app.state::<Live>();
    let guard = live.shot.lock().unwrap();
    let shot = guard.as_ref().ok_or("no picture")?;
    let mut out = Vec::with_capacity(8 + shot.pixels.len());
    out.extend((shot.width as u32).to_le_bytes());
    out.extend((shot.height as u32).to_le_bytes());
    for p in shot.pixels.chunks_exact(4) {
        out.extend([p[2], p[1], p[0], 255]);
    }
    Ok(Response::new(out))
}

#[tauri::command]
pub async fn lens_read(app: AppHandle, x: usize, y: usize, width: usize, height: usize) -> Res<Vec<screen::Line>> {
    let part = {
        let live = app.state::<Live>();
        let guard = live.shot.lock().unwrap();
        screen::crop(guard.as_ref().ok_or("no picture")?, x, y, width, height)
    };
    let mut lines = tauri::async_runtime::spawn_blocking(move || screen::read(&part)).await.map_err(text)??;
    for l in &mut lines {
        l.x += x as f64;
        l.y += y as f64;
    }
    Ok(lines)
}

#[tauri::command]
pub async fn lens_close(app: AppHandle) -> Res<()> {
    *app.state::<Live>().shot.lock().unwrap() = None; // the picture is forgotten at once
    restore_main(&app);
    match app.get_webview_window("lens") {
        Some(w) => w.close().map_err(text),
        None => Ok(()),
    }
}

fn restore_main(app: &AppHandle) {
    if app.state::<Live>().hid_main.swap(false, Ordering::SeqCst) {
        bring_main(app);
    }
}
