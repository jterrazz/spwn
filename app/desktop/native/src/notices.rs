#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};

use crate::link::connect_within;

// value: the watch the app asks the engine: what the engine tells the owner of, each as it happens.
pub const WATCHED: &str = "engine.notices";

// value: the kinds of notice the engine tells, a closed list: an act that ran long and ended, a need that appeared.
pub const KINDS: [&str; 2] = ["act-ended", "need"];

const CONNECT: Duration = Duration::from_secs(3);

// value: how long the app waits before it asks the watch again, once the engine is gone or ended it.
pub const AGAIN: Duration = Duration::from_secs(5);

// value: the longest line of the engine the app reads, past which the watch is asked again.
const LONGEST: usize = 64 << 10;

// value: one notice, in the words the engine wrote, which a notification of the Mac shows as they are.
#[derive(Debug, PartialEq)]
pub struct Notice {
    pub title: String,
    pub body: String,
}

// invariant: a line is a notice only when it is a document of the watch, `each`, of a kind of `KINDS` with a title of
// invariant: its own; any other line is not posted. The app judges nothing of it: what is told and its words are the
// invariant: engine's.
pub fn notice(line: &str) -> Option<Notice> {
    let document: Value = serde_json::from_str(line).ok()?;
    let each = document.get("each")?;
    let kind = each.get("kind")?.as_str()?;
    let title = each.get("title")?.as_str()?;
    let body = each.get("body").and_then(Value::as_str).unwrap_or_default();
    (KINDS.contains(&kind) && !title.is_empty()).then(|| Notice {
        title: title.to_owned(),
        body: body.to_owned(),
    })
}

// value: the notice a launch asks to be posted at once, `--notice <words>`, under the name of the app.
pub fn tried(words: &[String]) -> Option<Notice> {
    let at = words.iter().position(|word| word == "--notice")?;
    let body = words.get(at + 1)?;
    Some(Notice {
        title: String::from(env!("SPWN_APP")),
        body: body.clone(),
    })
}

// invariant: one connection asks the watch, as `core/kernel/command` serves it, and hands on each notice as it comes;
// invariant: it ends when the engine ends the watch, closes the connection, or writes a line past `LONGEST`.
pub fn listen(path: &Path, post: &impl Fn(Notice)) -> String {
    let mut stream = match connect_within(path, CONNECT) {
        Ok(stream) => stream,
        Err(error) => return format!("no engine answers at {}: {error}", path.display()),
    };
    let _ = stream.set_write_timeout(Some(CONNECT));
    let mut asked = json!({ "call": WATCHED, "input": {} }).to_string();
    asked.push('\n');
    if let Err(error) = stream.write_all(asked.as_bytes()) {
        return error.to_string();
    }
    let mut reader = BufReader::new(stream);
    loop {
        let mut line = Vec::new();
        match reader
            .by_ref()
            .take(LONGEST as u64 + 1)
            .read_until(b'\n', &mut line)
        {
            Ok(0) => return String::from("the engine ended the watch"),
            Ok(_) if line.len() > LONGEST || line.last() != Some(&b'\n') => {
                return String::from("the engine wrote a line longer than the app reads")
            }
            Ok(_) => {
                if let Some(told) = notice(String::from_utf8_lossy(&line).trim_end()) {
                    post(told);
                }
            }
            Err(error) => return error.to_string(),
        }
    }
}

// invariant: the app listens to the engine for as long as it runs, and asks the watch again `AGAIN` after it ended;
// invariant: nothing listens once the app has quit, since no part of Spwn runs in the background.
pub fn follow(path: PathBuf, post: impl Fn(Notice) + Send + 'static) {
    thread::spawn(move || loop {
        crate::calls::trace(format_args!("notices-connect"));
        let _ = listen(&path, &post);
        thread::sleep(AGAIN);
    });
}

#[cfg(target_os = "macos")]
mod mac {
    use std::ffi::{c_char, CString};

    use super::{follow, Notice};
    use crate::menubar::socket;

    extern "C" {
        fn spwn_notices_post(title: *const c_char, body: *const c_char);
        fn spwn_notices_ask();
    }

    pub fn allow() {
        unsafe { spwn_notices_ask() };
    }

    fn c_text(text: &str) -> CString {
        CString::new(text.replace('\0', " ")).unwrap_or_default()
    }

    fn post(notice: Notice) {
        let title = c_text(&notice.title);
        let body = c_text(&notice.body);
        unsafe { spwn_notices_post(title.as_ptr(), body.as_ptr()) };
    }

    // invariant: the notices are read from the engine's own socket under the home; a home that places none reads none.
    // invariant: a build of development posts one notice of its own at launch when its words say `--notice <words>`,
    // invariant: through the same post; a release reads no word (`window::worded`), so it posts the engine's alone.
    pub fn start(words: &[String]) {
        if let Some(said) = super::tried(words) {
            post(said);
        }
        if let Some(path) = socket(std::env::var_os("HOME")) {
            follow(path, post);
        }
    }
}

#[cfg(target_os = "macos")]
pub use mac::start;

// invariant: the window's one way to have macOS ask the owner whether the app may post: its Allow for Notifications
// invariant: calls it, and nothing else of the process does, at launch or on its own (`footprint_test.rs`). Off macOS
// invariant: there is nothing to ask.
#[tauri::command]
pub fn notices_allow() {
    #[cfg(target_os = "macos")]
    mac::allow();
}

#[cfg(test)]
#[path = "notices_test.rs"]
mod tests;
