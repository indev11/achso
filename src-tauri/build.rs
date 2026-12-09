fn main() {
    // Tests only: cargo runs them from a folder without the speech runtime, and Windows would then pick up the older
    // onnxruntime.dll in System32. Loading it late lets the test load ours by full path first (tests/live.rs).
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        println!("cargo:rustc-link-arg-tests=/DELAYLOAD:sherpa-onnx-c-api.dll");
        println!("cargo:rustc-link-arg-tests=delayimp.lib");
    }
    tauri_build::build()
}
