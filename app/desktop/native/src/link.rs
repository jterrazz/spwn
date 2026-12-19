use std::io;
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

pub fn connect_within(path: &Path, within: Duration) -> io::Result<UnixStream> {
    let (sent, connected) = mpsc::channel();
    let owned = path.to_path_buf();
    // invariant: a unix connect blocks while the engine's backlog is full and std gives it no timeout; the thread
    // invariant: left behind ends when the engine accepts or goes, and drops what it connected.
    thread::spawn(move || {
        let _ = sent.send(UnixStream::connect(owned));
    });
    match connected.recv_timeout(within) {
        Ok(stream) => stream,
        Err(_) => Err(io::Error::new(
            io::ErrorKind::TimedOut,
            format!("no connection within {} ms", within.as_millis()),
        )),
    }
}

#[cfg(test)]
#[path = "link_test.rs"]
mod tests;
