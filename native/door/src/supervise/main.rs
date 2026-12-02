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

#[cfg(not(test))]
#[path = "../runtime.rs"]
mod runtime;

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
use linux as system;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
use macos as system;

#[cfg(test)]
#[path = "main_test.rs"]
mod main_test;

// value: the exit of a helper that started nothing: its words were refused, or a call it holds the step by failed.
pub const FAILED: c_int = 125;

// value: the exit of a step whose program could not be started, as a shell says it.
pub const UNSTARTED: c_int = 127;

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

// value: how long the processes of a step are given to end on SIGTERM before they are killed, in milliseconds.
pub const GRACE: u32 = 1000;

// value: how many rounds of killing a sweep makes before it says it could not empty the tree.
pub const ROUNDS: u32 = 1000;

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

// value: a whole number written in decimal.
pub fn decimal(mut number: usize, into: &mut [u8; 20]) -> &[u8] {
    let mut at = into.len();
    loop {
        at -= 1;
        into[at] = b'0' + (number % 10) as u8;
        number /= 10;
        if number == 0 {
            return &into[at..];
        }
    }
}

// value: one line on the stream of errors, written whole or not at all.
pub fn say(parts: &[&[u8]]) {
    for part in parts {
        unsafe {
            libc::write(2, part.as_ptr().cast(), part.len());
        }
    }
}

// value: a pause of the helper, in milliseconds.
pub fn pause(ms: u32) {
    let time = libc::timespec {
        tv_sec: (ms / 1000) as libc::time_t,
        tv_nsec: ((ms % 1000) * 1_000_000) as libc::c_long,
    };
    unsafe {
        libc::nanosleep(&time, core::ptr::null_mut());
    }
}

// invariant: the step is started with every signal the helper set aside given back to the system's own way and
// nothing blocked, its three streams the helper's, by `execv` of the path it was named by; a program that cannot be
// started ends the step with 127. Between the fork and the exec the step makes only calls safe there.
pub fn start(argv: *const *const c_char, at: usize) -> Result<libc::pid_t, &'static str> {
    let program = unsafe { *argv.add(at) };
    let words = unsafe { argv.add(at) };
    let step = unsafe { libc::fork() };
    if step < 0 {
        return Err("fork failed");
    }
    if step == 0 {
        unsafe {
            for signal in INTERRUPTS {
                libc::signal(signal, libc::SIG_DFL);
            }
            libc::signal(libc::SIGPIPE, libc::SIG_DFL);
            libc::signal(libc::SIGCHLD, libc::SIG_DFL);
            let mut none: libc::sigset_t = core::mem::zeroed();
            libc::sigemptyset(&mut none);
            libc::sigprocmask(libc::SIG_SETMASK, &none, core::ptr::null_mut());
            libc::execv(program, words);
            libc::_exit(UNSTARTED);
        }
    }
    Ok(step)
}

// value: the processes a sweep ended, counted once each.
pub fn counted(mut ended: Vec<libc::pid_t>) -> usize {
    ended.sort_unstable();
    ended.dedup();
    ended.len()
}

// invariant: at the step's normal end, the helper says how many processes it ended, when it ended any.
pub fn told_ended(count: usize) {
    if count > 0 {
        let mut digits = [0u8; 20];
        say(&[b"spwn-supervise: ended ", decimal(count, &mut digits), b" processes the step left\n"]);
    }
}

fn words<'a>(argc: c_int, argv: *const *const c_char) -> Vec<&'a [u8]> {
    (0..usize::try_from(argc).unwrap_or(0))
        .map(|at| unsafe { CStr::from_ptr(*argv.add(at)) }.to_bytes())
        .collect()
}

// invariant: the helper refuses, or holds the step: it starts nothing it cannot hold.
pub fn supervised(argc: c_int, argv: *const *const c_char) -> c_int {
    let at = match form(&words(argc, argv)) {
        Ok(at) => at,
        Err(why) => {
            say(&[b"spwn-supervise: refused: ", why.as_bytes(), b"\n"]);
            return FAILED;
        }
    };
    let ran = system::run(argv, at);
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
