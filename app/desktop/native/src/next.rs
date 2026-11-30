use std::collections::HashMap;
use std::env;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::Shutdown;
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::ipc::Channel;
use tauri::State;

// value: the calls the desktop may ask of the engine of this tree: the reads of its gateway, the engine's verdict on
// the extension API it speaks among them. They are asked with no word and on no thing.
pub const ASKED: [&str; 5] = ["engine.judge", "engine.status", "navigation.read", "pages.list", "pages.read"];

// value: the calls a button of a page of the engine may make: the acts of Storage, Sign-ins, Ports and Permissions.
// Each is made with the word the owner gave in the sheet, and the engine judges that word.
pub const ACTS: [&str; 8] = [
    "accounts.sign-in",
    "accounts.sign-out",
    "permissions.ask",
    "ports.share",
    "ports.unshare",
    "storage.erase",
    "storage.free",
    "storage.move",
];

// value: what the owner answered in the sheet before a call: nothing asked, a yes, or a name typed. The desktop
// carries the name as typed, and never says it matched: the engine matches it.
#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Answered {
    #[default]
    None,
    Yes,
    Name { name: String },
}

// value: how one call is asked: the word the owner gave, and the thing its button was made on, when it was made on one.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Form {
    pub answered: Answered,
    pub target: Option<String>,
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

// invariant: a call is asked only by one of the names of `ASKED` or `ACTS`, with an input that is an object. A read is
// asked with no word and on no thing; an act may carry both, and a name typed is never empty.
pub fn refusal(call: &str, input: &Value, form: &Form) -> Option<String> {
    let read = ASKED.contains(&call);
    if !read && !ACTS.contains(&call) {
        return Some(format!("{call} is no call this desktop asks the engine"));
    }
    if !input.is_object() {
        return Some(format!("the input of {call} is not an object"));
    }
    if read && *form != Form::default() {
        return Some(format!("{call} is a read, asked with no word and on no thing"));
    }
    if matches!(&form.answered, Answered::Name { name } if name.is_empty()) {
        return Some(format!("no name was typed for {call}"));
    }
    None
}

// value: the line that asks a call: its name and input, the thing it was made on, and the word given: `confirmed` for
// a yes, `typed` for a name, which the engine matches. It never says `named`: only a face that matched says that.
pub fn line(call: &str, input: &Value, form: &Form) -> String {
    let mut asked = json!({ "call": call, "input": input });
    if let Some(target) = &form.target {
        asked["target"] = json!(target);
    }
    match &form.answered {
        Answered::None => {}
        Answered::Yes => asked["confirmed"] = json!(true),
        Answered::Name { name } => asked["typed"] = json!(name),
    }
    let mut written = asked.to_string();
    written.push('\n');
    written
}

// invariant: one connection asks one call: its line is written, then every line the engine answers is told as it
// came, until the engine ends the call or the connection breaks. A line longer than `LONGEST` is the call lost.
pub fn ask(path: &Path, call: &str, input: &Value, form: &Form, told: &dyn Fn(Heard) -> bool, held: &dyn Fn(&UnixStream)) {
    let mut stream = match UnixStream::connect(path) {
        Ok(stream) => stream,
        Err(error) => {
            told(Heard::Absent { at: path.display().to_string(), said: error.to_string() });
            return;
        }
    };
    let _ = stream.set_write_timeout(Some(WITHIN));
    held(&stream);
    if let Err(error) = stream.write_all(line(call, input, form).as_bytes()) {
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
    answered: Answered,
    target: Option<String>,
    channel: Channel<Heard>,
) -> Result<u32, String> {
    let form = Form { answered, target };
    if let Some(refused) = refusal(&call, &input, &form) {
        return Err(refused);
    }
    let calls = std::sync::Arc::clone(&calls);
    let handle = calls.next.fetch_add(1, Ordering::Relaxed);
    tauri::async_runtime::spawn_blocking(move || {
        let told = |heard: Heard| channel.send(heard).is_ok();
        ask(&socket_path(), &call, &input, &form, &told, &|stream| calls.hold(handle, stream));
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
