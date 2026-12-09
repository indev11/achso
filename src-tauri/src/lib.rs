// The desktop shell is deliberately thin. The whole interface and all logic live in the web app (src/).
// Rust provides: the window, a SQLite database (progress), signed self-updates, a restart, and on Windows the parts of
// live captions and the screen lens a web view cannot do itself (live/).
#[cfg(windows)]
pub mod live;

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_process::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    #[cfg(windows)]
    let builder = {
        use live::commands as c;
        use tauri::Manager;
        builder
            .manage(c::Live::default())
            .setup(|app| {
                c::setup(app.handle());
                Ok(())
            })
            .on_window_event(|window, event| {
                // the caption and lens windows must not keep the app alive on their own
                if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                    window.app_handle().exit(0);
                }
            })
            .invoke_handler(tauri::generate_handler![
                c::live_info,
                c::live_start,
                c::live_stop,
                c::models_download,
                c::models_delete,
                c::model_file,
                c::overlay_open,
                c::overlay_box,
                c::overlay_close,
                c::media_toggle,
                c::app_show,
                c::lens_open,
                c::lens_image,
                c::lens_read,
                c::lens_close
            ])
    };

    builder
        .run(tauri::generate_context!())
        .expect("error while running Achso");
}
