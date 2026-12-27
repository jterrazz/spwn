#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use std::ffi::{OsStr, OsString};
use std::io::{self, BufRead, BufReader, Read, Write};
use std::os::unix::fs::{MetadataExt, PermissionsExt};
use std::path::{Component, Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::link::connect_within;

// value: where the engine lies in the bundle, under the folder of its resources: `Contents/Resources/bin/spwn-engine`,
// value: a name of no channel, beside the command line `bin/spwn`.
pub const UNDER_RESOURCES: &str = "bin/spwn-engine";

// value: the words that run the program as the engine of this app.
pub const WORDS: [&str; 2] = ["internal", "engine"];

// value: how long the engine has to end after SIGTERM before it is killed.
pub const GRACE: Duration = Duration::from_secs(5);

// value: the status the engine ends with once a restart found its program replaced (`apps/engine/renewed.ts`, `renewal`).
pub const RENEW: i32 = 88;

// value: the line the app asks the engine to quit by: confirmed, since Quit Spwn is the owner's yes, and with no word
// value: that stops a machine, so every machine keeps running.
pub const QUIT: &str = "engine.quit";

const CONNECT: Duration = Duration::from_secs(3);

// value: how long a quit may stay silent: the engine answers once every call it took has answered.
const QUIT_PATIENCE: Duration = Duration::from_secs(10);

const LONGEST: u64 = 64 << 10;

// value: how often an engine asked to end is looked at, for `GRACE` at most: a deadline no wait on a child knows.
const POLL: Duration = Duration::from_millis(50);

// invariant: the engine is the program of the bundle, at an absolute path under its resources, and no program is ever
// invariant: looked up on the PATH. The path is read one name at a time from the root, no link followed: a folder that
// invariant: is not absolute, a name that climbs, a link anywhere on the way or at the program, a program that is no
// invariant: plain file, and a name on the way that others can write, places none.
pub fn bundled(resources: Option<PathBuf>) -> Option<PathBuf> {
    walked(resources, UNDER_RESOURCES).ok()
}

// invariant: another program of the bundle is placed as the engine is, at `under` beneath its resources, by the same
// walk: no link, nothing others can write, never one of the PATH.
pub fn bundled_at(resources: Option<PathBuf>, under: &str) -> Option<PathBuf> {
    walked(resources, under).ok()
}

// value: why a bundle places no engine: a name on the way that others can write, or any other refusal.
#[derive(Debug, PartialEq)]
enum Unplaced {
    Open,
    Other,
}

fn walked(resources: Option<PathBuf>, under: &str) -> Result<PathBuf, Unplaced> {
    let program = resources
        .filter(|folder| folder.is_absolute())
        .ok_or(Unplaced::Other)?
        .join(under);
    let mut walked = PathBuf::new();
    for name in program.components() {
        match name {
            Component::RootDir | Component::Normal(_) => walked.push(name),
            _ => return Err(Unplaced::Other),
        }
        let seen = std::fs::symlink_metadata(&walked).map_err(|_| Unplaced::Other)?;
        if seen.file_type().is_symlink() {
            return Err(Unplaced::Other);
        }
        if seen.permissions().mode() & 0o002 != 0 {
            return Err(Unplaced::Open);
        }
    }
    std::fs::symlink_metadata(&program)
        .ok()
        .filter(|seen| seen.is_file())
        .map(|_| program)
        .ok_or(Unplaced::Other)
}

// value: what the window and the app's output say when the bundle lies under a folder others can write.
pub const OPEN_FOLDER: &str =
    concat!(env!("SPWN_APP"), " starts its engine only from a folder others cannot write: move it to /Applications.");

// invariant: a bundle that places no engine because a name on the way to it is one others can write is said by
// invariant: `OPEN_FOLDER`; one that places its engine, or refuses it for any other reason, is said by none.
pub fn unplaced(resources: Option<PathBuf>) -> Option<&'static str> {
    matches!(walked(resources, UNDER_RESOURCES), Err(Unplaced::Open)).then_some(OPEN_FOLDER)
}

// value: which file a program is: its device and inode, its length and its time of modification (mtime), read with no
// value: link followed. ctime is not read, since an attribute macOS adds changes it; a rewrite in place that keeps the
// value: length and puts the mtime back passes, which only the owner of the file can do, and `bundled` refuses a folder
// value: others can write.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Placed {
    device: u64,
    inode: u64,
    length: u64,
    modified: (i64, i64),
}

pub fn placed(program: &Path) -> Option<Placed> {
    let seen = std::fs::symlink_metadata(program).ok()?;
    Some(Placed {
        device: seen.dev(),
        inode: seen.ino(),
        length: seen.len(),
        modified: (seen.mtime(), seen.mtime_nsec()),
    })
}

