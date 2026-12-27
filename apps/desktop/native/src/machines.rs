use std::fs::{DirBuilder, OpenOptions};
use std::io::{self, Read, Write};
use std::os::unix::fs::{DirBuilderExt, MetadataExt, OpenOptionsExt};
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};

use crate::engine_child::{bundled_at, handed, FOLDER};
use crate::next::{ask, socket_path, Heard, Word};

// value: where the command line lies in the bundle, under the folder of its resources: `Contents/Resources/bin/spwn`,
// value: beside the engine, `bin/spwn-engine`, which runs as nothing but the app's engine.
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

// invariant: the opener of a sign-in is the same text for every machine and service: it reads both from its own name,
// `<machine>.<service>.command`, neither of which holds a dot, and names the machine in full by `--on`, so a machine a
// terminal remembers never takes its place. The words the service is signed in to by are its declaration's, which the
// command line asks the engine for: none is written here, and none comes from the window.
pub const SIGNER: &str = "#!/bin/sh\n\
here=$(dirname -- \"$0\")\n\
name=$(basename -- \"$0\" .command)\n\
{ IFS= read -r program; IFS= read -r home; } < \"$here/program\"\n\
export HOME=\"$home\"\n\
exec \"$program\" accounts sign-in \"${name#*.}\" --on \"${name%%.*}\"\n";

// value: the read the engine is asked before a sign-in opens, and how long it may take: it asks the service on the
// machine who is signed in.
const SIGN_INS: &str = "accounts.list";
pub const SIGNED_WITHIN: Duration = Duration::from_secs(30);

// value: how long a command run on a machine may take before it is ended, and the most of each of its outputs kept.
pub const WITHIN: Duration = Duration::from_secs(120);
pub const LONGEST: usize = 1 << 20;

// value: the one command the window runs in a machine, word for word: the sample of a job, as the window's `sample.tsx`
// value: writes it.
pub const RUNS: [&[&str]; 1] = [&["sh", "-c", "PATH=\"$HOME/.local/bin:$PATH\" exec job-sample"]];

// value: the pages the window opens in the browser: the ones the entries of the store name for a sign-in
// value: (`packages/extensions/machines/accounts/store/sign-in`), word for word.
pub const PAGES: [&str; 3] =
    ["https://github.com/login/device", "https://www.npmjs.com/login", "https://www.npmjs.com/auth/cli"];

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

// invariant: the window runs the commands of `RUNS` and no other: one that differs by a word, a letter or a space is
// refused before anything runs. Its words go after `--`, so none of them is read as an option of the program.
pub fn exec_words(machine: &str, command: &[String]) -> Result<Vec<String>, String> {
    if !named(machine) {
        return Err(format!("{machine} is no name of a machine of this Mac"));
    }
    if !RUNS.iter().any(|run| command.iter().map(String::as_str).eq(run.iter().copied())) {
        return Err(String::from(concat!(env!("SPWN_APP"), " runs no such command in a machine")));
    }
    let mut words = vec![String::from("machines"), String::from("exec"), machine.to_owned(), String::from("--")];
    words.extend(command.iter().cloned());
    Ok(words)
}

// invariant: the window opens a page of `PAGES`, or one below it, and no other. What follows it is made of the letters an
// address needs, so it is one word of `open`, never an option, a file or another site.
pub fn page_words(address: &str) -> Result<Vec<String>, String> {
    let known = PAGES.iter().any(|page| {
        address
            .strip_prefix(page)
            .is_some_and(|rest| rest.is_empty() || rest.starts_with('/') || rest.starts_with('?'))
    });
    let plain = address.len() <= 2048
        && !address.contains("..")
        && address.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"-._~:/?&=%+".contains(&byte));
    if known && plain {
        Ok(vec![address.to_owned()])
    } else {
        Err(String::from(concat!(env!("SPWN_APP"), " does not open this page")))
    }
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
    laid(under, program, home, machine, OPENER)
}

// invariant: the opener of a sign-in is `<machine>.<service>.command`, the fixed `SIGNER`: a name that is no machine's
// or no service's writes nothing.
pub fn signer(under: &Path, program: &Path, home: &str, machine: &str, service: &str) -> Result<PathBuf, String> {
    signs(machine, service)?;
    laid(under, program, home, &format!("{machine}.{service}"), SIGNER)
}

// invariant: a sign-in is two names and never a command: a machine of this Mac, This Mac itself left out, and the key of
// a service, both of the one grammar no shell and no option can be written in.
pub fn signs(machine: &str, service: &str) -> Result<(), String> {
    if !named(machine) {
        return Err(format!("{machine} is no name of a machine of this Mac"));
    }
    if !named(service) {
        return Err(format!("{service} is no name of a service"));
    }
    Ok(())
}

