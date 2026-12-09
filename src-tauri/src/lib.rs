// The desktop shell is deliberately thin. The whole interface and all logic live in the web app (src/).
// Rust provides: the window, a SQLite database (progress), signed self-updates and a restart.
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_sql::Builder::default().build())
        .plugin(tauri_plugin_process::init());

    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    builder
        .run(tauri::generate_context!())
        .expect("error while running Achso");
}
