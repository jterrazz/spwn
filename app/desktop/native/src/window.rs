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

// value: whether this process was built for development: the feature `dev` of its build. A build without it is a
// value: release.
const DEV: bool = cfg!(feature = "dev");

// value: what a launch asks, as the page is handed it: whether the build is one of development, and the words it
// value: was started with.
#[derive(serde::Serialize)]
pub struct Launch {
    dev: bool,
    words: Vec<String>,
}

// invariant: a build of development reads the words it was started with, after the name of the process; a release
// invariant: reads none, whatever it was started with, so no word makes it draw anything but the engine.
pub fn worded(dev: bool, started: impl Iterator<Item = String>) -> Vec<String> {
    if dev {
        started.skip(1).collect()
    } else {
        Vec::new()
    }
}

// invariant: the page reads which source, which page and which variant the words ask for; the process reads the size
// invariant: alone.
#[tauri::command]
pub fn window_asked() -> Launch {
    Launch {
        dev: DEV,
        words: worded(DEV, std::env::args()),
    }
}

pub fn measure(words: &[String], flag: &str) -> Option<f64> {
    let at = words.iter().position(|word| word == flag)?;
    words.get(at + 1)?.parse().ok().filter(|size| *size > 0.0)
}

pub fn launched() -> Vec<String> {
    worded(DEV, std::env::args())
}

// invariant: a launch that asks for `--width`, with or without `--height`, opens its window at that size; one that
// invariant: asks for neither opens it at the size the configuration gives.
pub fn sized(app: &AppHandle) {
    let words = launched();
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

// invariant: closing the window hides it and ends nothing: the process, its menu bar and its link live until Quit, and
// invariant: the Dock's click or the panel's Open Spwn shows the same window again.
#[cfg(target_os = "macos")]
pub fn closing(window: &tauri::Window, api: &tauri::CloseRequestApi) {
    if window.label() == MAIN {
        api.prevent_close();
        let _ = window.hide();
    }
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
