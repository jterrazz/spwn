#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use std::ffi::CString;
use std::fs::File;
use std::io::Read;
use std::os::fd::FromRawFd;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::MetadataExt;
use std::path::Path;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;
use serde_json::Value;

use crate::engine_child::{kept_from, Engine};

// value: the name of the engine's lock in its folder of state, where a start it refused once it held the lock leaves
// value: its refusal (`app/engine/marked.ts`, `refusedIn`).
pub const LOCK: &str = "engine.lock";

// value: the engine's memory in its folder of state, and the two files SQLite keeps beside it.
pub const MEMORY: &str = "memory.db";
const BESIDE: [&str; 2] = ["-wal", "-shm"];

// value: the codes of the refusals the window offers a fresh memory for: a memory of a shape the build does not bring
// value: forward, and one of an earlier release a release could not bring forward, left as it was beside its copy.
pub const OTHER_SHAPE: &str = "memory.other-shape";
pub const UNMIGRATED: &str = "memory.unmigrated";

// value: the most of the lock read: a refusal is one line of a few hundred bytes.
const LONGEST: u64 = 64 << 10;

// value: the first bytes of a database of SQLite, and where its header keeps the stamp of the program that shaped it.
const SQLITE: &[u8; 16] = b"SQLite format 3\0";
const STAMP_AT: usize = 60;

// value: why the engine is not running: the engine's own words, the last lines it wrote on its stream of errors or,
// value: when none came, its refusal as it left it in its lock; the code of that refusal, when it left one, which the
// value: window is never handed; and whether a fresh memory repairs it, which the window is handed.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Refusal {
    pub said: String,
    #[serde(skip)]
    pub code: Option<String>,
    pub fresh: bool,
}

// value: a refusal as an engine left it in its lock: its code, what happened, its subject and its repair.
#[derive(Clone, Debug, PartialEq)]
pub struct Marked {
    pub code: String,
    pub when: String,
    pub subject: String,
    pub repair: String,
}

// invariant: a file of the folder is opened to be read, never through a link, never made; none when it is not a
// invariant: regular file of this user's.
fn opened(path: &Path) -> Option<File> {
    let named = CString::new(path.as_os_str().as_bytes()).ok()?;
    let fd = unsafe { libc::open(named.as_ptr(), libc::O_RDONLY | libc::O_NOFOLLOW | libc::O_CLOEXEC) };
    if fd < 0 {
        return None;
    }
    let file = unsafe { File::from_raw_fd(fd) };
    let seen = file.metadata().ok()?;
    (seen.is_file() && seen.uid() == unsafe { libc::getuid() }).then_some(file)
}

fn text(of: &Value, name: &str) -> Option<String> {
    of.get(name)?.as_str().map(str::to_owned)
}

// invariant: the refusal left in the lock is read as the engine of `pid` left it: the first line of the lock, one
// invariant: object of JSON with that pid and a refusal of four texts; anything else, a pid written by an engine that
// invariant: ran, or a refusal another engine left, is none, so an old refusal is never said for a later end.
pub fn marked(state: &Path, pid: u32) -> Option<Marked> {
    let (by, marked) = left(state)?;
    (by == u64::from(pid)).then_some(marked)
}

// value: the refusal left in the lock, with the pid of the engine that left it: the first line of the lock, one object
// value: of JSON with a pid and a refusal of four texts; none otherwise.
fn left(state: &Path) -> Option<(u64, Marked)> {
    let mut read = String::new();
    opened(&state.join(LOCK))?.take(LONGEST).read_to_string(&mut read).ok()?;
    let line: Value = serde_json::from_str(read.lines().next()?).ok()?;
    let pid = line.get("pid")?.as_u64()?;
    let refused = line.get("refused")?;
    Some((
        pid,
        Marked {
            code: text(refused, "code")?,
            when: text(refused, "when")?,
            subject: text(refused, "subject")?,
            repair: text(refused, "repair")?,
        },
    ))
}

// value: a text as the app keeps it when an engine writes it whole on its stream of errors.
fn kept_of(text: &str) -> String {
    let said = Mutex::new(Vec::new());
    kept_from(text.as_bytes(), &said);
    said.into_inner().unwrap_or_default().join("\n")
}

// invariant: a lock nobody holds is the lock of the last engine that took it, so the refusal left there is that
// invariant: engine's own; it is read for an engine of another pid only when no engine holds the lock now and that
// invariant: engine said the very words the refusal tells, cut as the app keeps them (`kept_of`): a refused engine
// invariant: the app started again leaves its own pid,
// invariant: and the same refusal (PREVIEW-FIX, the preview of 2026-12-06's finding 1). A lock held, or other words,
// invariant: read none.
fn left_unheld(state: &Path, said: Option<&str>) -> Option<Marked> {
    let (_, marked) = left(state)?;
    if said? != kept_of(&told(&marked)) {
        return None;
    }
    locked(state).ok()?;
    Some(marked)
}

// value: a refusal left in the lock, said as the engine says it on its stream of errors (`app/engine/opening.ts`,
// value: `told`): what happened, its subject, then its repair.
pub fn told(marked: &Marked) -> String {
    let subject = if marked.subject.is_empty() { String::new() } else { format!(": {}", marked.subject) };
    format!("{}{subject}\n  repair: {}", marked.when, marked.repair)
}

