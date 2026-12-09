use std::fs::{DirBuilder, OpenOptions};
use std::io::{self, Read, Write};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::engine_child::{bundled_at, handed, FOLDER};

// value: where the command line lies in the bundle, under the folder of its resources: `Contents/Resources/bin/spwn`,
// value: beside the engine, `bin/spwn-engine`, which runs as nothing but the app's engine (QA-FINAL's N1).
pub const COMMAND_LINE: &str = "bin/spwn";

// value: the program a terminal is opened by: macOS's own `open`, at its absolute path, never one found on a PATH.
pub const OPEN: &str = "/usr/bin/open";

// value: the application a terminal opens in, by its bundle id: Terminal, whatever opens a `.command` by default.
pub const TERMINAL: &str = "com.apple.Terminal";

// value: the folder the opener of a terminal is written in, under the app's own folder of temporary files, which
// value: macOS gives each user alone, named by the channel's leaf.
pub const OPENERS: &str = concat!(env!("SPWN_LEAF"), "-terminal");

// value: the file the opener reads the bundle's command line and the app's HOME from, one per line, beside it.
pub const PROGRAM: &str = "program";

// invariant: the opener is the same text for every machine: it reads the machine from its own name, and the program
// and the HOME from the file beside it, each as one whole word, so no value the window gave is ever read by a shell as
// code. It runs the bundle's command line, `machines ssh` on that machine, under the HOME the app runs with.
pub const OPENER: &str = "#!/bin/sh\n\
here=$(dirname -- \"$0\")\n\
name=$(basename -- \"$0\" .command)\n\
{ IFS= read -r program; IFS= read -r home; } < \"$here/program\"\n\
export HOME=\"$home\"\n\
exec \"$program\" machines ssh \"$name\"\n";

// value: how long a command run on a machine may take before it is ended, and the most of each of its outputs kept.
pub const WITHIN: Duration = Duration::from_secs(120);
pub const LONGEST: usize = 1 << 20;

// value: the most words a command run from the window holds.
const WORDS: usize = 256;

const POLL: Duration = Duration::from_millis(50);

// invariant: a machine is reached only by a name a machine of this Mac holds: small letters, digits and dashes, a
// letter or a digit first, 63 at most, so a name is never read as an option, a path or a word of a shell.
pub fn named(machine: &str) -> bool {
    let bytes = machine.as_bytes();
    let first = bytes.first().copied().unwrap_or(b'-');
    bytes.len() <= 63
        && (first.is_ascii_lowercase() || first.is_ascii_digit())
        && bytes
            .iter()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || *byte == b'-')
}

// value: the words the bundle's command line is run with to open a session on a machine.
pub fn ssh_words(machine: &str) -> Vec<String> {
    vec![String::from("machines"), String::from("ssh"), machine.to_owned()]
}

// invariant: one command is run as its words, `--` before them, so none of them is read as an option of the program;
// a command with no word, too many, or a word that holds a NUL is refused before anything runs.
pub fn exec_words(machine: &str, command: &[String]) -> Result<Vec<String>, String> {
    if !named(machine) {
        return Err(format!("{machine} is no name of a machine of this Mac"));
    }
    if command.is_empty() || command.first().is_some_and(String::is_empty) {
        return Err(String::from("a command to run was not typed"));
    }
    if command.len() > WORDS || command.iter().any(|word| word.contains('\0')) {
        return Err(String::from(concat!("the command holds a word ", env!("SPWN_APP"), " cannot pass on")));
    }
    let mut words = vec![String::from("machines"), String::from("exec"), machine.to_owned(), String::from("--")];
    words.extend(command.iter().cloned());
    Ok(words)
}

// invariant: the folder of the openers is the app's own: made at 0700 when it is not there; one that is a link, is no
// folder, is another user's or others can reach, holds no opener.
fn openers(under: &Path) -> io::Result<PathBuf> {
    let folder = under.join(OPENERS);
    match DirBuilder::new().mode(0o700).create(&folder) {
        Ok(()) => {}
        Err(error) if error.kind() == io::ErrorKind::AlreadyExists => {}
        Err(error) => return Err(error),
    }
    let seen = std::fs::symlink_metadata(&folder)?;
    let own = unsafe { libc::geteuid() };
    if !seen.file_type().is_dir() || seen.uid() != own || seen.mode() & 0o077 != 0 {
        return Err(io::Error::other("the folder of the terminal's opener is not the app's own"));
    }
    Ok(folder)
}

fn written(path: &Path, text: &str) -> io::Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o700)
        .custom_flags(libc::O_NOFOLLOW)
        .open(path)?;
    file.write_all(text.as_bytes())
}

// invariant: the opener of a machine is `<machine>.command` in the app's folder of openers, the fixed `OPENER`, beside
// the file that names the program and the HOME; a name that is no machine's, or a program or a HOME that holds a line
// break, writes nothing.
pub fn opener(under: &Path, program: &Path, home: &str, machine: &str) -> Result<PathBuf, String> {
    if !named(machine) {
        return Err(format!("{machine} is no name of a machine of this Mac"));
    }
    let program = program.to_str().ok_or_else(|| String::from("the bundle's command line has no path in words"))?;
    if program.contains('\n') || home.contains('\n') || !program.starts_with('/') {
        return Err(String::from("the bundle's command line or the HOME cannot be handed to a terminal"));
    }
    let folder = openers(under).map_err(|error| error.to_string())?;
    written(&folder.join(PROGRAM), &format!("{program}\n{home}\n")).map_err(|error| error.to_string())?;
    let path = folder.join(format!("{machine}.command"));
    written(&path, OPENER).map_err(|error| error.to_string())?;
    Ok(path)
}

