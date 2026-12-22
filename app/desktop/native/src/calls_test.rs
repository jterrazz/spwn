use std::io::{Read, Write};
use std::os::unix::net::UnixStream;
use super::Calls;

#[test]
fn hiding_ends_a_live_watch_and_a_late_watch_but_keeps_an_act() {
    // Given - two watches, one still connecting, and an action that can finish while hidden
    let calls = Calls::default();
    let (version, _) = calls.visibility(true);
    let watch = calls.reserve("machines.watch").unwrap();
    let late = calls.reserve("operations.watch").unwrap();
    let act = calls.reserve("machines.start").unwrap();
    let (first, mut read) = UnixStream::pair().unwrap();
    let (last, mut missed) = UnixStream::pair().unwrap();
    let (mut command, mut answer) = UnixStream::pair().unwrap();
    calls.hold(watch, &first);
    calls.hold(act, &command);

    // Then - native suspension precedes a webview acknowledgement
    calls.visibility(false);
    assert!(!calls.current(version));
    assert!(calls.reserve("machines.watch").is_err());
    assert!(calls.reserve("engine.status").is_err());
    calls.visibility(true);
    calls.hold(late, &last);
    read.set_nonblocking(true).unwrap();
    missed.set_nonblocking(true).unwrap();
    assert_eq!(read.read(&mut [0]).unwrap(), 0);
    assert_eq!(missed.read(&mut [0]).unwrap(), 0);
    command.write_all(b"a").unwrap();
    assert_eq!(answer.read(&mut [0]).unwrap(), 1);
    calls.hang(act);
}

#[test]
fn an_early_hang_cannot_leave_a_reader_behind() {
    // Given - a watch hung up before its socket connects
    let calls = Calls::default();
    calls.visibility(true);
    let handle = calls.reserve("machines.watch").unwrap();
    calls.hang(handle);
    let (stream, mut reader) = UnixStream::pair().unwrap();
    calls.hold(handle, &stream);

    // Then - an eventual connect cannot write a request
    reader.set_nonblocking(true).unwrap();
    assert_eq!(reader.read(&mut [0]).unwrap(), 0);
}