// value: the engine started as a child of the app: its process, the write end of its stdin, which the app holds for
// value: as long as it runs, the file it was started from, and the last lines it wrote on its stream of errors.
pub struct Held {
    child: Child,
    pid: u32,
    stdin: Option<ChildStdin>,
    since: Instant,
    from: Option<Placed>,
    said: Arc<Mutex<Vec<String>>>,
}

// value: an engine that ended on its own, as the app keeps it: its pid, by which the refusal it left in its lock is
// value: matched to it, and the last lines of its errors, none when it said none.
#[derive(Clone, Debug, PartialEq)]
pub struct Last {
    pub pid: u32,
    pub said: Option<String>,
}

// value: how many of the last lines of the engine's errors are kept, and how long each may be: a refusal of its start
// value: is told in two lines, what happened then its repair (`apps/engine/opening.ts`, `told`).
pub const KEPT_LINES: usize = 4;
pub const KEPT_LENGTH: usize = 512;

// invariant: the engine's stream of errors is read as bytes to its end, whatever they hold, so the engine never writes
// invariant: to a pipe nobody reads; only its last `KEPT_LINES` lines are kept, each read through at most
// invariant: `KEPT_LENGTH` bytes and one more, the rest of a longer line passed over, then cut to `KEPT_LENGTH` bytes at
// invariant: a character's edge, bytes that are no text read as U+FFFD: an engine that writes much, or a line with no
// invariant: end, holds no memory of the app.
pub fn kept_from(stream: impl Read, said: &Mutex<Vec<String>>) {
    let mut reader = BufReader::new(stream);
    loop {
        let mut line = Vec::new();
        let Ok(read) = (&mut reader).take(KEPT_LENGTH as u64 + 1).read_until(b'\n', &mut line) else {
            return;
        };
        if read == 0 {
            return;
        }
        if line.last() != Some(&b'\n') && read > KEPT_LENGTH && reader.skip_until(b'\n').is_err() {
            return;
        }
        let mut cut = String::from_utf8_lossy(&line).trim_end().to_owned();
        if cut.len() > KEPT_LENGTH {
            let mut end = KEPT_LENGTH;
            while !cut.is_char_boundary(end) {
                end -= 1;
            }
            cut.truncate(end);
        }
        if let Ok(mut kept) = said.lock() {
            kept.push(cut);
            let over = kept.len().saturating_sub(KEPT_LINES);
            kept.drain(..over);
        }
    }
}

// value: how the engine ended when the app ended it: on its own after SIGTERM, or killed once `GRACE` had passed.
#[derive(Debug, PartialEq)]
pub enum Ended {
    Termed,
    Killed,
}

// value: the one PATH the engine is handed: the system's own folders, the PATH launchd hands an app opened from the
// value: Finder, whatever the app was handed.
pub const PATH: &str = "/usr/bin:/bin:/usr/sbin:/sbin";

// value: the folder the engine runs in: the system's root, which only the system writes, so no file of a
// value: configuration is ever laid where the engine reads one.
pub const FOLDER: &str = "/";

// value: the names of the app's environment the engine is handed as the app was handed them.
const PASSED: [&str; 2] = ["HOME", "LANG"];

// value: how often the runtime of the engine collects its memory on its own, in milliseconds. Left to itself it does so
// value: once a second for half a minute each time its memory moved, which wakes the computer some hundred times a second.
pub const COLLECTS: (&str, &str) = ("BUN_GC_TIMER_INTERVAL", "30000");

// invariant: the engine is handed the app's HOME and LANG, where the app has them, the fixed PATH and the pace at which
// invariant: its runtime collects, and nothing else of the app's environment: no `SPWN_` variable, no XDG root, nothing
// invariant: a shell exported reaches it.
pub fn handed<I>(app: I) -> Vec<(OsString, OsString)>
where
    I: IntoIterator<Item = (OsString, OsString)>,
{
    let mut env: Vec<(OsString, OsString)> = app
        .into_iter()
        .filter(|(name, _)| PASSED.iter().any(|passed| name.as_os_str() == OsStr::new(passed)))
        .collect();
    env.sort();
    env.dedup_by(|one, other| one.0 == other.0);
    env.push((OsString::from("PATH"), OsString::from(PATH)));
    env.push((OsString::from(COLLECTS.0), OsString::from(COLLECTS.1)));
    env
}

