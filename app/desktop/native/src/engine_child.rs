#![cfg_attr(not(target_os = "macos"), allow(dead_code))]

use std::io::{self, BufRead, BufReader, Read, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::{Component, Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use crate::relay::connect_within;

// value: where the engine lies in the bundle, under the folder of its resources: `Contents/Resources/bin/spwn-next`.
pub const UNDER_RESOURCES: &str = "bin/spwn-next";

// value: the words that run the program as the engine of this app.
pub const WORDS: [&str; 2] = ["internal", "engine"];

// value: how long the engine has to end after SIGTERM before it is killed.
pub const GRACE: Duration = Duration::from_secs(5);

// value: the line the app asks the engine to quit by: confirmed, since Quit Spwn is the owner's yes, and with no word
// value: that stops a machine, so every machine keeps running.
pub const QUIT: &str = "engine.quit";

const CONNECT: Duration = Duration::from_secs(3);

// value: how long a quit may stay silent: the engine answers once every call it took has answered.
const QUIT_PATIENCE: Duration = Duration::from_secs(10);

const LONGEST: u64 = 64 << 10;

const POLL: Duration = Duration::from_millis(50);

// invariant: the engine is the program of the bundle, at an absolute path under its resources, and no program is ever
// invariant: looked up on the PATH. The path is read one name at a time from the root, no link followed: a folder that
// invariant: is not absolute, a name that climbs, a link anywhere on the way or at the program, a program that is no
// invariant: plain file, and a name on the way that others can write, places none.
pub fn bundled(resources: Option<PathBuf>) -> Option<PathBuf> {
    let program = resources
        .filter(|folder| folder.is_absolute())?
        .join(UNDER_RESOURCES);
    let mut walked = PathBuf::new();
    for name in program.components() {
        match name {
            Component::RootDir | Component::Normal(_) => walked.push(name),
            _ => return None,
        }
        let seen = std::fs::symlink_metadata(&walked).ok()?;
        if seen.file_type().is_symlink() || seen.permissions().mode() & 0o002 != 0 {
            return None;
        }
    }
    std::fs::symlink_metadata(&program)
        .ok()
        .filter(|seen| seen.is_file())
        .map(|_| program)
}

// value: the engine started as a child of the app: its process, and the write end of its stdin, which the app holds
// value: for as long as it runs.
pub struct Held {
    child: Child,
    stdin: Option<ChildStdin>,
}

// value: how the engine ended when the app ended it: on its own after SIGTERM, or killed once `GRACE` had passed.
#[derive(Debug, PartialEq)]
pub enum Ended {
    Termed,
    Killed,
}

// invariant: the engine runs on a pipe for stdin, whose write end only the app holds: whatever way the app ends, the
// invariant: pipe closes and the engine ends with it. Its output goes nowhere: the engine writes its own log.
pub fn start(program: &Path) -> io::Result<Held> {
    let mut child = Command::new(program)
        .args(WORDS)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()?;
    let stdin = child.stdin.take();
    Ok(Held { child, stdin })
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
}

impl Engine {
    pub fn hold(&self, held: Held) {
        if let Ok(mut slot) = self.held.lock() {
            *slot = Some(held);
        }
    }

    // invariant: ended once, at the exit of the app; a second exit finds nothing to end.
    pub fn end(&self) -> Option<Ended> {
        let held = self.held.lock().ok()?.take()?;
        Some(held.end(GRACE))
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
