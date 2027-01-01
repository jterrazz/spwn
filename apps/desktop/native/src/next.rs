use std::env;
use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::net::UnixStream;
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::Serialize;
use serde_json::{json, Value};
use tauri::ipc::Channel;
use tauri::State;

// value: the reads used by the Guide, fleet, extensions, checks, rules, upkeep, journal and linked routes.
// invariant: this list is written by hand, name by name: a call is read here only once its contract is marked `reads`
// and some code of the window asks it, and no pattern, prefix or generated list ever adds one.
pub const ASKED: [&str; 38] = [
    "checks.list",
    "checks.run",
    "devices.reach",
    "journal.show",
    "rules.list",
    "settings.levels",
    "upkeep.show",
    "accounts.list",
    "activity.cause",
    "activity.show",
    "automations.list",
    "awake.show",
    "devices.list",
    "devices.show",
    "engine.judge",
    "engine.status",
    "extensions.list",
    "extensions.state",
    "hypervisor.show",
    "images.list",
    "library.list",
    "library.show",
    "machinefile.covered",
    "machinefile.explain",
    "machinefile.list",
    "machinefile.plan",
    "machinefile.preview",
    "machinefile.show",
    "machines.show",
    "machines.list",
    "facts.watch",
    "navigation.read",
    "needs.list",
    "permissions.list",
    "ports.list",
    "servers.list",
    "storage.show",
    "vault.list",
];

// value: the gestures of a machine's life the window offers, which no part's page declares. The engine judges each one.
pub const LIFE: [&str; 3] = ["machines.start", "machines.stop", "machines.delete"];

// value: the acts of the desktop's own, which no part's page declares: an image fetched again, from the Library's
// System images, or deleted by its typed name, and this Mac named, from the Guide. The engine judges each one, and asks of
// each the word its command line asks.
pub const OWN: [&str; 3] = ["images.delete", "images.update", "setup.init"];

// value: the calls of the operations the window follows and cancels: the list it starts from
// and the watch it holds for its whole life, two reads that carry no word, and the cancel of one, an act the window
// value: sends with the owner's plain yes. The two reads carry no word.
pub const OPERATIONS: [&str; 3] = ["operations.list", "operations.watch", "operations.cancel"];

// value: window acts beyond the gestures and the desktop's own. Only automatic deletion needs a yes to turn a rule on.
pub const FLEET_ACTS: [&str; 23] =
    ["extensions.off", "extensions.on", "extensions.unset", "ports.unshare", "devices.link", "rules.choose", "rules.disable", "rules.enable", "settings.refresh", "upkeep.set", "devices.forget", "library.change", "library.new", "machinefile.follow", "machines.edit", "machines.keep", "machines.restart", "servers.disable", "servers.enable", "settings.set", "settings.unset", "sources.remove", "sources.update"];

// value: the call by which the window tells the engine what it read of the permissions macOS says only to it, which
// carries no word. The engine holds it in its memory alone.
pub const TOLD: [&str; 1] = ["permissions.tell"];

// value: the reads of `OPERATIONS`, which carry no word.
const OPERATIONS_READ: [&str; 2] = ["operations.list", "operations.watch"];

// value: the two calls of a machine the window makes through the bundle's own command line, never through the socket:
// a terminal opened on it and one command run there; `machines.rs` runs them, the engine judges
// each as the command line asks it.
#[cfg(test)]
pub const REACHED: [&str; 2] = ["machines.exec", "machines.ssh"];

#[path = "acts.generated.rs"]
mod acts;
pub use acts::ACTS;

// value: the acts the pages of the program declare that the window forms: an account signed in on a machine, this
// Mac kept awake for a term or let sleep again, a Machinefile applied, a machine created, apps updated on a machine,
// and a need met by the call it carries; an account signed out, a job removed, and room freed or a folder moved on a
// machine. Each leaves only while `ACTS` still declares it.
pub const WINDOW_ACTS: [&str; 11] = [
    "accounts.sign-in",
    "accounts.sign-out",
    "automations.remove",
    "awake.keep",
    "awake.off",
    "machinefile.apply",
    "machines.create",
    "needs.fix",
    "plugins.update",
    "storage.free",
    "storage.move",
];

