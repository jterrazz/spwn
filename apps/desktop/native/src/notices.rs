#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::link::connect_within;

// value: the watch the app asks the engine: what the engine tells the owner of, each as it happens.
pub const WATCHED: &str = "engine.notices";

// value: the kinds of notice the engine tells, a closed list: an act that ran long and ended, a need that appeared.
pub const KINDS: [&str; 2] = ["act-ended", "need"];

// value: the kind the engine tells when needs left: the mark is drawn again and nothing is posted.
pub const LEFT: &str = "needs-left";

const CONNECT: Duration = Duration::from_secs(3);

// value: how long the app waits before it asks the watch again, once the engine is gone or ended it.
pub const AGAIN: Duration = Duration::from_secs(5);

// value: the shorter wait while an engine starts, at launch and after one that served is gone, and how many in a row:
// value: fifteen seconds of them, then `AGAIN`.
pub const SOON: Duration = Duration::from_millis(250);
pub const SOONS: u32 = 60;

// value: the longest line of the engine the app reads, past which the watch is asked again.
const LONGEST: usize = 64 << 10;

// value: one notice, in the words the engine wrote, which a notification of the Mac shows as they are, and its kind,
// value: which the owner may have turned off; none for the one a launch asks.
#[derive(Debug, PartialEq)]
pub struct Notice {
    pub kind: String,
    pub title: String,
    pub body: String,
}

// value: what the app hears of the engine: a notice to post, or that what the menu bar draws may have changed, which
// value: posts nothing.
#[derive(Debug, PartialEq)]
pub enum Said {
    Changed,
    Notice(Notice),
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
        kind: kind.to_owned(),
        title: title.to_owned(),
        body: body.to_owned(),
    })
}

fn said(line: &str) -> Option<Said> {
    if let Some(told) = notice(line) {
        return Some(Said::Notice(told));
    }
    let document: Value = serde_json::from_str(line).ok()?;
    (document.pointer("/each/kind")?.as_str()? == LEFT).then_some(Said::Changed)
}

// value: the notice a launch asks to be posted at once, `--notice <words>`, under the name of the app.
pub fn tried(words: &[String]) -> Option<Notice> {
    let at = words.iter().position(|word| word == "--notice")?;
    let body = words.get(at + 1)?;
    Some(Notice {
        kind: String::new(),
        title: String::from(env!("SPWN_APP")),
        body: body.clone(),
    })
}

// invariant: one connection asks the watch, as `packages/core/kernel/command` serves it, and hands on each notice as it comes;
// invariant: it ends when the engine ends the watch, closes the connection, or writes a line past `LONGEST`. An engine
// invariant: that answered, then one that went, each change what the menu bar draws. Nobody at the socket is the error.
pub fn listen(path: &Path, hear: &impl Fn(Said)) -> Result<String, String> {
    let stream = connect_within(path, CONNECT)
        .map_err(|error| format!("no engine answers at {}: {error}", path.display()))?;
    hear(Said::Changed);
    let ended = heard(stream, hear);
    hear(Said::Changed);
    Ok(ended)
}

fn heard(mut stream: UnixStream, hear: &impl Fn(Said)) -> String {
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
                if let Some(told) = said(String::from_utf8_lossy(&line).trim_end()) {
                    hear(told);
                }
            }
            Err(error) => return error.to_string(),
        }
    }
}

// value: how long the app waits after `missed` connections in a row found nobody.
pub fn pause(missed: u32) -> Duration {
    if missed < SOONS {
        SOON
    } else {
        AGAIN
    }
}

// invariant: the app listens to the engine for as long as it runs. It looks for one that starts every `SOON`, for a
// invariant: bounded time, then every `AGAIN`; one that ends the watch within `AGAIN` is asked again only after it, so an
// invariant: engine that refuses the watch is never asked in a tight loop.
// invariant: Nothing listens once the app has quit, since no part of Spwn runs in the background.
pub fn follow(path: PathBuf, hear: impl Fn(Said) + Send + 'static) {
    thread::spawn(move || {
        let mut missed = 0;
        loop {
            crate::calls::trace(format_args!("notices-connect"));
            let began = Instant::now();
            let wait = match listen(&path, &hear) {
                Ok(_) if began.elapsed() < AGAIN => AGAIN,
                Ok(_) => {
                    missed = 0;
                    SOON
                }
                Err(_) => {
                    missed = u32::min(missed + 1, SOONS);
                    pause(missed)
                }
            };
            thread::sleep(wait);
        }
    });
}

#[cfg(target_os = "macos")]
mod mac {
    use std::ffi::{c_char, CString};

    use super::{follow, Notice, Said};
    use crate::menubar::socket;

    extern "C" {
        fn spwn_menubar_refresh();
        fn spwn_notices_post(kind: *const c_char, title: *const c_char, body: *const c_char);
        fn spwn_notices_ask();
    }

    pub fn allow() {
        unsafe { spwn_notices_ask() };
    }

    fn c_text(text: &str) -> CString {
        CString::new(text.replace('\0', " ")).unwrap_or_default()
    }

    fn post(notice: Notice) {
        let kind = c_text(&notice.kind);
        let title = c_text(&notice.title);
        let body = c_text(&notice.body);
        unsafe { spwn_notices_post(kind.as_ptr(), title.as_ptr(), body.as_ptr()) };
    }

    // invariant: the notices are read from the engine's own socket under the home; a home that places none reads none.
    // invariant: a build of development posts one notice of its own at launch when its words say `--notice <words>`,
    // invariant: through the same post; a release reads no word (`window::worded`), so it posts the engine's alone.
    pub fn start(words: &[String]) {
        if let Some(said) = super::tried(words) {
            post(said);
        }
        if let Some(path) = socket(std::env::var_os("HOME")) {
            follow(path, |said| match said {
                Said::Changed => unsafe { spwn_menubar_refresh() },
                Said::Notice(notice) => post(notice),
            });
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