// invariant: the engine runs on a pipe for stdin, whose write end only the app holds: whatever way the app ends, the
// invariant: pipe closes and the engine ends with it. Its output goes nowhere: the engine writes its own log; its last
// invariant: lines of errors are kept, so a start it refused is said in the window in its own words.
// invariant: It runs in `FOLDER`, with the environment `handed` draws from the app's and nothing else.
pub fn start(program: &Path) -> io::Result<Held> {
    let from = placed(program);
    let mut child = Command::new(program)
        .args(WORDS)
        .env_clear()
        .envs(handed(std::env::vars_os()))
        .current_dir(FOLDER)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()?;
    let stdin = child.stdin.take();
    let said = Arc::new(Mutex::new(Vec::new()));
    if let Some(errors) = child.stderr.take() {
        let kept = Arc::clone(&said);
        thread::spawn(move || kept_from(errors, &kept));
    }
    Ok(Held {
        pid: child.id(),
        child,
        stdin,
        since: Instant::now(),
        from,
        said,
    })
}

impl Held {
    // invariant: SIGTERM first, then a kill once `grace` has passed with the engine still running; the stdin is let
    // invariant: go of last, and the child is always reaped.
    pub fn end(mut self, grace: Duration) -> Ended {
        if let Ok(pid) = libc::pid_t::try_from(self.child.id()) {
            unsafe { libc::kill(pid, libc::SIGTERM) };
        }
        let asked = Instant::now();
        let ended = loop {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                break Ended::Termed;
            }
            if asked.elapsed() >= grace {
                let _ = self.child.kill();
                let _ = self.child.wait();
                break Ended::Killed;
            }
            thread::sleep(POLL);
        };
        self.stdin.take();
        ended
    }
}

// value: the engine the app holds, from its start to its end.
#[derive(Default)]
pub struct Engine {
    held: Mutex<Option<Held>>,
    ending: Condvar,
    closing: AtomicBool,
    quitting: AtomicBool,
    watching: AtomicBool,
    own: OnceLock<Option<Placed>>,
    last: Mutex<Option<Last>>,
    renew: OnceLock<Box<dyn Fn() + Send + Sync>>,
}

impl Held {
    fn said(&self) -> Option<String> {
        let said = self.said.lock().ok()?.join("\n");
        (!said.trim().is_empty()).then_some(said)
    }
}

// value: what a start again says when the engine the bundle places is not the very file the app first started.
const NOT_STARTED: &str = concat!("the engine of the bundle is not the program ", env!("SPWN_APP"), " started");

// value: how long the app waits before it starts its engine again after each end it did not ask, in a row: past the
// last, it starts it no more, and the window says to quit and reopen the app.
pub const AGAIN: [Duration; 5] = [
    Duration::from_secs(1),
    Duration::from_secs(2),
    Duration::from_secs(4),
    Duration::from_secs(8),
    Duration::from_secs(16),
];

impl Engine {
    // invariant: once the app is closing, no engine is held again, so none outlives its exit. Each start clears the
    // invariant: refusal kept before it: the one kept is the engine it replaces, its pid and its words, when that one
    // invariant: ended on its own, and none otherwise.
    pub fn hold(&self, held: Held) {
        let _ = self.own.set(held.from);
        if let Ok(mut slot) = self.held.lock() {
            if self.closing.load(Ordering::SeqCst) {
                drop(slot);
                held.end(GRACE);
                return;
            }
            let replaced = slot.replace(held);
            if let Ok(mut last) = self.last.lock() {
                *last = None;
            }
            if let Some(mut ended) = replaced {
                if matches!(ended.child.try_wait(), Ok(Some(_))) {
                    if let Ok(mut last) = self.last.lock() {
                        *last = Some(Last { pid: ended.pid, said: ended.said() });
                    }
                }
                ended.end(GRACE);
            }
        }
    }

    // value: how long the engine held ran, once it has ended without the app ending it; none while it runs.
    pub fn ended_alone(&self) -> Option<Duration> {
        let mut slot = self.held.lock().ok()?;
        let held = slot.as_mut()?;
        match held.child.try_wait() {
            Ok(Some(_)) => Some(held.since.elapsed()),
            _ => None,
        }
    }

    // value: how the app opens again from the program that replaced it, handed once, before the engine is watched.
    pub fn renews_by(&self, renew: impl Fn() + Send + Sync + 'static) {
        let _ = self.renew.set(Box::new(renew));
    }

    // invariant: the engine asked for the new program only when it ended with `RENEW` and the bundle places, by the same
    // walk as at the app's start, another file than the one first started: this app never starts that file itself.
    fn renewed(&self, resources: &Path) -> bool {
        let asked = self.held.lock().ok().is_some_and(|mut slot| {
            slot.as_mut()
                .and_then(|held| held.child.try_wait().ok().flatten())
                .is_some_and(|status| status.code() == Some(RENEW))
        });
        let own = self.own.get().copied().flatten();
        asked
            && own.is_some()
            && bundled(Some(resources.to_path_buf())).is_some_and(|program| placed(&program) != own)
    }