// value: the acts whose plan the window reads before its question, and what each must say: the plan changes nothing and
// carries no word.
pub const PLANNED: [(&str, &[&str]); 12] = [
    ("accounts.sign-out", &["machine", "service"]),
    ("automations.remove", &["label", "machine"]),
    ("devices.forget", &["device"]),
    ("devices.link", &["name"]),
    ("extensions.off", &["extension", "machine"]),
    ("extensions.on", &["extension", "machine"]),
    ("extensions.unset", &["extension", "machine"]),
    ("plugins.update", &["machine", "plugin"]),
    ("ports.unshare", &["machine", "port"]),
    ("servers.enable", &["machine"]),
    ("storage.free", &["machine"]),
    ("storage.move", &["machine", "plugin"]),
];

// value: the one folder This Mac empties, which its owner types.
const CACHE: &str = ".cache";

// value: the acts that destroy or move a thing of a machine, by the input that names the thing: the owner types that
// name, and the machine stays in the input. An update names every app its question showed, and leaves only with the
// mark of the plan drawn there.
const NAMED: [(&str, &str); 3] = [("automations.remove", "label"), ("plugins.update", "plugin"), ("storage.move", "plugin")];

// value: the terms the question « Keep awake » offers, and no other: the longest is a day, the one until an hour is
// value: midnight. They are the `TERMS` of the window's `held.ts`, from which that question is worded.
pub const TERMS: [&str; 4] = ["1h", "4h", "until 0:00", "24h"];

// value: what the input of each act may hold, by the keys the window sends; what the act is made on goes with the word.
// invariant: the door is as narrow as the question it stands behind: a key named here is one the owner was asked about.
pub const HOLDS: [(&str, &[&str]); 43] = [
    ("accounts.sign-in", &["service"]),
    ("accounts.sign-out", &["service"]),
    ("automations.remove", &["label", "machine"]),
    ("awake.keep", &["for"]),
    ("awake.off", &[]),
    ("checks.run", &["machine", "only"]),
    ("devices.forget", &["device"]),
    ("devices.link", &["name"]),
    ("devices.reach", &["device"]),
    ("extensions.off", &["extension", "machine"]),
    ("extensions.on", &["extension", "machine"]),
    ("extensions.unset", &["extension", "machine"]),
    ("images.delete", &["image"]),
    ("images.update", &["image"]),
    ("library.change", &["add", "cpus", "disk", "drop", "extends", "image", "memory", "name", "own", "seen"]),
    ("library.new", &["kind", "name", "seen", "text"]),
    ("machinefile.apply", &["machine", "only", "remove", "seen"]),
    ("machinefile.follow", &["machinefile"]),
    ("machines.create", &["cpus", "disk", "from", "image", "memory", "name", "press", "preview"]),
    ("machines.delete", &["name"]),
    ("machines.edit", &["name"]),
    ("machines.keep", &["machine"]),
    ("machines.restart", &[]),
    ("machines.start", &[]),
    ("machines.stop", &[]),
    ("needs.fix", &["id"]),
    ("operations.cancel", &["id"]),
    ("plugins.update", &["machine", "plugin"]),
    ("ports.unshare", &["port"]),
    ("rules.choose", &["choice", "machine", "rule"]),
    ("rules.disable", &["rule"]),
    ("rules.enable", &["rule"]),
    ("servers.disable", &["by-file"]),
    ("servers.enable", &["machine"]),
    ("settings.refresh", &["name"]),
    ("settings.set", &["all", "name", "seen", "value", "with-machines"]),
    ("settings.unset", &["all", "name", "seen", "with-machines"]),
    ("setup.init", &["name"]),
    ("sources.remove", &["name"]),
    ("sources.update", &["name"]),
    ("storage.free", &["folder"]),
    ("storage.move", &["machine", "plugin"]),
    ("upkeep.set", &["at"]),
];

// value: the two keys of a change of a file of the Library that name several pieces at once, each in a list.
const LISTED: [&str; 2] = ["add", "drop"];

