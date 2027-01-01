#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
#![forbid(dead_code)]

mod calls;
mod chosen;
mod engine_child;
mod files;
mod folders;
mod link;
mod login;
mod machines;
mod menubar;
mod next;
mod notices;
mod reach;
mod refusal;
mod window;

use std::sync::Arc;

use tauri::{AppHandle, Manager, RunEvent, WindowEvent};

#[cfg(target_os = "macos")]
fn reopen(app: &AppHandle, event: &RunEvent) {
    if let RunEvent::Reopen {
        has_visible_windows: false,
        ..
    } = event
    {
        window::reopened(app);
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

// invariant: the one program the app starts is its own engine, the program of its bundle, started at setup, and
// started again by the watch when it ends on its own, within `AGAIN`, from the program its resources place again. Where
// a restart found the app replaced, the engine ends for it, and the app opens again whole, from its own place. A
// bundle under a folder others can write starts none, and says why in the app's output and in its window.
fn child(app: &AppHandle) {
    if let Some(why) = engine_child::unplaced(app.path().resource_dir().ok()) {
        eprintln!("{why}");
    }
    if let Some(program) = engine_child::bundled(app.path().resource_dir().ok()) {
        let Ok(resources) = app.path().resource_dir() else {
            return;
        };
        let engine = Arc::clone(&app.state::<Arc<engine_child::Engine>>());
        let again = app.clone();
        engine.renews_by(move || again.request_restart());
        if let Ok(held) = engine_child::start(&program) {
            engine.hold(held);
        }
        std::thread::spawn(move || {
            engine_child::watch(&resources, &engine, &engine_child::AGAIN, engine_child::LASTED);
        });
    }
}

#[cfg(target_os = "macos")]
fn on_window(window: &tauri::Window, event: &WindowEvent) {
    match event {
        WindowEvent::CloseRequested { api, .. } => window::closing(window, api),
        WindowEvent::Resized(_) => window::resized(window),
        _ => {}
    }
}

#[cfg(not(target_os = "macos"))]
fn on_window(_window: &tauri::Window, _event: &WindowEvent) {}

#[cfg(target_os = "macos")]
fn panel(app: &AppHandle) {
    let words = window::launched();
    menubar::start(app, &words);
    notices::start(app, &words);
}

#[cfg(not(target_os = "macos"))]
fn panel(_app: &AppHandle) {}

// invariant: this process holds a window, the menu bar of macOS, their links to the engine, and its own engine as a
// invariant: child. Beside it, it starts only what the owner asks of a machine from the window:
// invariant: Terminal by macOS's `open`, on an opener it writes, of a session or of a sign-in, and one command by the bundle's command line. It
// invariant: installs nothing, updates nothing and writes no other file but, on the owner's yes, the memory set aside
// invariant: beside itself when the engine refused its shape; what the owner turns off in Settings
// invariant: goes in the app's own preferences, which macOS keeps; it registers itself to open at
// invariant: login only at the owner's press of that switch. The folder it asks the engine to open is one the owner
// invariant: chose in macOS's own panel, never one the window names, and the file it opens in the editor of text is
// invariant: one the engine placed. `footprint_test.rs` holds it to that.
fn main() {
    tauri::Builder::default()
        .manage(Arc::new(engine_child::Engine::default()))
        .manage(Arc::new(next::Calls::default()))
        .manage(window::Shown::default())
        .invoke_handler(tauri::generate_handler![
            chosen::chosen_read,
            chosen::chosen_set,
            files::files_edit,
            folders::folders_open,
            login::login_show,
            next::next_ask,
            next::next_hang,
            next::next_quit,
            notices::notices_allow,
            notices::notices_opened,
            notices::notices_pane,
            machines::reach_exec,
            machines::reach_page,
            machines::reach_sign_in,
            machines::reach_terminal,
            reach::window_local_network_ask,
            reach::window_local_network_open,
            window::window_ready,
            window::window_asked,
            window::window_mac,
            window::window_permissions,
            window::window_refused,
            window::window_fresh_memory
        ])
        .on_window_event(on_window)
        .setup(|app| {
            if let Some(main) = app.get_webview_window("main") {
                let _ = main.set_title(env!("SPWN_APP"));
            }
            window::launched_at_login(app.handle());
            child(app.handle());
            window::sized(app.handle());
            window::backstop(app.handle().clone());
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

#[cfg(test)]
#[path = "scratch_test.rs"]
mod scratch;