    // invariant: the app records each quit it asks before it asks it, so the end that follows is the one end the
    // invariant: watch never answers with a start.
    pub fn quit(&self, path: &Path) -> Result<(), String> {
        self.quitting.store(true, Ordering::SeqCst);
        quit(path)
    }

    // invariant: what the engine said last on its stream of errors, once it has ended on its own: the refusal of its
    // invariant: start, in its words. While an engine started again after one that refused runs for less than
    // invariant: `LASTED`, the last refusal is still said, so the reason never flickers out between two starts;
    // invariant: none once one ran that long, when none said
    // invariant: anything, or when the app ended it.
    pub fn refused(&self) -> Option<String> {
        self.ended_last()?.said
    }

    // invariant: the engine whose refusal is said, as `refused` picks it: the one held once it has ended on its own,
    // invariant: or the one it replaced when the one held said nothing and that one did; while an engine started again
    // invariant: runs for less than `LASTED`, the one it replaced; none otherwise.
    pub fn ended_last(&self) -> Option<Last> {
        let mut slot = self.held.lock().ok()?;
        let held = slot.as_mut()?;
        let last = self.last.lock().ok()?.clone();
        if matches!(held.child.try_wait(), Ok(Some(_))) {
            let own = Last { pid: held.pid, said: held.said() };
            return Some(match last {
                Some(last) if own.said.is_none() && last.said.is_some() => last,
                _ => own,
            });
        }
        if held.since.elapsed() >= LASTED {
            return None;
        }
        last
    }

    // invariant: an engine that ended on its own is started again at once, after the owner's gesture, from the program
    // invariant: the bundle places again, only when it is the very file the app first started; the watch is begun
    // invariant: again when it had ended. An engine that runs is left as it is.
    pub fn again(self: &Arc<Self>, resources: &Path) -> Result<(), String> {
        if self.closing.load(Ordering::SeqCst) {
            return Err(String::from(concat!(env!("SPWN_APP"), " is closing")));
        }
        if self.ended_alone().is_some() {
            let program = bundled(Some(resources.to_path_buf()))
                .ok_or_else(|| String::from("the bundle places no engine"))?;
            let own = self.own.get().copied().flatten();
            if own.is_none() || placed(&program) != own {
                return Err(String::from(NOT_STARTED));
            }
            let held = start(&program).map_err(|error| error.to_string())?;
            if held.from != own {
                held.end(GRACE);
                return Err(String::from(NOT_STARTED));
            }
            self.hold(held);
        }
        let engine = Arc::clone(self);
        let resources = resources.to_path_buf();
        thread::spawn(move || watch(&resources, &engine, &AGAIN, LASTED));
        Ok(())
    }

    // invariant: ended once, at the exit of the app; a second exit finds nothing to end.
    pub fn end(&self) -> Option<Ended> {
        self.closing.store(true, Ordering::SeqCst);
        let mut slot = self.held.lock().ok()?;
        self.ending.notify_all();
        let held = slot.take()?;
        drop(slot);
        Some(held.end(GRACE))
    }

    fn held_pid(&self) -> Option<u32> {
        self.held.lock().ok()?.as_ref().map(|held| held.pid)
    }

    // invariant: a wait before a start is cut short by the end of the app: `end` tells it under the lock of the engine
    // invariant: held, which this wait lets go of while it lasts, so the end is never missed. True once it closes.
    fn closed_within(&self, wait: Duration) -> bool {
        let Ok(slot) = self.held.lock() else { return true };
        let _waited = self
            .ending
            .wait_timeout_while(slot, wait, |_| !self.closing.load(Ordering::SeqCst));
        self.closing.load(Ordering::SeqCst)
    }
}

// invariant: the thread sleeps in the system until the child ends, asks nothing meanwhile and holds no lock. The child
// invariant: is left to be reaped by its owner (WNOWAIT), so its pid is no other program's when the owner reads its
// invariant: end. False when the system knows no such child: another thread reaped it first.
fn ended(pid: u32) -> bool {
    loop {
        let mut told: libc::siginfo_t = unsafe { std::mem::zeroed() };
        let options = libc::WEXITED | libc::WNOWAIT;
        if unsafe { libc::waitid(libc::P_PID, pid as libc::id_t, &mut told, options) } == 0 {
            return true;
        }
        if io::Error::last_os_error().kind() != io::ErrorKind::Interrupted {
            return false;
        }
    }
}

