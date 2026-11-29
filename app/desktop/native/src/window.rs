use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Manager, State, WebviewWindow};

const MAIN: &str = "main";

// value: the shell's own cap, counted from its setup: the page shows the window once it has drawn, and past this the
// value: shell shows it whatever the page did, so a page that never ran, threw before it drew, or was refused its
// value: show never leaves the window hidden.
pub const HARD_CAP: Duration = Duration::from_millis(1500);

#[derive(Default)]
pub struct Shown(AtomicBool);

impl Shown {
    pub fn claim(&self) -> bool {
        !self.0.swap(true, Ordering::SeqCst)
    }
}

pub fn capped(wait: impl FnOnce(Duration), claim: impl FnOnce() -> bool, show: impl FnOnce()) {
    wait(HARD_CAP);
    if claim() {
        show();
    }
}

fn reveal(window: &WebviewWindow) {
    let _ = window.show();
}

#[tauri::command]
pub fn window_ready(window: WebviewWindow, shown: State<'_, Shown>) {
    if shown.claim() {
        reveal(&window);
    }
}

// value: the height a launch that asks for a width alone is given.
const TALL: f64 = 1000.0;

// invariant: the words a launch was started with are handed to the page as they are, after the name of the
// invariant: process. The page reads which world, which page and which variant they ask for; the process reads the
// invariant: size alone.
#[tauri::command]
pub fn window_asked() -> Vec<String> {
    std::env::args().skip(1).collect()
}

pub fn measure(words: &[String], flag: &str) -> Option<f64> {
    let at = words.iter().position(|word| word == flag)?;
    words.get(at + 1)?.parse().ok().filter(|size| *size > 0.0)
}

// invariant: a launch that asks for `--width`, with or without `--height`, opens its window at that size; one that
// invariant: asks for neither opens it at the size the configuration gives.
pub fn sized(app: &AppHandle) {
    let words = window_asked();
    if let (Some(window), Some(width)) = (app.get_webview_window(MAIN), measure(&words, "--width"))
    {
        let height = measure(&words, "--height").unwrap_or(TALL);
        let _ = window.set_size(tauri::LogicalSize::new(width, height));
    }
}

pub fn backstop(app: AppHandle) {
    thread::spawn(move || {
        capped(
            thread::sleep,
            || app.state::<Shown>().claim(),
            || {
                if let Some(window) = app.get_webview_window(MAIN) {
                    reveal(&window);
                }
            },
        );
    });
}

// value: the Dock's click on an app with no window on screen, the window still hidden or minimized among them.
#[cfg(target_os = "macos")]
pub fn reopened(app: &AppHandle) {
    app.state::<Shown>().claim();
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        reveal(&window);
        let _ = window.set_focus();
    }
}

#[cfg(test)]
#[path = "window_test.rs"]
mod tests;
