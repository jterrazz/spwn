use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{json, Value};

use crate::machines::opened;
use crate::next::{ask, in_library, socket_path, Heard, Word};

// value: the read the engine answers the path of a file of the owner's by, and how long it may take. It is in no list
// of `next.rs`, so no page reads that path through it.
pub const EDIT: &str = "library.edit";
pub const WITHIN: Duration = Duration::from_secs(10);

// value: the path the engine answered, or why it has none to open, in its own words.
pub fn path_of(line: &str) -> Result<String, String> {
    let read: Value = serde_json::from_str(line).unwrap_or_default();
    let said = |at: &str| read.pointer(at).and_then(Value::as_str).filter(|one| !one.is_empty()).map(str::to_owned);
    if let Some(path) = said("/answer/path") {
        return Ok(path);
    }
    let when = said("/failure/when").unwrap_or_else(|| String::from("the engine did not say where this file is"));
    Err(said("/failure/subject").map_or(when.clone(), |subject| format!("{when}: {subject}")))
}

// invariant: a file is opened as text by the editor macOS opens text with, and only an absolute path to a file of the
// Library's own kind, so nothing opened here ever runs.
pub fn text_words(path: &str) -> Result<Vec<String>, String> {
    let plain = path.starts_with('/') && path.ends_with(".yaml") && !path.contains(['\n', '\0']);
    if !plain {
        return Err(String::from("the path of this file cannot be handed to an editor"));
    }
    Ok(vec![String::from("-t"), path.to_owned()])
}

// invariant: the engine alone says where a file is: a name that is none of the Library asks it nothing.
pub fn placed(socket: &Path, name: &str, within: Duration) -> Result<String, String> {
    if !in_library(name) {
        return Err(format!("{name} is no name of a file of the Library"));
    }
    let heard = Mutex::new(Err(String::from("the engine did not say in time where this file is")));
    ask(socket, EDIT, &json!({ "name": name }), &Word::default(), &|told| {
        let said = match told {
            Heard::Line { line } => path_of(&line),
            Heard::Absent { .. } => Err(String::from("the engine is not there to ask")),
            Heard::Lost { .. } | Heard::Ended => return false,
        };
        if let Ok(mut held) = heard.lock() {
            *held = said;
        }
        false
    }, &|stream| {
        let _ = stream.set_read_timeout(Some(within));
    });
    heard.into_inner().unwrap_or_else(|_| Err(String::from("the engine's answer was lost")))
}

// invariant: the window names a file of the Library and never a path, and the file is opened, not written.
#[tauri::command(async)]
pub fn files_edit(name: String) -> Result<(), String> {
    opened(&text_words(&placed(&socket_path(), &name, WITHIN)?)?, "The editor")
}

#[cfg(test)]
#[path = "files_test.rs"]
mod tests;