// value: how long an engine runs before its end no longer counts in a row: the waits start over after it.
pub const LASTED: Duration = Duration::from_secs(60);

// invariant: an engine that ended after the app asked it to quit is never started again: the watch ends. Every other
// end, by a signal or any status, 0 included, is one the app never asked, and the engine is
// started again after each wait of `again` in turn, its ends counted in
// a row: one after a run of `lasted` or more starts the waits over; an engine started during a wait, by `again`, is
// left as it is. Before each start the program is placed again from
// the bundle's resources, as at the app's start, and must be the very file the app first started, its device, inode,
// length and time of modification; a started program found to be another file is ended at once.
// A bundle that places none, another file, or a start that fails, ends the watch. The app's own end stops the watch
// at once, even during a wait, and past the last wait the engine is started no more. The watch asks nothing while the
// engine runs: it waits on the child itself, whoever started it, and ends when no engine is held. One watch runs at a time: a second one begun while it runs
// ends at once. An engine that ended to have the new program opened ends the watch, and the app opens again.
pub fn watch(resources: &Path, engine: &Engine, again: &[Duration], lasted: Duration) {
    if engine.watching.swap(true, Ordering::SeqCst) {
        return;
    }
    let renewed = watched(resources, engine, again, lasted, start);
    engine.watching.store(false, Ordering::SeqCst);
    if let Some(renew) = engine.renew.get().filter(|_| renewed) {
        renew();
    }
}

// value: the watch with the start it calls handed in: the app hands `start`, and a proof a start that counts its calls,
// so a check that keeps a start from happening is seen by the start it kept from happening. True when it ended for the
// app to open again.
pub fn watched(
    resources: &Path,
    engine: &Engine,
    again: &[Duration],
    lasted: Duration,
    start: impl Fn(&Path) -> io::Result<Held>,
) -> bool {
    let mut waits = again.iter();
    loop {
        let Some(pid) = engine.held_pid() else {
            return false;
        };
        let told = ended(pid);
        if engine.closing.load(Ordering::SeqCst) {
            return false;
        }
        let Some(ran) = engine.ended_alone() else {
            if !told && engine.held_pid() == Some(pid) {
                return false;
            }
            continue;
        };
        if engine.quitting.load(Ordering::SeqCst) {
            return false;
        }
        if engine.renewed(resources) {
            return true;
        }
        if ran >= lasted {
            waits = again.iter();
        }
        let Some(wait) = waits.next() else {
            return false;
        };
        if engine.closed_within(*wait) {
            return false;
        }
        if engine.ended_alone().is_none() {
            continue;
        }
        let Some(program) = bundled(Some(resources.to_path_buf())) else {
            return false;
        };
        let own = engine.own.get().copied().flatten();
        if own.is_none() || placed(&program) != own {
            return false;
        }
        let Ok(held) = start(&program) else {
            return false;
        };
        if held.from != own {
            held.end(GRACE);
            return false;
        }
        engine.hold(held);
    }
}

// invariant: one connection asks `engine.quit`, confirmed and with no input, and waits for the engine's last line; a
// invariant: refusal or a failure is said in the engine's words, and nobody at the socket is said so.
pub fn quit(path: &Path) -> Result<(), String> {
    let mut stream = connect_within(path, CONNECT)
        .map_err(|error| format!("no engine answers at {}: {error}", path.display()))?;
    let _ = stream.set_read_timeout(Some(QUIT_PATIENCE));
    let _ = stream.set_write_timeout(Some(CONNECT));
    let mut asked = json!({ "call": QUIT, "input": {}, "confirmed": true }).to_string();
    asked.push('\n');
    stream
        .write_all(asked.as_bytes())
        .map_err(|error| error.to_string())?;
    let mut reader = BufReader::new(stream);
    loop {
        let mut line = String::new();
        match reader.by_ref().take(LONGEST).read_line(&mut line) {
            Ok(0) => return Err(String::from("the engine closed the quit before it answered")),
            Ok(_) => {
                let told: Value = serde_json::from_str(line.trim_end())
                    .map_err(|_| String::from("the engine answered the quit in a line the app cannot read"))?;
                if told.get("answer").is_some() {
                    return Ok(());
                }
                if let Some(failure) = told.get("failure") {
                    return Err(failure
                        .get("when")
                        .and_then(Value::as_str)
                        .unwrap_or("the engine refused the quit")
                        .to_owned());
                }
            }
            Err(error) => return Err(error.to_string()),
        }
    }
}

#[cfg(test)]
#[path = "engine_child_test.rs"]
mod tests;