// invariant: the refusal of the engine that ended on its own, as `Engine::ended_last` picks it: its words, or the
// invariant: words of the refusal it left in its lock when it wrote none on its stream of errors, and the code it left
// invariant: there, or the same refusal left in a lock nobody holds (`left_unheld`), `fresh` by that code alone, never by
// invariant: its words; none when it left neither.
pub fn refusal(engine: &Engine, state: &Path) -> Option<Refusal> {
    let last = engine.ended_last()?;
    let marked = marked(state, last.pid).or_else(|| left_unheld(state, last.said.as_deref()));
    let said = last.said.or_else(|| marked.as_ref().map(told))?;
    let code = marked.map(|marked| marked.code);
    let fresh = matches!(code.as_deref(), Some(OTHER_SHAPE | UNMIGRATED));
    Some(Refusal { said, code, fresh })
}

// value: a time as the name of a file says it, in UTC, to the second: `20261206T101500Z`.
pub fn stamped(at: SystemTime) -> String {
    let seconds = at.duration_since(UNIX_EPOCH).map(|since| since.as_secs()).unwrap_or(0);
    let days = i64::try_from(seconds / 86_400).unwrap_or(0);
    let within = seconds % 86_400;
    let shifted = days + 719_468;
    let era = shifted.div_euclid(146_097);
    let of_era = shifted.rem_euclid(146_097);
    let year_of_era = (of_era - of_era / 1_460 + of_era / 36_524 - of_era / 146_096) / 365;
    let of_year = of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let shifted_month = (5 * of_year + 2) / 153;
    let day = of_year - (153 * shifted_month + 2) / 5 + 1;
    let month = if shifted_month < 10 { shifted_month + 3 } else { shifted_month - 9 };
    let year = year_of_era + era * 400 + i64::from(month <= 2);
    format!(
        "{year:04}{month:02}{day:02}T{:02}{:02}{:02}Z",
        within / 3_600,
        within % 3_600 / 60,
        within % 60
    )
}

// value: the shape a memory is stamped with, as its name says it: `shape-<the stamp of its header>`, or
// value: `shape-unknown` for a file that is no database of SQLite.
pub fn shape_of(memory: &mut File) -> String {
    let mut header = [0_u8; 100];
    if memory.read_exact(&mut header).is_err() || &header[..SQLITE.len()] != SQLITE {
        return String::from("shape-unknown");
    }
    let stamp = u32::from_be_bytes([header[STAMP_AT], header[STAMP_AT + 1], header[STAMP_AT + 2], header[STAMP_AT + 3]]);
    format!("shape-{stamp}")
}

// value: the lock of the engine's place, taken by the app for as long as it moves the memory, so no engine opens it
// value: meanwhile; let go when dropped.
struct Locked {
    _held: File,
}

// invariant: the lock is the engine's own file, taken exclusive and never waited for: an engine that holds it is
// invariant: running, and nothing is moved under it.
fn locked(state: &Path) -> Result<Locked, String> {
    let file = opened(&state.join(LOCK))
        .ok_or_else(|| format!("{}: the engine's lock could not be read, so nothing was moved", state.display()))?;
    let fd = std::os::fd::AsRawFd::as_raw_fd(&file);
    if unsafe { libc::flock(fd, libc::LOCK_EX | libc::LOCK_NB) } != 0 {
        return Err(String::from("the engine holds its memory now, so nothing was moved"));
    }
    Ok(Locked { _held: file })
}

// invariant: the memory is set aside, never deleted and never written over: under the engine's lock, `memory.db` and
// invariant: the two files SQLite keeps beside it each take a new name in the same folder, `memory.db.<shape>.<time>
// invariant: .bak` and that name with their ending, by a link made where nothing stands, then the old name taken away
// invariant: once every link is made; a file that is a link, or not this user's, or a new name taken, moves nothing,
// invariant: the links made before it taken away again, each a second name of a file that keeps its first. The name
// invariant: `memory.db` took is answered.
pub fn set_aside(state: &Path, at: SystemTime) -> Result<String, String> {
    let held = locked(state)?;
    let mut memory = opened(&state.join(MEMORY))
        .ok_or_else(|| format!("{}: no memory of its own stands there, so nothing was moved", state.join(MEMORY).display()))?;
    let aside = format!("{MEMORY}.{}.{}.bak", shape_of(&mut memory), stamped(at));
    let mut moving = vec![(String::from(MEMORY), aside.clone())];
    for ending in BESIDE {
        let name = format!("{MEMORY}{ending}");
        if std::fs::symlink_metadata(state.join(&name)).is_ok() {
            opened(&state.join(&name))
                .ok_or_else(|| format!("{}: not a file of this user's, so nothing was moved", state.join(&name).display()))?;
            moving.push((name, format!("{aside}{ending}")));
        }
    }
    for (made, (name, to)) in moving.iter().enumerate() {
        if let Err(error) = std::fs::hard_link(state.join(name), state.join(to)) {
            for (_, undone) in &moving[..made] {
                let _ = std::fs::remove_file(state.join(undone));
            }
            return Err(format!("{}: {error}, so nothing was moved", state.join(to).display()));
        }
    }
    for (name, _) in &moving {
        std::fs::remove_file(state.join(name)).map_err(|error| format!("{}: {error}", state.join(name).display()))?;
    }
    drop(held);
    Ok(aside)
}

#[cfg(test)]
#[path = "refusal_test.rs"]
mod tests;
