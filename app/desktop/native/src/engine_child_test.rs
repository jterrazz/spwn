use std::io::{BufRead, BufReader, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::UnixListener;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use super::{bundled, quit, start, Ended, Held, GRACE, UNDER_RESOURCES};

static NEXT: AtomicU32 = AtomicU32::new(0);

fn folder(name: &str) -> PathBuf {
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let folder = std::env::temp_dir().join(format!("engine-child-{name}-{}-{n}", std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder).unwrap();
    folder
}

// value: a stand-in for the engine, a script that writes its pid beside it, then runs the body given.
fn stand_in(name: &str, body: &str) -> (PathBuf, PathBuf) {
    let at = folder(name);
    let program = at.join("spwn-next");
    let pid = at.join("pid");
    std::fs::write(
        &program,
        format!("#!/bin/sh\n[ \"$1 $2\" = \"internal engine\" ] || exit 7\necho $$ > '{}'\n{body}\n", pid.display()),
    )
    .unwrap();
    std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o755)).unwrap();
    (program, pid)
}

fn alive(pid: i32) -> bool {
    unsafe { libc::kill(pid, 0) == 0 }
}

fn started_pid(file: &Path) -> i32 {
    let until = Instant::now() + Duration::from_secs(5);
    while Instant::now() < until {
        if let Ok(text) = std::fs::read_to_string(file) {
            if let Ok(pid) = text.trim().parse() {
                return pid;
            }
        }
        thread::sleep(Duration::from_millis(20));
    }
    panic!("the stand-in never started");
}

fn gone_within(pid: i32, limit: Duration) -> bool {
    let until = Instant::now() + limit;
    while Instant::now() < until {
        if !alive(pid) {
            return true;
        }
        thread::sleep(Duration::from_millis(20));
    }
    !alive(pid)
}

#[test]
fn the_engine_is_the_program_of_the_bundle_and_never_one_of_the_path() {
    // Given - the folder of the bundle's resources, and folders that are not absolute
    let resources = PathBuf::from("/Applications/Spwn Next.app/Contents/Resources");

    // When - each places the engine
    let placed = bundled(Some(resources.clone()));

    // Then - the engine is under the resources, by an absolute path; no folder, or a relative one, places none
    assert_eq!(placed, Some(resources.join(UNDER_RESOURCES)));
    assert_eq!(UNDER_RESOURCES, "bin/spwn-next");
    assert_eq!(bundled(Some(PathBuf::from("Resources"))), None);
    assert_eq!(bundled(None), None);
}

#[test]
fn the_engine_ends_within_two_seconds_once_the_app_lets_go_of_it() {
    // Given - a stand-in that lives until its stdin ends, started as the app starts the engine
    let (program, pid_file) = stand_in("dropped", "cat > /dev/null");
    let Held { mut child, stdin } = start(&program).unwrap();
    let pid = started_pid(&pid_file);
    assert!(alive(pid));

    // When - the app is gone without a word: the write end of the pipe closes, as a kill -9 closes it
    let asked = Instant::now();
    drop(stdin);

    // Then - the engine has ended within 2 s, with no signal sent
    let mut ended = false;
    while !ended && asked.elapsed() < Duration::from_secs(2) {
        ended = matches!(child.try_wait(), Ok(Some(_)));
        thread::sleep(Duration::from_millis(20));
    }
    assert!(ended, "the stand-in still ran 2 s after its stdin closed");
}

#[test]
fn the_engine_that_heeds_sigterm_ends_at_once() {
    // Given - a stand-in that ends on SIGTERM
    let (program, pid_file) = stand_in("termed", "while :; do sleep 0.1; done");
    let held = start(&program).unwrap();
    let pid = started_pid(&pid_file);

    // When - the app ends it
    let asked = Instant::now();
    let ended = held.end(GRACE);

    // Then - SIGTERM ended it, well before the grace
    assert_eq!(ended, Ended::Termed);
    assert!(asked.elapsed() < Duration::from_secs(2));
    assert!(!alive(pid));
}

#[test]
fn the_engine_that_ignores_sigterm_is_killed_after_five_seconds() {
    // Given - a stand-in that ignores SIGTERM and holds its stdin
    let (program, pid_file) = stand_in("killed", "trap '' TERM\nwhile :; do sleep 0.1; done");
    let held = start(&program).unwrap();
    let pid = started_pid(&pid_file);

    // When - the app ends it
    let asked = Instant::now();
    let ended = held.end(GRACE);
    let took = asked.elapsed();

    // Then - it is killed once 5 s have passed, and not before
    assert_eq!(GRACE, Duration::from_secs(5));
    assert_eq!(ended, Ended::Killed);
    assert!(took >= GRACE, "killed after {took:?}");
    assert!(took < GRACE + Duration::from_secs(2), "killed after {took:?}");
    assert!(gone_within(pid, Duration::from_secs(1)));
}

#[test]
fn quit_asks_the_engine_once_confirmed_and_stops_no_machine() {
    // Given - an engine that answers the quit
    let path = folder("quit").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"answer\":{\"stopped\":[]}}\n").unwrap();
        asked
    });

    // When - the app quits
    let quitted = quit(&path);

    // Then - the one line asked is the quit, confirmed, with no word that stops a machine
    assert_eq!(quitted, Ok(()));
    let asked: Value = serde_json::from_str(engine.join().unwrap().trim_end()).unwrap();
    assert_eq!(asked, json!({ "call": "engine.quit", "input": {}, "confirmed": true }));
}

#[test]
fn a_refused_quit_is_said_in_the_engines_words_and_nobody_is_said_so() {
    // Given - an engine that refuses, and a socket nobody answers
    let path = folder("refused").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream
            .write_all(b"{\"failure\":{\"code\":\"engine.busy\",\"when\":\"the engine is busy\"}}\n")
            .unwrap();
    });
    let nobody = folder("nobody").join("engine.sock");

    // When - the app quits each
    let refused = quit(&path);
    let absent = quit(&nobody);

    // Then - the refusal is the engine's sentence, and the absence names the socket
    engine.join().unwrap();
    assert_eq!(refused, Err(String::from("the engine is busy")));
    assert!(absent.unwrap_err().starts_with(&format!("no engine answers at {}", nobody.display())));
}