// invariant: an input's value is one word, but the pieces a change of a file adds or drops: a list of words, never empty.
fn worded(call: &str, key: &str, value: &Value) -> bool {
    let word = |one: &Value| one.as_str().is_some_and(|word| !word.trim().is_empty());
    if call == "library.change" && LISTED.contains(&key) {
        return value.as_array().is_some_and(|pieces| !pieces.is_empty() && pieces.iter().all(word));
    }
    word(value)
}

// invariant: the window changes one file of the Library by its name, says at least one thing that changes, and names the
// text it read, so what somebody wrote since is never lost.
fn changes(input: &Value) -> bool {
    let keys = HOLDS.iter().find(|(name, _)| *name == "library.change").map_or(&[][..], |(_, keys)| *keys);
    input.as_object().is_some_and(|fields| {
        fields.iter().all(|(key, value)| keys.contains(&key.as_str()) && worded("library.change", key, value))
            && fields.keys().any(|key| !matches!(key.as_str(), "name" | "own" | "seen"))
    }) && input["name"].as_str().is_some_and(in_library)
        && input.get("seen").is_some()
        && input.get("own").is_none_or(|own| own == "true")
}

// invariant: the window makes one kind of file, a Machinefile, whole, in a folder a person writes in, never in what ships
// with Spwn.
fn makes(input: &Value) -> bool {
    holds(input, &["kind", "name", "text"], &["seen"])
        && input["kind"] == "machinefile"
        && input["name"].as_str().is_some_and(|name| in_library(name) && !name.starts_with("@spwn/"))
}

// value: a plain yes for this Mac itself.
fn local(word: &Word) -> bool {
    word.confirmed && word.typed.is_none() && word.target.as_deref() == Some("This Mac")
}

// invariant: an act leaves with the keys of its row alone, each a text, and with no machine but the one its word names;
// an act with no row never leaves.
fn unasked(call: &str, input: &Value, word: &Word) -> Option<String> {
    let acts = LIFE.contains(&call)
        || OWN.contains(&call)
        || FLEET_ACTS.contains(&call)
        || WINDOW_ACTS.contains(&call)
        || matches!(call, "checks.run" | "devices.reach" | "operations.cancel");
    if !acts {
        return None;
    }
    let Some((_, keys)) = HOLDS.iter().find(|(name, _)| *name == call) else {
        return Some(format!("{call} has no arguments named for this desktop"));
    };
    for (key, value) in input.as_object()? {
        let listed = call == "library.change" && LISTED.contains(&key.as_str());
        if !keys.contains(&key.as_str()) || !(value.is_string() || (listed && worded(call, key, value))) {
            return Some(format!("{call} takes no such {key} from this desktop"));
        }
    }
    if let (Some(machine), Some(target)) = (input["machine"].as_str(), word.target.as_deref()) {
        if machine != target && !NAMED.iter().any(|(name, _)| *name == call) {
            return Some(format!("{call} names two machines"));
        }
    }
    None
}

// value: what a call that acts carries beside its input: the yes, what it is made on, the name typed to give the word,
// which the engine holds against it, and the engine's mark of what the question showed. A read carries none.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Word {
    pub confirmed: bool,
    pub target: Option<String>,
    pub typed: Option<String>,
    pub seen: Option<String>,
}

// value: the acts held by the mark of the one machine they are on, beside what their own input says.
pub const STANDING: [&str; 6] =
    ["machinefile.apply", "machinefile.follow", "rules.choose", "settings.refresh", "settings.set", "settings.unset"];

impl Word {
    fn carried(&self) -> bool {
        self.confirmed || self.target.is_some() || self.typed.is_some() || self.seen.is_some()
    }

    // invariant: the engine's mark of what a question showed goes back only with the word given for what it is of: the
    // invariant: name typed for a machine or an image deleted, or for an image nothing proves; and the word of an act
    // invariant: whose question showed a plan, which never leaves without it. That of a machine goes with the word given
    // invariant: for an act of `STANDING` on it, never for This Mac nor for every machine.
    fn marked(&self, call: &str, input: &Value) -> bool {
        let is_mark = |mark: &str| mark.len() == 16 && mark.bytes().all(|one| matches!(one, b'0'..=b'9' | b'a'..=b'f'));
        if PLANNED.iter().any(|(name, _)| *name == call) {
            return self.seen.as_deref().is_some_and(is_mark);
        }
        if STANDING.contains(&call) {
            let on = if call == "rules.choose" { input["machine"].as_str() } else { self.target.as_deref() };
            let guest = on.is_some_and(|name| !name.trim().is_empty() && name != "This Mac");
            return self.seen.as_deref().is_none_or(|mark| guest && is_mark(mark));
        }
        self.seen.as_deref().is_none_or(|seen| {
            matches!(call, "images.delete" | "images.update" | "machines.delete")
                && self.typed.is_some()
                && is_mark(seen.strip_prefix("doubt:").unwrap_or(seen))
        })
    }

