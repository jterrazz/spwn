use std::collections::HashMap;
use std::env;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::Shutdown;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::ipc::Channel;
use tauri::State;

// value: the calls the desktop may read of the engine of this tree: the reads of its gateway, the engine's verdict on
// the extension API it speaks among them, the hypervisor its Settings and its Guide draw, the images its page
// Images lists and its sheet New machine offers (plan amendment 140 (a)), the plan an install's sheet shows before its
// word (plan amendments 143 (b) and 146), and the machines, whose refusal says by its code whether this account holds
// the owner's marker (plan amendment 156, R7).
pub const ASKED: [&str; 9] = [
    "engine.judge",
    "engine.status",
    "hypervisor.show",
    "images.list",
    "machines.list",
    "navigation.read",
    "pages.list",
    "pages.read",
    "plugins.plan",
];

// value: the gestures of a machine's life the place of a machine offers, which no part's page declares, and the two
// switches of the extensions on its home (plan amendment 145 (a), D9). The engine judges each one.
pub const LIFE: [&str; 5] = ["machines.start", "machines.stop", "machines.delete", "extensions.on", "extensions.off"];

// value: the acts of the desktop's own pages, which no part's page declares: an image fetched and one deleted, from
// the page Images and from New machine, and this Mac named, from the Guide (plan amendment 140 (a)). The engine judges
// each one, and asks of each the word its command line asks.
pub const OWN: [&str; 3] = ["images.delete", "images.update", "setup.init"];

// value: the two calls of a machine the window makes through the bundle's own command line, never through the socket:
// a terminal opened on it and one command run there (plan amendment 140 (c)); `machines.rs` runs them, the engine judges
// each as the command line asks it.
pub const REACHED: [&str; 2] = ["machines.exec", "machines.ssh"];

#[path = "acts.generated.rs"]
mod acts;
pub use acts::ACTS;

// value: what a call that acts carries beside its input: the yes, what it is made on, and the name typed to give the
// word, which the engine holds against it. A read carries none.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Word {
    pub confirmed: bool,
    pub target: Option<String>,
    pub typed: Option<String>,
}

impl Word {
    fn carried(&self) -> bool {
        self.confirmed || self.target.is_some() || self.typed.is_some()
    }
}

// value: the place of the engine's socket under the home, as the engine places it.
const UNDER_HOME: &str = ".local/state/spwn-next/engine.sock";

// value: the longest line of the engine read, past which the call is said lost.
const LONGEST: usize = 4 << 20;

const WITHIN: Duration = Duration::from_secs(2);

// value: one line the desktop is told of a call: a line of the engine as it wrote it; `absent`, nobody answers at
// the socket; `lost`, the engine stopped answering in the middle; `ended`, the call has said its last line.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Heard {
    Line { line: String },
    Absent { at: String, said: String },
    Lost { said: String },
    Ended,
}

// value: the calls in flight, by handle, each held so that it can be hung up.
#[derive(Default)]
pub struct Calls {
    next: AtomicU32,
    held: Mutex<HashMap<u32, UnixStream>>,
}

// invariant: the socket is the engine's own place under the home, and no variable moves it.
pub fn socket_path() -> PathBuf {
    PathBuf::from(env::var_os("HOME").unwrap_or_default()).join(UNDER_HOME)
}

// invariant: a call is asked only by one of the names of `ASKED`, `LIFE`, `OWN` or `ACTS`, the acts the pages of the
// program declare, with an input that is an object; a read carries no word, so nothing read is ever confirmed.
pub fn refusal(call: &str, input: &Value, word: &Word) -> Option<String> {
    if !ASKED.contains(&call) && !LIFE.contains(&call) && !OWN.contains(&call) && !ACTS.contains(&call) {
        return Some(format!("{call} is no call this desktop asks the engine"));
    }
    if ASKED.contains(&call) && word.carried() {
        return Some(format!("{call} is a read, and a read carries no word"));
    }
    if !input.is_object() {
        return Some(format!("the input of {call} is not an object"));
    }
    None
}

// invariant: one connection asks one call: its line is written, then every line the engine answers is told as it
// came, until the engine ends the call or the connection breaks. A line longer than `LONGEST` is the call lost.
pub fn ask(path: &Path, call: &str, input: &Value, word: &Word, told: &dyn Fn(Heard) -> bool, held: &dyn Fn(&UnixStream)) {
    let mut stream = match UnixStream::connect(path) {
        Ok(stream) => stream,
        Err(error) => {
            told(Heard::Absent { at: path.display().to_string(), said: error.to_string() });
            return;
        }
    };
    let _ = stream.set_write_timeout(Some(WITHIN));
    held(&stream);
    let mut asked = json!({ "call": call, "input": input });
    if let Some(target) = &word.target {
        asked["target"] = json!(target);
    }
    if word.confirmed {
        asked["confirmed"] = json!(true);
    }
    if let Some(typed) = &word.typed {
        asked["typed"] = json!(typed);
    }
    let mut written = asked.to_string();
    written.push('\n');
    if let Err(error) = stream.write_all(written.as_bytes()) {
        told(Heard::Lost { said: error.to_string() });
        return;
    }
    let mut reader = BufReader::new(stream);
    loop {
        let mut line = String::new();
        match reader.by_ref().take(LONGEST as u64 + 1).read_line(&mut line) {
            Ok(0) => {
                told(Heard::Ended);
                return;
            }
            Ok(_) if line.len() > LONGEST || !line.ends_with('\n') => {
                told(Heard::Lost { said: String::from("the engine wrote a line longer than the desktop reads") });
                return;
            }
            Ok(_) => {
                if !told(Heard::Line { line: line.trim_end().to_owned() }) {
                    return;
                }
            }
            Err(error) => {
                told(Heard::Lost { said: error.to_string() });
                return;
            }
        }
    }
}

impl Calls {
    fn hold(&self, handle: u32, stream: &UnixStream) {
        if let (Ok(mut held), Ok(clone)) = (self.held.lock(), stream.try_clone()) {
            held.insert(handle, clone);
        }
    }

    pub fn hang(&self, handle: u32) {
        if let Some(stream) = self.held.lock().ok().and_then(|mut held| held.remove(&handle)) {
            let _ = stream.shutdown(Shutdown::Both);
        }
    }
}

// invariant: every command runs off the main thread, so an engine that stalls never freezes the window.
#[tauri::command]
pub async fn next_ask(
    calls: State<'_, std::sync::Arc<Calls>>,
    call: String,
    input: Value,
    confirmed: bool,
    target: Option<String>,
    typed: Option<String>,
    channel: Channel<Heard>,
) -> Result<u32, String> {
    let word = Word { confirmed, target, typed };
    if let Some(refused) = refusal(&call, &input, &word) {
        return Err(refused);
    }
    let calls = std::sync::Arc::clone(&calls);
    let handle = calls.next.fetch_add(1, Ordering::Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        let told = |heard: Heard| channel.send(heard).is_ok();
        ask(&socket_path(), &call, &input, &word, &told, &|stream| calls.hold(handle, stream));
        calls.hang(handle);
    });
    Ok(handle)
}

#[tauri::command(async)]
pub fn next_hang(calls: State<'_, std::sync::Arc<Calls>>, handle: u32) {
    calls.hang(handle);
}

#[cfg(test)]
#[path = "next_test.rs"]
mod tests;
