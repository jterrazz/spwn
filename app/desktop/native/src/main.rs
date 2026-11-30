#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod engine;
mod engine_child;
mod menubar;
mod next;
mod notices;
mod relay;
mod window;

use std::sync::Arc;

use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

#[cfg(target_os = "macos")]
fn reopen(app: &AppHandle, event: &RunEvent) {
    if let RunEvent::Reopen {
        has_visible_windows: false,
        ..
    } = event
    {
        window::reopened(app);
        app.state::<Arc<engine::Relay>>().wake();
    }
}

#[cfg(not(target_os = "macos"))]
fn reopen(_app: &AppHandle, _event: &RunEvent) {}

// invariant: the engine of the bundle ends with the app: at its exit, SIGTERM, then a kill after `GRACE`.
fn on_run(app: &AppHandle, event: RunEvent) {
    if matches!(event, RunEvent::Exit) {
        app.state::<Arc<engine_child::Engine>>().end();
    }
    reopen(app, &event);
}

// invariant: the one program the app starts is its own engine, the program of its bundle, started once at setup.
fn child(app: &AppHandle) {
    if let Some(program) = engine_child::bundled(app.path().resource_dir().ok()) {
        if let Ok(held) = engine_child::start(&program) {
            app.state::<Arc<engine_child::Engine>>().hold(held);
        }
    }
}

#[cfg(target_os = "macos")]
fn on_window(window: &tauri::Window, event: &WindowEvent) {
    if let WindowEvent::CloseRequested { api, .. } = event {
        window::closing(window, api);
    }
}

#[cfg(not(target_os = "macos"))]
fn on_window(_window: &tauri::Window, _event: &WindowEvent) {}

#[cfg(target_os = "macos")]
fn panel(app: &AppHandle) {
    let words = window::launched();
    menubar::start(app, &words);
    notices::start(&words);
}

#[cfg(not(target_os = "macos"))]
fn panel(_app: &AppHandle) {}

// invariant: this process holds a window, the menu bar of macOS, their links to the engines, and its own engine as a
// invariant: child. It starts no other program, installs nothing and updates nothing; `footprint_test.rs` holds it to
// invariant: that.
fn main() {
    let relay = engine::Relay::new();
    let loading = relay.exchanges.clone();
    let closing = relay.exchanges.clone();
    tauri::Builder::default()
        .manage(relay.clone())
        .manage(Arc::new(engine_child::Engine::default()))
        .manage(Arc::new(next::Calls::default()))
        .manage(window::Shown::default())
        .invoke_handler(tauri::generate_handler![
            engine::engine_link,
            engine::engine_open,
            engine::engine_cancel,
            engine::engine_close,
            next::next_ask,
            next::next_hang,
            notices::notices_allow,
            window::window_ready,
            window::window_asked
        ])
        .on_page_load(move |webview, payload| {
            if payload.event() == PageLoadEvent::Started {
                loading.close_owner(webview.label());
            }
        })
        .on_window_event(move |window, event| {
            on_window(window, event);
            if matches!(event, WindowEvent::Destroyed) {
                closing.close_owner(window.label());
            }
        })
        .setup(move |app| {
            child(app.handle());
            window::sized(app.handle());
            window::backstop(app.handle().clone());
            engine::supervise(app.handle().clone(), relay);
            panel(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("the desktop could not start")
        .run(on_run);
}

#[cfg(test)]
#[path = "footprint_test.rs"]
mod footprint;