    // value: a yes made on one machine, by its name.
    fn placed(&self) -> bool {
        self.confirmed && self.typed.is_none() && self.target.as_deref().is_some_and(|target| !target.trim().is_empty())
    }

    fn names(&self, input: &Value, key: &str) -> bool {
        !self.confirmed && self.target.as_deref().is_some_and(|target| {
            !target.trim().is_empty()
                && self.typed.as_deref() == Some(target)
                && input.get(key).is_none_or(|value| value.as_str() == Some(target))
        })
    }
}

// invariant: the owner types the name the question shows; the engine is told its own id. When the window says a name
// other than the target was shown, the text typed is held against that name, letter for letter, and only then stands for
// the target; with no other name shown, it is held against the target itself by `refusal`.
pub fn settled(typed: Option<String>, shown: Option<&str>, target: Option<&str>) -> Result<Option<String>, String> {
    match (shown, target) {
        (None, _) => Ok(typed),
        (Some(name), Some(id)) if !name.trim().is_empty() && typed.as_deref() == Some(name) => Ok(Some(id.to_owned())),
        _ => Err(String::from("the name typed is not the name shown")),
    }
}

// value: the place of the engine's socket under the home, as the engine places it: in the state folder of the
// value: channel's leaf, which the build hands the app.
const UNDER_HOME: &str = concat!(".local/state/", env!("SPWN_LEAF"), "/engine.sock");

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

pub use crate::calls::Calls;

// invariant: the socket is the engine's own place under the home, and no variable moves it.
pub fn socket_path() -> PathBuf {
    PathBuf::from(env::var_os("HOME").unwrap_or_default()).join(UNDER_HOME)
}

// invariant: a file the window names is one of the Library, `name` or `@source/name`, never a path of this Mac.
pub fn in_library(file: &str) -> bool {
    let mut names = file.split('/');
    let first = names.next().unwrap_or_default();
    let part = |name: &str| !name.is_empty() && !name.starts_with('.') && !name.contains('\\');
    if let Some(source) = first.strip_prefix('@') {
        part(source) && names.next().is_some_and(part) && names.next().is_none()
    } else {
        part(first) && names.next().is_none()
    }
}

// invariant: an input holds every key it must, no key outside those it may, and no value that is empty or not a word.
fn holds(input: &Value, must: &[&str], may: &[&str]) -> bool {
    input.as_object().is_some_and(|fields| {
        must.iter().all(|key| fields.contains_key(*key))
            && fields.iter().all(|(key, value)| {
                (must.contains(&key.as_str()) || may.contains(&key.as_str()))
                    && value.as_str().is_some_and(|word| !word.trim().is_empty())
            })
    })
}

// value: the word of one press, as the window makes it: sixteen random bytes in hexadecimal.
fn pressed(input: &Value) -> bool {
    input["press"].as_str().is_some_and(|word| word.len() == 32 && word.bytes().all(|one| matches!(one, b'0'..=b'9' | b'a'..=b'f')))
}

// invariant: a machine is made of one image or one file of the Library, with the sizes the sheet drew. A preview goes
// with the word of its press, and never with an image typed over the one it showed.
fn created(input: &Value) -> bool {
    let sizes = ["cpus", "memory", "disk"];
    if input.get("preview").is_some() || input.get("press").is_some() {
        return holds(input, &["name", "from", "preview", "press"], &sizes) && input["from"].as_str().is_some_and(in_library) && pressed(input);
    }
    match input.get("from") {
        Some(from) => holds(input, &["name", "from"], &["image", "cpus", "memory", "disk"]) && from.as_str().is_some_and(in_library),
        None => holds(input, &["name", "image"], &sizes),
    }
}

