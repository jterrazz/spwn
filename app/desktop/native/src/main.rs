#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod bridge;
mod engine;
mod window;

use std::sync::Arc;

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

#[cfg(target_os = "macos")]
fn on_run(app: &AppHandle, event: RunEvent) {
    if let RunEvent::Reopen {
        has_visible_windows: false,
        ..
    } = event
    {
        window::reopened(app);
        app.state::<Arc<engine::Bridge>>().wake();
    }
}

#[cfg(not(target_os = "macos"))]
fn on_run(_app: &AppHandle, _event: RunEvent) {}

// invariant: this process holds a window and a link to the engine that already runs. It starts no engine, installs
// invariant: nothing, updates nothing and shows no menu bar; `footprint_test.rs` holds it to that.
fn main() {
    let bridge = engine::Bridge::new();
    let loading = bridge.exchanges.clone();
    let closing = bridge.exchanges.clone();
    tauri::Builder::default()
        .manage(bridge.clone())
        .manage(window::Shown::default())
        .invoke_handler(tauri::generate_handler![
            engine::engine_link,
            engine::engine_open,
            engine::engine_cancel,
            engine::engine_close,
            window::window_ready
        ])
        .on_page_load(move |webview, payload| {
            if payload.event() == PageLoadEvent::Started {
                loading.close_owner(webview.label());
            }
        })
        .on_window_event(move |window, event| {
            if matches!(event, WindowEvent::Destroyed) {
                closing.close_owner(window.label());
            }
        })
        .setup(move |app| {
            window::backstop(app.handle().clone());
            engine::supervise(app.handle().clone(), bridge);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("the desktop could not start")
        .run(on_run);
}

#[cfg(test)]
#[path = "footprint_test.rs"]
mod footprint;
