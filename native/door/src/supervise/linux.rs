use alloc::vec::Vec;
use core::ffi::CStr;
use core::mem;

use libc::pid_t;

use crate::{reaped, Told};

pub struct Held(libc::sigset_t);

// invariant: before the step starts, the helper is the subreaper of everything the step starts, so every orphan comes
// back to it, and it is told SIGHUP when sudo, its parent, dies; a parent already gone refuses the step. Either call
// that fails starts nothing.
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
    Ok(Held(mask))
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

// value: the parent a `stat` file of `/proc` names, the second word after the name in parentheses.
fn parent_of(pid: &[u8]) -> Option<pid_t> {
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
    let close = line[..read].iter().rposition(|&byte| byte == b')')?;
    number(line[close + 1..read].split(|&byte| byte == b' ').filter(|word| !word.is_empty()).nth(1)?)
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
            if let Some(pid) = number(name).filter(|_| parent_of(name).is_some_and(|up| parents.contains(&up))) {
                found.push(pid);
            }
            entry = libc::readdir(proc);
        }
        libc::closedir(proc);
    }
    Ok(found)
}

// invariant: the step's tree is every descendant of the helper, walked top-down from its own children, which it does
// not reap meanwhile; asked to stop them, each level is stopped before the next is read, so a stopped parent reaps
// nothing and the pids of its children cannot be given to another process before they are signalled.
pub fn tree(_held: &Held, stop: bool) -> Result<Vec<pid_t>, &'static str> {
    let mut tree: Vec<pid_t> = Vec::new();
    let mut level = children_of(&[unsafe { libc::getpid() }])?;
    while !level.is_empty() {
        for &pid in level.iter().filter(|_| stop) {
            unsafe { libc::kill(pid, libc::SIGSTOP) };
        }
        tree.extend_from_slice(&level);
        level = children_of(&level)?;
        level.retain(|pid| !tree.contains(pid));
    }
    Ok(tree)
}
