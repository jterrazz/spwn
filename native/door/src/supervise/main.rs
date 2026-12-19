// invariant: `spwn-supervise`, the one program of Spwn that runs as root: sudo runs it as `-- <program> [words]`, the
// program named from the root, and it runs that program by `execv`, never by a search. It holds every process the
// step starts, and ends them all when it is told any signal sudo relays, when sudo itself ends, and at the step's own
// end: what the step left is ended, and how many is said on its stream of errors. It exits with the step's status, or
// 128 plus the signal that ended the step, or 128 plus the signal it was told; when it cannot hold the step's processes
// (a call of the system that fails), it starts nothing and exits 125, so no step ever runs unsupervised.
//
// invariant: not swept, by design: a process handed to systemd, launchd, cron or any running daemon; on Linux an orphan
// inside another pid namespace the step entered (`nsenter`); on macOS a process that left the audit session and whose
// parent already exited. Each is pinned by a test as residue.
#![cfg_attr(not(test), no_std)]
#![cfg_attr(not(test), no_main)]

extern crate alloc;

use alloc::vec::Vec;
use core::ffi::{c_char, c_int, CStr};
use core::{mem, ptr};

#[cfg(not(test))]
#[path = "../runtime.rs"]
mod runtime;

#[cfg_attr(target_os = "linux", path = "linux.rs")]
#[cfg_attr(target_os = "macos", path = "macos.rs")]
mod system;

#[cfg(test)]
#[path = "main_test.rs"]
mod main_test;

// value: the exit of a helper that started nothing: its words were refused, or a call it holds the step by failed.
pub const FAILED: c_int = 125;

// value: the signals sudo relays to the program it runs, each of which is the interrupt; SIGPIPE is ignored.
pub const INTERRUPTS: [c_int; 7] = [
    libc::SIGINT,
    libc::SIGTERM,
    libc::SIGHUP,
    libc::SIGQUIT,
    libc::SIGUSR1,
    libc::SIGUSR2,
    libc::SIGALRM,
];

// value: how long the processes of a step are given to end on SIGTERM before they are killed, in milliseconds of the
// monotonic clock; then how many rounds of killing a sweep makes before it says it could not empty the tree.
const GRACE: u64 = 1000;
const ROUNDS: u32 = 1000;

// value: how a helper's run ended: the step ended by itself with its status, or the helper was told a signal (the
// death of its parent is told as SIGHUP).
pub enum Told {
    Ended(c_int),
    Signal(c_int),
}

// invariant: the only words taken are `-- <program> [words]`, the program named from the root; anything else is
// refused before anything is started.
pub fn form(words: &[&[u8]]) -> Result<usize, &'static str> {
    if words.len() < 3 || words[1] != b"--" {
        return Err("the helper takes `-- <program> [words]` alone");
    }
    if words[2].first() != Some(&b'/') {
        return Err("the program is named from the root");
    }
    Ok(2)
}

// value: the exit a status of `waitpid` maps to: the step's code, or 128 plus the signal that ended it.
pub fn exit_of(status: c_int) -> c_int {
    if libc::WIFEXITED(status) {
        libc::WEXITSTATUS(status)
    } else if libc::WIFSIGNALED(status) {
        128 + libc::WTERMSIG(status)
    } else {
        FAILED
    }
}

// value: the exit of a run: the step's own at its end, 128 plus the signal the helper was told otherwise, and 125 when
// the helper could not hold the step.
pub fn exit_after(ran: Result<Told, &'static str>) -> c_int {
    match ran {
        Ok(Told::Ended(status)) => exit_of(status),
        Ok(Told::Signal(signal)) => 128 + signal,
        Err(_) => FAILED,
    }
}

// invariant: once the step started, a call that fails, the sweep that gives up among them, leaves the step's processes
// unproved: the helper ends as a killed one does, 128 plus SIGKILL, never as one that started nothing.
pub fn started(ran: Result<Told, &'static str>) -> Result<Told, &'static str> {
    ran.or_else(|why| {
        say(&[b"spwn-supervise: ", why.as_bytes(), b"\n"]);
        Ok(Told::Signal(libc::SIGKILL))
    })
}

// value: the time of the monotonic clock, in milliseconds.
pub fn now() -> u64 {
    let mut time: libc::timespec = unsafe { mem::zeroed() };
    unsafe { libc::clock_gettime(libc::CLOCK_MONOTONIC, &mut time) };
    u64::try_from(time.tv_sec).unwrap_or(0) * 1000 + u64::try_from(time.tv_nsec).unwrap_or(0) / 1_000_000
}

#[cfg(not(test))]
fn say(parts: &[&[u8]]) {
    for part in parts {
        unsafe {
            libc::write(2, part.as_ptr().cast(), part.len());
        }
    }
}

// invariant: a unit test's words go where the test harness holds them, shown only for a test that fails: a sentence a
// passing test makes the helper say is never printed among the results, where it reads as the helper's own failure.
#[cfg(test)]
fn say(parts: &[&[u8]]) {
    for part in parts {
        eprint!("{}", alloc::string::String::from_utf8_lossy(part));
    }
}

pub fn pause(ms: libc::c_long) {
    let time = libc::timespec { tv_sec: 0, tv_nsec: ms * 1_000_000 };
    unsafe {
        libc::nanosleep(&time, ptr::null_mut());
    }
}

// invariant: every signal is blocked before anything is started, so none ends the helper but SIGKILL; the ones sudo
// relays, and the end of a child, are the ones it waits on, and SIGPIPE is ignored; a call that fails starts nothing.
fn blocked() -> Result<libc::sigset_t, &'static str> {
    unsafe {
        let mut all: libc::sigset_t = mem::zeroed();
        let mut waited: libc::sigset_t = mem::zeroed();
        libc::sigfillset(&mut all);
        libc::sigemptyset(&mut waited);
        for signal in INTERRUPTS.into_iter().chain([libc::SIGCHLD]) {
            libc::sigaddset(&mut waited, signal);
        }
        if libc::sigprocmask(libc::SIG_BLOCK, &all, ptr::null_mut()) != 0
            || libc::signal(libc::SIGPIPE, libc::SIG_IGN) == libc::SIG_ERR
        {
            return Err("the signals cannot be set aside");
        }
        Ok(waited)
    }
}