// invariant: This Mac empties the one folder its owner typed, letter for letter, and any other machine, on a yes alone,
// what its tools build again.
fn frees(input: &Value, word: &Word) -> bool {
    let untyped = Word { typed: None, ..word.clone() };
    untyped.placed() && freed(input, word.target.as_deref()) && word.typed.as_deref() == input.get("folder").and_then(Value::as_str)
}

// value: the form of a free: the one folder of This Mac, or none of another machine.
fn freed(input: &Value, machine: Option<&str>) -> bool {
    match input.get("folder") {
        Some(folder) => machine == Some("This Mac") && folder == CACHE,
        None => machine != Some("This Mac"),
    }
}

// invariant: a plan is read of the acts of `PLANNED` and of a change or a new file of the Library alone, whole and with no
// word, so it never runs what it says. Both files are held by a sum in their input, and their plans have no mark.
pub fn unplanned(call: &str, input: &Value, word: &Word) -> Option<String> {
    if call == "library.change" {
        let whole = changes(input) && !word.carried();
        return (!whole).then(|| format!("the plan of {call} takes only the change it shows, and no word"));
    }
    if call == "library.new" {
        let whole = makes(input) && !word.carried();
        return (!whole).then(|| format!("the plan of {call} takes only the file it shows, and no word"));
    }
    let Some((_, must)) = PLANNED.iter().find(|(name, _)| *name == call) else {
        return Some(format!("{call} is no act this desktop reads the plan of"));
    };
    if word.carried() {
        return Some(format!("the plan of {call} carries no word"));
    }
    let may: &[&str] = if call == "storage.free" { &["folder"] } else { &[] };
    if !holds(input, must, may) || (call == "storage.free" && !freed(input, input["machine"].as_str())) {
        return Some(format!("the plan of {call} takes only what its question names"));
    }
    None
}

