use std::io::ErrorKind;
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::PathBuf;
use std::time::{Duration, Instant};

use super::connect_within;

fn socket_path(name: &str) -> PathBuf {
    std::env::temp_dir().join(format!("window-link-{name}-{}.sock", std::process::id()))
}

#[test]
fn an_engine_that_answers_is_reached() {
    // Given - an engine listening at a place
    let path = socket_path("answers");
    let _ = std::fs::remove_file(&path);
    let _listener = UnixListener::bind(&path).expect("a test socket binds");

    // When - it is reached within a limit
    let reached = connect_within(&path, Duration::from_secs(2));

    // Then - the connection is made
    assert!(reached.is_ok());
    let _ = std::fs::remove_file(path);
}

#[test]
fn nobody_at_the_place_is_said_at_once() {
    // Given - a place where no engine listens
    let path = socket_path("none");
    let _ = std::fs::remove_file(&path);

    // When - it is reached
    let reached = connect_within(&path, Duration::from_secs(2));

    // Then - the connection is refused, not timed out
    assert!(reached.is_err_and(|error| error.kind() != ErrorKind::TimedOut));
}

#[test]
fn an_engine_that_accepts_nothing_never_holds_the_connect_past_its_limit() {
    // Given - an engine whose backlog is full
    let path = socket_path("full");
    let _ = std::fs::remove_file(&path);
    let listener = UnixListener::bind(&path).expect("a test socket binds");
    // invariant: std listens with the system's backlog; a backlog of 0 lets one connection wait on Linux, so the next
    // invariant: blocks, and macOS takes up to its 128 before it refuses the next. The listen is made on the
    // invariant: listener's own open descriptor, which outlives the call.
    let listened = unsafe { libc::listen(std::os::fd::AsRawFd::as_raw_fd(&listener), 0) };
    assert_eq!(listened, 0);
    let mut waiting: Vec<UnixStream> = Vec::new();
    while let Ok(stream) = connect_within(&path, Duration::from_millis(200)) {
        waiting.push(stream);
        assert!(waiting.len() < 256, "the backlog never filled");
    }

    // When - one more connection is asked within a limit
    let started = Instant::now();
    let reached = connect_within(&path, Duration::from_millis(300));

    // Then - it fails as timed out, within its limit
    assert!(started.elapsed() < Duration::from_secs(1));
    assert!(reached.is_err());
    let _ = std::fs::remove_file(path);
}