// invariant: the step is started with nothing blocked and SIGPIPE given back to the system's own way, its three streams
// the helper's, by `execv` of the path it was named by; a program that cannot be started ends the step with 127.
// Between the fork and the exec the step makes only calls safe there.
fn start(argv: *const *const c_char) -> Result<libc::pid_t, &'static str> {
    let step = unsafe { libc::fork() };
    if step < 0 {
        return Err("fork failed");
    }
    if step == 0 {
        unsafe {
            libc::signal(libc::SIGPIPE, libc::SIG_DFL);
            let mut none: libc::sigset_t = mem::zeroed();
            libc::sigemptyset(&mut none);
            libc::sigprocmask(libc::SIG_SETMASK, &none, ptr::null_mut());
            libc::execv(*argv.add(2), argv.add(2));
            libc::_exit(127);
        }
    }
    Ok(step)
}

// value: the status of the step when it was reaped among the children that ended; every other child that ended is
// reaped and forgotten.
fn reaped(step: libc::pid_t) -> Option<c_int> {
    let mut found = None;
    loop {
        let mut status = 0;
        let pid = unsafe { libc::waitpid(-1, &mut status, libc::WNOHANG) };
        if pid <= 0 {
            return found;
        }
        if pid == step {
            found = Some(status);
        }
    }
}

// invariant: the processes given are stopped and still the step's; each is sent the signal, and after SIGTERM they are
// continued leaf-first, so a parent reaps nothing before its children are signalled.
fn signalled(tree: &[libc::pid_t], signal: c_int) {
    for &pid in tree {
        unsafe { libc::kill(pid, signal) };
    }
    if signal == libc::SIGTERM {
        for &pid in tree.iter().rev() {
            unsafe { libc::kill(pid, libc::SIGCONT) };
        }
    }
}

fn counted(mut ended: Vec<libc::pid_t>, step: libc::pid_t) -> usize {
    ended.retain(|&pid| pid != step);
    ended.sort_unstable();
    ended.dedup();
    ended.len()
}

// invariant: the sweep: the step's tree stopped and pinned (what the system ends at once there is counted), sent
// SIGTERM and given its grace on the monotonic clock; then, round after round, stopped, pinned and killed until none of
// it is left. It answers how many processes it ended, the step aside.
fn swept(held: &system::Held, step: libc::pid_t) -> Result<usize, &'static str> {
    let mut ended = Vec::new();
    let first = system::tree(held, true, &mut ended)?;
    signalled(&first, libc::SIGTERM);
    ended.extend_from_slice(&first);
    let grace = now() + GRACE;
    while now() < grace {
        reaped(step);
        if system::tree(held, false, &mut ended)?.is_empty() {
            return Ok(counted(ended, step));
        }
        pause(20);
    }
    for _ in 0..ROUNDS {
        reaped(step);
        let tree = system::tree(held, true, &mut ended)?;
        if tree.is_empty() {
            return Ok(counted(ended, step));
        }
        signalled(&tree, libc::SIGKILL);
        ended.extend_from_slice(&tree);
        pause(5);
    }
    Err("the processes of the step could not all be ended")
}

fn run(argv: *const *const c_char) -> Result<Told, &'static str> {
    let parent = unsafe { libc::getppid() };
    let mask = blocked()?;
    let held = system::held(mask, parent)?;
    system::tree(&held, false, &mut Vec::new())?;
    let step = start(argv)?;
    started(supervised_step(&held, step))
}

fn supervised_step(held: &system::Held, step: libc::pid_t) -> Result<Told, &'static str> {
    let told = system::waited(held, step)?;
    let count = swept(held, step)?;
    if count > 0 && matches!(told, Told::Ended(_)) {
        let mut digits = [0u8; 20];
        let mut at = digits.len();
        let mut left = count;
        while left > 0 {
            at -= 1;
            digits[at] = b'0' + (left % 10) as u8;
            left /= 10;
        }
        say(&[b"spwn-supervise: ended ", &digits[at..], b" processes the step left\n"]);
    }
    Ok(told)
}

// invariant: the helper refuses, or holds the step: it starts nothing it cannot hold.
pub fn supervised(argc: c_int, argv: *const *const c_char) -> c_int {
    let words: Vec<&[u8]> = (0..usize::try_from(argc).unwrap_or(0))
        .map(|at| unsafe { CStr::from_ptr(*argv.add(at)) }.to_bytes())
        .collect();
    let ran = form(&words).and_then(|_| run(argv));
    if let Err(why) = ran {
        say(&[b"spwn-supervise: refused: ", why.as_bytes(), b"\n"]);
    }
    exit_after(ran)
}

// invariant: the helper never unwinds, since every build aborts on a panic; the library of the language built ahead
// still names the routine an unwind would call, which is answered by none.
#[cfg(not(test))]
#[no_mangle]
extern "C" fn rust_eh_personality() {}

#[cfg(not(test))]
#[no_mangle]
pub extern "C" fn main(argc: c_int, argv: *const *const c_char) -> c_int {
    supervised(argc, argv)
}