fn laid(under: &Path, program: &Path, home: &str, name: &str, text: &str) -> Result<PathBuf, String> {
    let program = program.to_str().ok_or_else(|| String::from("the bundle's command line has no path in words"))?;
    if program.contains('\n') || home.contains('\n') || !program.starts_with('/') {
        return Err(String::from("the bundle's command line or the HOME cannot be handed to a terminal"));
    }
    let folder = openers(under).map_err(|error| error.to_string())?;
    written(&folder.join(PROGRAM), &format!("{program}\n{home}\n")).map_err(|error| error.to_string())?;
    let path = folder.join(format!("{name}.command"));
    written(&path, text).map_err(|error| error.to_string())?;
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
// engine, which refuses `machines ssh` and `machines exec`.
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
    opened(&words, "Terminal")
}

fn opened(words: &[String], what: &str) -> Result<(), String> {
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
        Err(format!("{what} did not open"))
    }
}

fn sentence(read: &Value, at: &str) -> Option<String> {
    read.pointer(at).and_then(Value::as_str).filter(|one| !one.is_empty()).map(str::to_owned)
}

// invariant: what the engine answered of one service on one machine opens a sign-in, or says why none is: the engine's
// own refusal, a machine that is off or a service nothing declares among them, one already signed in, and one its
// program leaves unread. Nothing the service printed is read.
pub fn signable(line: &str, machine: &str, service: &str) -> Result<(), String> {
    let read: Value = serde_json::from_str(line).unwrap_or_default();
    if read.get("failure").is_some() {
        let when = sentence(&read, "/failure/when")
            .unwrap_or_else(|| format!("the sign-ins of {machine} could not be read"));
        return Err(match sentence(&read, "/failure/subject") {
            Some(subject) => format!("{when}: {subject}"),
            None => when,
        });
    }
    let found = read
        .pointer("/answer/signins")
        .and_then(Value::as_array)
        .and_then(|all| all.iter().find(|one| sentence(one, "/provider").as_deref() == Some(service)))
        .ok_or_else(|| format!("the sign-in to {service} on {machine} could not be read"))?;
    let label = sentence(found, "/label").unwrap_or_else(|| service.to_owned());
    match sentence(found, "/state").as_deref() {
        Some("signed-out" | "expired") => Ok(()),
        Some("signed-in") => Err(format!("{machine} is already signed in to {label}")),
        _ => Err(sentence(found, "/why").unwrap_or_else(|| format!("{label} did not say who is signed in on {machine}"))),
    }
}

// invariant: the engine says whether a sign-in may open, within `within`, and one that is not there, breaks or says
// nothing in time opens none.
pub fn asked(socket: &Path, machine: &str, service: &str, within: Duration) -> Result<(), String> {
    signs(machine, service)?;
    let silent = format!("the engine did not say in time who is signed in on {machine}");
    let answered = std::sync::Mutex::new(Err(silent));
    ask(socket, SIGN_INS, &json!({ "machine": machine, "service": service }), &Word::default(), &|heard| {
        let said = match heard {
            Heard::Line { line } => signable(&line, machine, service),
            Heard::Absent { .. } => Err(String::from("the engine is not there to ask")),
            Heard::Lost { .. } | Heard::Ended => return false,
        };
        if let Ok(mut held) = answered.lock() {
            *held = said;
        }
        false
    }, &|stream| {
        let _ = stream.set_read_timeout(Some(within));
    });
    answered.into_inner().unwrap_or_else(|_| Err(format!("the sign-ins of {machine} could not be read")))
}

// invariant: a sign-in opens in Terminal by two names the window gives, read again by the engine at the press, so a
// machine renamed, stopped or signed in under an open question opens nothing and says so. An answer says Terminal
// opened and never that anyone signed in: only the check, read again, does.
#[tauri::command(async)]
pub fn reach_sign_in(app: AppHandle, machine: String, service: String) -> Result<(), String> {
    asked(&socket_path(), &machine, &service, SIGNED_WITHIN)?;
    let home = std::env::var("HOME").unwrap_or_default();
    let program = program_of(&app)?;
    opened(&open_words(&signer(&std::env::temp_dir(), &program, &home, &machine, &service)?), "Terminal")
}

// invariant: a page of a sign-in is opened by macOS in the browser the owner chose, only at the owner's press.
#[tauri::command(async)]
pub fn reach_page(address: String) -> Result<(), String> {
    opened(&page_words(&address)?, "The page")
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