// value: the words `open` is run with: the opener, in Terminal.
pub fn open_words(path: &Path) -> Vec<String> {
    vec![String::from("-b"), String::from(TERMINAL), path.display().to_string()]
}

// value: the Mac the window runs on, as the engine names it among the machines: its terminal is no session on a guest.
pub const THIS_MAC: &str = "This Mac";

// invariant: a terminal on This Mac is Terminal opened on the HOME the app runs with, by `open` and these words alone,
// and only on a HOME that is absolute and holds no line break and no NUL, so it is never read as an option.
pub fn here_words(home: &str) -> Result<Vec<String>, String> {
    if !home.starts_with('/') || home.contains('\n') || home.contains('\0') {
        return Err(String::from("the HOME of the app cannot be handed to a terminal"));
    }
    Ok(vec![String::from("-b"), String::from(TERMINAL), home.to_owned()])
}

// value: what one command run on a machine became: its exit, none when it was ended or ended by a signal; what it
// value: wrote, then what it said of itself; whether either was cut at `LONGEST`; and whether it outlasted `WITHIN`.
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Ran {
    pub exit: Option<i32>,
    pub output: String,
    pub said: String,
    pub cut: bool,
    pub ended: bool,
}

fn drained(mut from: impl Read + Send + 'static) -> thread::JoinHandle<(Vec<u8>, bool)> {
    thread::spawn(move || {
        let mut kept = Vec::new();
        let mut chunk = [0_u8; 8192];
        let mut cut = false;
        loop {
            match from.read(&mut chunk) {
                Ok(0) | Err(_) => return (kept, cut),
                Ok(read) => {
                    let room = LONGEST.saturating_sub(kept.len());
                    kept.extend_from_slice(&chunk[..read.min(room)]);
                    cut |= read > room;
                }
            }
        }
    })
}

fn waited(child: &mut Child, within: Duration) -> (Option<i32>, bool) {
    let asked = Instant::now();
    loop {
        if let Ok(Some(status)) = child.try_wait() {
            return (status.code(), false);
        }
        if asked.elapsed() >= within {
            if let Ok(group) = libc::pid_t::try_from(child.id()) {
                unsafe { libc::kill(-group, libc::SIGKILL) };
            }
            let _ = child.kill();
            let _ = child.wait();
            return (None, true);
        }
        thread::sleep(POLL);
    }
}

// invariant: a command is run by the bundle's command line as its words alone, with no shell, in `FOLDER`, with the
// environment the engine is handed and nothing on its stdin, in a process group of its own; past `within` that whole
// group is ended, and what it wrote is kept to `LONGEST` of each output.
pub fn run(program: &Path, words: &[String], within: Duration) -> io::Result<Ran> {
    let mut child = Command::new(program)
        .process_group(0)
        .args(words)
        .env_clear()
        .envs(handed(std::env::vars_os()))
        .current_dir(FOLDER)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()?;
    let output = child.stdout.take().map(drained);
    let said = child.stderr.take().map(drained);
    let (exit, ended) = waited(&mut child, within);
    let (output, out_cut) = output.and_then(|one| one.join().ok()).unwrap_or_default();
    let (said, said_cut) = said.and_then(|one| one.join().ok()).unwrap_or_default();
    Ok(Ran {
        exit,
        output: String::from_utf8_lossy(&output).into_owned(),
        said: String::from_utf8_lossy(&said).into_owned(),
        cut: out_cut || said_cut,
        ended,
    })
}

// invariant: a machine is reached by the bundle's command line alone, placed as the engine is placed, and never by the
// engine, which refuses `machines ssh` and `machines exec` (QA-FINAL's N1).
pub fn command_line(resources: Option<PathBuf>) -> Option<PathBuf> {
    bundled_at(resources, COMMAND_LINE)
}

fn program_of(app: &AppHandle) -> Result<PathBuf, String> {
    command_line(app.path().resource_dir().ok())
        .ok_or_else(|| String::from(concat!(env!("SPWN_APP"), " holds no command line of its own to reach the machine with")))
}

// invariant: a terminal is opened on a machine by `open` alone, at its absolute path, on the opener written for it:
// Terminal runs the bundle's command line there, `machines ssh <machine>`, and the session is the owner's. On This Mac it is
// Terminal opened on the HOME, the owner's own shell.
#[tauri::command(async)]
pub fn reach_terminal(app: AppHandle, machine: String) -> Result<(), String> {
    let home = std::env::var("HOME").unwrap_or_default();
    let words = if machine == THIS_MAC {
        here_words(&home)?
    } else {
        let program = program_of(&app)?;
        open_words(&opener(&std::env::temp_dir(), &program, &home, &machine)?)
    };
    let status = Command::new(OPEN)
        .args(words)
        .env_clear()
        .envs(handed(std::env::vars_os()))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|error| error.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err(String::from("Terminal did not open"))
    }
}

// invariant: one command is run on a machine by the bundle's command line, `machines exec <machine> -- <words>`, off the
// main thread, and answered once it ended.
#[tauri::command]
pub async fn reach_exec(app: AppHandle, machine: String, command: Vec<String>) -> Result<Ran, String> {
    let words = exec_words(&machine, &command)?;
    let program = program_of(&app)?;
    tauri::async_runtime::spawn_blocking(move || run(&program, &words, WITHIN))
        .await
        .map_err(|error| error.to_string())?
        .map_err(|error| error.to_string())
}

#[cfg(test)]
#[path = "machines_test.rs"]
mod tests;
