use alloc::vec::Vec;
use core::ffi::CStr;
use core::mem;

use libc::pid_t;

use crate::{now, pause, reaped, Told};

pub struct Held(libc::sigset_t);

// value: how long a process sent SIGSTOP is waited for to stand stopped, in milliseconds.
const STOPPING: u64 = 1000;

// invariant: before the step starts, the helper is the subreaper of everything the step starts, so every orphan comes
// back to it, and it is told SIGHUP when sudo, its parent, dies; a parent already gone refuses the step; and `/proc`
// shows this process with that parent, so the walks below read this pid namespace's processes. Any of these that fails
// starts nothing.
pub fn held(mask: libc::sigset_t, parent: pid_t) -> Result<Held, &'static str> {
    unsafe {
        if libc::prctl(libc::PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0) != 0 {
            return Err("prctl(PR_SET_CHILD_SUBREAPER) failed");
        }
        if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGHUP as libc::c_ulong, 0, 0, 0) != 0 {
            return Err("prctl(PR_SET_PDEATHSIG) failed");
        }
        if libc::getppid() != parent {
            return Err("its parent ended before the step started");
        }
    }
    if !shows(read_stat(b"self"), parent) {
        return Err("/proc does not show this process");
    }
    Ok(Held(mask))
}

// value: whether what `/proc` says of this process names the parent it has.
pub fn shows(stat: Option<(u8, pid_t)>, parent: pid_t) -> bool {
    stat.is_some_and(|(_, up)| up == parent)
}

pub fn waited(held: &Held, step: pid_t) -> Result<Told, &'static str> {
    loop {
        if let Some(status) = reaped(step) {
            return Ok(Told::Ended(status));
        }
        let mut info: libc::siginfo_t = unsafe { mem::zeroed() };
        let signal = unsafe { libc::sigwaitinfo(&held.0, &mut info) };
        if signal < 0 && unsafe { *libc::__errno_location() } != libc::EINTR {
            return Err("sigwaitinfo failed");
        }
        if signal > 0 && signal != libc::SIGCHLD {
            return Ok(Told::Signal(signal));
        }
    }
}

fn number(digits: &[u8]) -> Option<pid_t> {
    let mut value: pid_t = 0;
    for &digit in digits {
        if !digit.is_ascii_digit() {
            return None;
        }
        value = value.checked_mul(10)?.checked_add(pid_t::from(digit - b'0'))?;
    }
    (!digits.is_empty()).then_some(value)
}

// value: the state and the parent a line of a `stat` file of `/proc` names: the two words after the name in
// parentheses, which may itself hold spaces and parentheses.
pub fn stat_of(line: &[u8]) -> Option<(u8, pid_t)> {
    let close = line.iter().rposition(|&byte| byte == b')')?;
    let mut words = line[close + 1..].split(|&byte| byte == b' ').filter(|word| !word.is_empty());
    let state = *words.next()?.first()?;
    Some((state, number(words.next()?)?))
}

fn read_stat(pid: &[u8]) -> Option<(u8, pid_t)> {
    let mut path = Vec::from(&b"/proc/"[..]);
    path.extend_from_slice(pid);
    path.extend_from_slice(b"/stat\0");
    let mut line = [0u8; 512];
    let read = unsafe {
        let fd = libc::open(path.as_ptr().cast(), libc::O_RDONLY | libc::O_CLOEXEC);
        if fd < 0 {
            return None;
        }
        let read = libc::read(fd, line.as_mut_ptr().cast(), line.len());
        libc::close(fd);
        usize::try_from(read).ok()?
    };
    stat_of(&line[..read])
}

fn named(pid: pid_t) -> Vec<u8> {
    let mut digits = Vec::new();
    let mut left = pid.unsigned_abs();
    loop {
        digits.insert(0, b'0' + (left % 10) as u8);
        left /= 10;
        if left == 0 {
            return digits;
        }
    }
}

// value: every process of this pid namespace whose parent is one of those given, read from `/proc`.
fn children_of(parents: &[pid_t]) -> Result<Vec<pid_t>, &'static str> {
    let mut found = Vec::new();
    unsafe {
        let proc = libc::opendir(c"/proc".as_ptr());
        if proc.is_null() {
            return Err("/proc cannot be read");
        }
        let mut entry = libc::readdir(proc);
        while !entry.is_null() {
            let name = CStr::from_ptr((*entry).d_name.as_ptr()).to_bytes();
            let parented = |pid| read_stat(name).is_some_and(|(_, up)| parents.contains(&up)).then_some(pid);
            if let Some(pid) = number(name).and_then(parented) {
                found.push(pid);
            }
            entry = libc::readdir(proc);
        }
        libc::closedir(proc);
    }
    Ok(found)
}

// invariant: a process sent SIGSTOP is waited for until `/proc` shows it stopped, ended or gone, since the signal is
// delivered after `kill` returns. One that does not stand stopped within the bound (a parent held in vfork by a child
// that never execs) is killed there, which reaches it where SIGSTOP does not, and the walk goes on: its pid stays held
// until its parent, the helper or a stopped process, reaps it, and its children come back to the helper.
fn stood(level: &[pid_t]) {
    let bound = now() + STOPPING;
    for &pid in level {
        loop {
            match read_stat(&named(pid)) {
                None | Some((b'T' | b't' | b'Z', _)) => break,
                Some(_) if now() > bound => {
                    unsafe { libc::kill(pid, libc::SIGKILL) };
                    break;
                }
                Some(_) => pause(1),
            }
        }
    }
}

// invariant: the step's tree is every descendant of the helper, walked top-down from its own children, which it does
// not reap meanwhile. Asked to stop them, each level is stopped, and seen stopped, before the next is read: a stopped
// parent reaps nothing, so the pids of the children read under it cannot be given to another process before they are
// signalled.
pub fn tree(_held: &Held, stop: bool, _ended: &mut Vec<pid_t>) -> Result<Vec<pid_t>, &'static str> {
    let mut tree: Vec<pid_t> = Vec::new();
    let mut level = children_of(&[unsafe { libc::getpid() }])?;
    while !level.is_empty() {
        if stop {
            for &pid in &level {
                unsafe { libc::kill(pid, libc::SIGSTOP) };
            }
            stood(&level);
        }
        tree.extend_from_slice(&level);
        level = children_of(&level)?;
        level.retain(|pid| !tree.contains(pid));
    }
    Ok(tree)
}