// invariant: a call is asked only by one of the names of `ASKED`, `LIFE`, `OWN`, `OPERATIONS`, `TOLD`, `FLEET_ACTS`, or
// `WINDOW_ACTS` while the pages of the program declare it in `ACTS`, with an input that is an object; a read and a tell
// invariant: carry no word. Window acts take only the form of approval their contract permits.
pub fn refusal(call: &str, input: &Value, word: &Word) -> Option<String> {
    if call == "machines.rebuild" {
        return Some("Not available yet.".into());
    }
    if !ASKED.contains(&call)
        && !LIFE.contains(&call)
        && !OWN.contains(&call)
        && !OPERATIONS.contains(&call)
        && !TOLD.contains(&call)
        && !FLEET_ACTS.contains(&call)
        && !(WINDOW_ACTS.contains(&call) && ACTS.contains(&call))
    {
        return Some(format!("{call} is no call this desktop asks the engine"));
    }
    if TOLD.contains(&call) && word.carried() {
        return Some(format!("{call} carries no word"));
    }
    if (ASKED.contains(&call) || OPERATIONS_READ.contains(&call)) && word.carried() {
        return Some(format!("{call} is a read, and a read carries no word"));
    }
    if !input.is_object() {
        return Some(format!("the input of {call} is not an object"));
    }
    if call == "machinefile.explain" {
        let library = input["file"].as_str().is_some_and(in_library);
        let built_in = input["file"].as_str().is_some_and(|file| file.starts_with("@spwn/"));
        let preview = match input["key"].as_str() {
            Some("image" | "size") => true,
            Some("plugins" | "packs") => built_in,
            _ => false,
        };
        if !library || input["machine"] != "This Mac" || !preview || input.as_object().is_none_or(|fields| fields.len() != 3) {
            return Some(String::from("Only Library sizes, images and built-in tool lists can be read"));
        }
    }
    if call == "machinefile.preview"
        && !(input["machinefile"].as_str().is_some_and(in_library) && holds(input, &["machinefile", "system"], &["release"]))
    {
        return Some(String::from("Only a Machinefile of the Library can be previewed"));
    }
    if call == "machinefile.show" && !(input["machinefile"].as_str().is_some_and(in_library) && holds(input, &["machinefile"], &[])) {
        return Some(String::from("Only a Machinefile of the Library can be shown"));
    }
    if call == "machinefile.covered" && !(holds(input, &["machine", "preview", "press"], &[]) && pressed(input)) {
        return Some(String::from("Only the preview of one press can be compared"));
    }
    if let Some(refused) = unasked(call, input, word) {
        return Some(refused);
    }
    if !word.marked(call, input) {
        return Some(format!("{call} goes only with the mark its question showed"));
    }
    if call == "rules.enable" && matches!(input["rule"].as_str(), Some("old-benches" | "images")) {
        let local_yes = word.confirmed && word.typed.is_none() && word.target.is_none();
        return (!local_yes).then(|| format!("{call} requires the matching approval"));
    }
    if matches!(call, "rules.enable" | "upkeep.set") {
        return word.carried().then(|| format!("{call} carries no word"));
    }
    if call == "machines.create" {
        if !word.confirmed {
            return Some(String::from("machines.create requires confirmation"));
        }
        if word.target.is_some() {
            return Some(String::from("machines.create takes no target"));
        }
        if !created(input) {
            return Some(String::from("machines.create takes only what the sheet showed"));
        }
    }
    let valid = match call {
        "devices.forget" => word.names(input, "device"),
        "awake.keep" => local(word) && input["for"].as_str().is_some_and(|term| TERMS.contains(&term)),
        "awake.off" => local(word),
        "images.delete" => word.names(input, "image"),
        "images.update" if word.typed.is_some() => word.seen.is_some() && word.names(input, "image"),
        "machines.keep" => word.confirmed && word.typed.is_none() && word.target.as_deref().is_some_and(|target| {
            !target.trim().is_empty() && input.get("machine").is_none_or(|value| value.as_str() == Some(target))
        }),
        "machines.edit" => holds(input, &["name"], &[]) && word.placed(),
        "machines.delete" => word.names(input, "name"),
        "accounts.sign-out" => holds(input, &["service"], &[]) && word.placed(),
        "ports.unshare" => holds(input, &["port"], &[]) && word.placed(),
        "extensions.off" | "extensions.on" | "extensions.unset" => {
            holds(input, &["extension", "machine"], &[]) && word.confirmed && word.typed.is_none() && word.target.is_none()
        }
        "automations.remove" | "plugins.update" | "storage.move" => {
            holds(input, &["machine"], &[])
                && NAMED.iter().any(|(name, key)| *name == call && word.names(input, key))
        }
        "storage.free" => frees(input, word),
        "servers.disable" => holds(input, &["by-file"], &[]) && input["by-file"] == "true" && word.placed(),
        "library.change" => changes(input) && word.confirmed && word.typed.is_none() && word.target.is_none(),
        "library.new" => {
            makes(input) && input.get("seen").is_some() && word.confirmed && word.typed.is_none() && word.target.is_none()
        }
        "sources.remove" => holds(input, &["name"], &[]) && word.confirmed && word.typed.is_none(),
        "servers.enable" => word.names(input, "machine"),
        "machinefile.apply" if input.get("remove").is_some() => {
            if input["remove"] != "true" {
                false
            } else if let Some(seen) = input.get("seen") {
                seen.as_str().is_some_and(|digest| !digest.trim().is_empty()) && word.names(input, "machine")
            } else {
                !word.carried() && input["machine"].as_str().is_some_and(|name| !name.trim().is_empty())
            }
        }
        "machines.stop" | "operations.cancel" => word.confirmed && word.typed.is_none(),
        _ if FLEET_ACTS.contains(&call) || WINDOW_ACTS.contains(&call) => word.confirmed && word.typed.is_none(),
        _ => true,
    };
    (!valid).then(|| format!("{call} requires the matching approval"))
}

