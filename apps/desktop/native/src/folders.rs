use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde_json::{json, Value};

use crate::next::{ask, Heard, Word};

// value: the call the engine opens a folder by. It is in no list of `next.rs`, so no page asks it with a path of its own.
pub const OPEN: &str = "sources.open";

// value: whether the panel is up: one at a time, and it is down again however its choice ends.
pub struct Up(AtomicBool);

impl Up {
    pub const fn new() -> Self {
        Self(AtomicBool::new(false))
    }
}

struct Held<'a>(&'a Up);

impl Drop for Held<'_> {
    fn drop(&mut self) {
        self.0 .0.store(false, Ordering::SeqCst);
    }
}

// value: the line that ends a call: its answer or its failure. Any other tells how it goes.
fn ends(line: &str) -> bool {
    serde_json::from_str::<Value>(line).is_ok_and(|said| said.get("answer").is_some() || said.get("failure").is_some())
}

// value: the engine asked to open one folder, under the next free name, for no window has a name to give: the line it ends the call with, as it wrote it, or why there is none.
pub fn opened(engine: &Path, folder: &str) -> Result<String, String> {
    let heard = Mutex::new(Err(String::from("the engine stopped before it answered")));
    ask(engine, OPEN, &json!({ "path": folder, "free": "true" }), &Word::default(), &|told| {
        let said = match told {
            Heard::Line { line } if ends(&line) => Ok(line),
            Heard::Line { .. } => return true,
            Heard::Absent { said, .. } | Heard::Lost { said } => Err(said),
            Heard::Ended => return false,
        };
        if let Ok(mut held) = heard.lock() {
            *held = said;
        }
        false
    }, &|_| {});
    heard.into_inner().unwrap_or_else(|_| Err(String::from("the engine's answer was lost")))
}

// invariant: the path the engine is asked to open is the one the owner chose in the panel and no other: nothing chosen
// asks the engine nothing, and nor does a press made while the panel is up, which is no error. The window hears what the engine said of it, and never hands a path.
pub fn open(up: &Up, choose: &dyn Fn() -> Option<String>, engine: &Path) -> Result<Option<String>, String> {
    if up.0.swap(true, Ordering::SeqCst) {
        return Ok(None);
    }
    let chosen = {
        let _held = Held(up);
        choose()
    };
    chosen.map(|folder| opened(engine, &folder)).transpose()
}

#[cfg(target_os = "macos")]
mod panel {
    use std::ffi::{c_char, c_void, CStr};
    use std::sync::mpsc::{channel, Sender};

    extern "C" {
        fn spwn_folder_choose(asked: *mut c_void, heard: extern "C" fn(*mut c_void, *const c_char));
    }

    type Tell = Sender<Option<String>>;

    extern "C" fn heard(asked: *mut c_void, path: *const c_char) {
        let tell = unsafe { Box::from_raw(asked.cast::<Tell>()) };
        let path = (!path.is_null()).then(|| unsafe { CStr::from_ptr(path) }.to_string_lossy().into_owned());
        let _ = tell.send(path);
    }

    // value: the folder the owner chose in macOS's panel, which this thread waits for; the panel answers once.
    pub fn choose() -> Option<String> {
        let (tell, told) = channel();
        let asked: Box<Tell> = Box::new(tell);
        unsafe { spwn_folder_choose(Box::into_raw(asked).cast(), heard) };
        told.recv().ok().flatten()
    }
}

#[cfg(not(target_os = "macos"))]
mod panel {
    pub fn choose() -> Option<String> {
        None
    }
}

// invariant: this command takes nothing of the window: the folder is the owner's choice in the panel. It waits off the
// main thread, which the panel needs.
#[tauri::command]
pub async fn folders_open() -> Result<Option<String>, String> {
    static UP: Up = Up::new();
    tauri::async_runtime::spawn_blocking(|| open(&UP, &panel::choose, &crate::next::socket_path()))
        .await
        .unwrap_or_else(|error| Err(error.to_string()))
}

#[cfg(test)]
#[path = "folders_test.rs"]
mod tests;