// invariant: one connection asks one call: its line is written, then every line the engine answers is told as it
// came, until the engine ends the call or the connection breaks. A line longer than `LONGEST` is the call lost.
pub fn ask(path: &Path, call: &str, input: &Value, word: &Word, told: &dyn Fn(Heard) -> bool, held: &dyn Fn(&UnixStream)) {
    let mut asked = json!({ "call": call, "input": input });
    if let Some(target) = &word.target {
        asked["target"] = json!(target);
    }
    if word.confirmed {
        asked["confirmed"] = json!(true);
    }
    // invariant: the engine frees on a yes, so the folder typed is held here and goes no further.
    if let Some(typed) = word.typed.as_ref().filter(|_| call != "storage.free") {
        asked["typed"] = json!(typed);
    }
    if let Some(seen) = &word.seen {
        asked["seen"] = json!(seen);
    }
    send(path, &asked, told, held);
}

// invariant: a plan is asked with no word, and an engine whose call has no plan refuses it, never runs it.
pub fn plan(path: &Path, call: &str, input: &Value, told: &dyn Fn(Heard) -> bool, held: &dyn Fn(&UnixStream)) {
    send(path, &json!({ "call": call, "input": input, "planned": true }), told, held);
}

fn send(path: &Path, asked: &Value, told: &dyn Fn(Heard) -> bool, held: &dyn Fn(&UnixStream)) {
    let mut stream = match UnixStream::connect(path) {
        Ok(stream) => stream,
        Err(error) => {
            told(Heard::Absent { at: path.display().to_string(), said: error.to_string() });
            return;
        }
    };
    let _ = stream.set_write_timeout(Some(WITHIN));
    held(&stream);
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

// invariant: every command runs off the main thread, so an engine that stalls never freezes the window.
#[tauri::command]
pub async fn next_ask(
    calls: State<'_, std::sync::Arc<Calls>>,
    call: String,
    input: Value,
    confirmed: bool,
    target: Option<String>,
    typed: Option<String>,
    shown: Option<String>,
    planned: Option<bool>,
    seen: Option<String>,
    channel: Channel<Heard>,
) -> Result<u32, String> {
    let typed = settled(typed, shown.as_deref(), target.as_deref())?;
    let word = Word { confirmed, target, typed, seen };
    let planned = planned == Some(true);
    if let Some(refused) = if planned { unplanned(&call, &input, &word) } else { refusal(&call, &input, &word) } {
        return Err(refused);
    }
    let calls = std::sync::Arc::clone(&calls);
    let handle = calls.reserve(&call)?;
    tauri::async_runtime::spawn_blocking(move || {
        let told = |heard: Heard| channel.send(heard).is_ok();
        let held = |stream: &UnixStream| calls.hold(handle, stream);
        if planned {
            plan(&socket_path(), &call, &input, &told, &held);
        } else {
            ask(&socket_path(), &call, &input, &word, &told, &held);
        }
        calls.hang(handle);
    });
    Ok(handle)
}

#[tauri::command(async)]
pub fn next_hang(calls: State<'_, std::sync::Arc<Calls>>, handle: u32) {
    calls.hang(handle);
}

#[cfg(any(test, target_os = "macos"))]
pub mod quit {
    use std::path::Path;
    use std::sync::Mutex;
    use std::time::Duration;

    use serde_json::{json, Value};

    use super::{ask, Heard, Word, OPERATIONS};

    // value: the event the window hears when a quit waits for its answer, with the labels of what runs.
    #[cfg(target_os = "macos")]
    pub const QUIT_ASKED: &str = "spwn-quit-asked";

    // value: the states of an operation that has not ended.
    const UNENDED: [&str; 3] = ["queued", "running", "cancelling"];

    // invariant: the operations a quit would cut are read from the engine's own list, `operations.list`: the label of each
    // one that has not ended, in its order; a line that is no list of them names none.
    pub fn unended(line: &str) -> Vec<String> {
        let Ok(read) = serde_json::from_str::<Value>(line) else { return Vec::new() };
        let Some(operations) = read.pointer("/answer/operations").and_then(Value::as_array) else { return Vec::new() };
        operations
            .iter()
            .filter(|one| one.get("state").and_then(Value::as_str).is_some_and(|state| UNENDED.contains(&state)))
            .filter_map(|one| one.get("label").and_then(Value::as_str).map(str::to_owned))
            .collect()
    }

    // value: how long a quit waits for the engine to say what runs; past it, the engine has said nothing the app could name.
    pub const QUIT_PATIENCE: Duration = Duration::from_secs(2);

    // value: what the window names when the engine said nothing of what runs within the patience, the app named as its
    // value: channel's build names it.
    pub const UNSAID: &str = concat!("what ", env!("SPWN_APP"), " runs now: the engine did not say in time");

    // value: what a quit the owner did not confirm does once the engine was asked: quit, or ask the owner in the window,
    // naming what runs.
    #[derive(Clone, Debug, PartialEq)]
    pub enum Quitted {
        Quit,
        Ask(Vec<String>),
    }

    // invariant: before a quit the owner did not confirm against them, the engine is asked what runs, as the window asks
    // it, within `QUIT_PATIENCE` (an engine that takes the call and never answers never
    // holds a quit): an engine that is not there, or names nothing, is quit; one that names what runs asks the owner. One
    // silent in time is asked `engine.quit` with no word, which never cancels anything: what its
    // refusal names is asked in the window, one that names nothing is quit, and one silent again asks the owner, `UNSAID`.
    pub fn quitting(path: &Path) -> Quitted {
        quitting_within(path, QUIT_PATIENCE)
    }

    pub fn quitting_within(path: &Path, patience: Duration) -> Quitted {
        let running = match listed_within(path, patience) {
            Some(running) => running,
            None => match unconfirmed_within(path, patience) {
                Some(running) => running,
                None => vec![String::from(UNSAID)],
            },
        };
        if running.is_empty() {
            Quitted::Quit
        } else {
            Quitted::Ask(running)
        }
    }

    // value: the words before the operations an end cancels, as the engine's question names them (`ending.ts`).
    const CANCELLING: &str = "each told it was interrupted: ";

    // invariant: the operations an unconfirmed quit's refusal names, each after `CANCELLING`, split on ", ": a refusal that
    // names none, any other answer, or an engine that is not there names nothing; none heard when it said no line in time.
    fn unconfirmed_within(path: &Path, patience: Duration) -> Option<Vec<String>> {
        let answered = Mutex::new(None);
        ask(path, "engine.quit", &json!({}), &Word::default(), &|heard| {
            let named = match heard {
                Heard::Line { line } => Some(cancelled(&line)),
                Heard::Absent { .. } => Some(Vec::new()),
                Heard::Lost { .. } | Heard::Ended => None,
            };
            if let Ok(mut held) = answered.lock() {
                *held = named;
            }
            false
        }, &|stream| {
            let _ = stream.set_read_timeout(Some(patience));
        });
        answered.into_inner().unwrap_or_default()
    }

    fn cancelled(line: &str) -> Vec<String> {
        let Ok(read) = serde_json::from_str::<Value>(line) else { return Vec::new() };
        let Some(says) = read.pointer("/failure/says").and_then(Value::as_str) else { return Vec::new() };
        says.split_once(CANCELLING)
            .map(|(_, named)| named.split(", ").filter(|one| !one.is_empty()).map(str::to_owned).collect())
            .unwrap_or_default()
    }

    // value: what the engine's list names within the patience: none heard when it took the call and said no line in time;
    // an engine that is not there names nothing.
    fn listed_within(path: &Path, patience: Duration) -> Option<Vec<String>> {
        let answered = Mutex::new(None);
        ask(path, OPERATIONS[0], &json!({}), &Word::default(), &|heard| {
            let named = match heard {
                Heard::Line { line } => Some(unended(&line)),
                Heard::Absent { .. } => Some(Vec::new()),
                Heard::Lost { .. } | Heard::Ended => None,
            };
            if let Ok(mut held) = answered.lock() {
                *held = named;
            }
            false
        }, &|stream| {
            let _ = stream.set_read_timeout(Some(patience));
        });
        answered.into_inner().unwrap_or_default()
    }
}

// invariant: the window's "Cancel and quit" is the owner's yes to quit while operations run: the engine is asked to
// quit, confirmed, which cancels them and tells each asker it was interrupted, then the app exits.
#[tauri::command(async)]
pub fn next_quit(app: tauri::AppHandle, engine: State<'_, std::sync::Arc<crate::engine_child::Engine>>) {
    let _ = engine.quit(&socket_path());
    app.exit(0);
}

#[cfg(test)]
#[path = "next_test.rs"]
mod tests;
