use alloc::vec::Vec;
use core::ffi::{c_char, c_int};
use core::{mem, ptr};

use libc::pid_t;

use crate::{counted, pause, start, told_ended, Told, GRACE, INTERRUPTS, ROUNDS};

// value: the signals the helper waits on: the interrupts, and the end of a child.
fn waited() -> libc::sigset_t {
    unsafe {
        let mut mask: libc::sigset_t = mem::zeroed();
        libc::sigemptyset(&mut mask);
        for signal in INTERRUPTS {
            libc::sigaddset(&mut mask, signal);
        }
        libc::sigaddset(&mut mask, libc::SIGCHLD);
        mask
    }
}

// invariant: before the step starts, the helper is the subreaper of everything the step starts, so every orphan comes
// back to it; it is told SIGHUP when sudo, its parent, dies, and a parent already gone refuses the step; every signal
// sudo relays waits for it, blocked, and SIGPIPE is ignored; `/proc` must be readable. Any of these that fails starts
// nothing.
fn held() -> Result<libc::sigset_t, &'static str> {
    unsafe {
        let parent = libc::getppid();
        if libc::prctl(libc::PR_SET_CHILD_SUBREAPER, 1, 0, 0, 0) != 0 {
            return Err("prctl(PR_SET_CHILD_SUBREAPER) failed");
        }
        let mask = waited();
        if libc::sigprocmask(libc::SIG_BLOCK, &mask, ptr::null_mut()) != 0 {
            return Err("sigprocmask failed");
        }
        if libc::signal(libc::SIGPIPE, libc::SIG_IGN) == libc::SIG_ERR {
            return Err("signal(SIGPIPE) failed");
        }
        if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGHUP as libc::c_ulong, 0, 0, 0) != 0 {
            return Err("prctl(PR_SET_PDEATHSIG) failed");
        }
        if libc::getppid() != parent {
            return Err("its parent ended before the step started");
        }
        let proc = libc::opendir(c"/proc".as_ptr());
        if proc.is_null() {
            return Err("/proc cannot be read");
        }
        libc::closedir(proc);
        Ok(mask)
    }
}

// value: the status of the step when it was reaped among the children that ended; every other child that ended is
// reaped and forgotten.
fn reaped(step: pid_t) -> Option<c_int> {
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

// value: whether the helper has no child left, reaped or not, once every child that ended was reaped.
fn childless() -> bool {
    unsafe { libc::waitpid(-1, ptr::null_mut(), libc::WNOHANG) < 0 && *libc::__errno_location() == libc::ECHILD }
}

fn waited_for(mask: &libc::sigset_t, step: pid_t) -> Result<Told, &'static str> {
    loop {
        if let Some(status) = reaped(step) {
            return Ok(Told::Ended(status));
        }
        let mut info: libc::siginfo_t = unsafe { mem::zeroed() };
        let signal = unsafe { libc::sigwaitinfo(mask, &mut info) };
        if signal < 0 {
            if unsafe { *libc::__errno_location() } == libc::EINTR {
                continue;
            }
            return Err("sigwaitinfo failed");
        }
        if signal != libc::SIGCHLD {
            return Ok(Told::Signal(signal));
        }
    }
}

// value: the number a `stat` line of `/proc` gives after the name in parentheses, at the place asked: 1 for the parent.
fn after_name(line: &[u8], place: usize) -> Option<i64> {
    let close = line.iter().rposition(|&byte| byte == b')')?;
    let field = line[close + 1..].split(|&byte| byte == b' ').filter(|word| !word.is_empty()).nth(place)?;
    let mut number: i64 = 0;
    for &digit in field {
        if !digit.is_ascii_digit() {
            return None;
        }
        number = number.checked_mul(10)?.checked_add(i64::from(digit - b'0'))?;
    }
    Some(number)
}

fn parent_of(pid: &[u8]) -> Option<pid_t> {
    let mut path = Vec::with_capacity(pid.len() + 12);
    path.extend_from_slice(b"/proc/");
    path.extend_from_slice(pid);
    path.extend_from_slice(b"/stat\0");
    let mut line = [0u8; 512];
    let read = unsafe {
        let fd = libc::open(path.as_ptr().cast::<c_char>(), libc::O_RDONLY | libc::O_CLOEXEC);
        if fd < 0 {
            return None;
        }
        let read = libc::read(fd, line.as_mut_ptr().cast(), line.len());
        libc::close(fd);
        read
    };
    let read = usize::try_from(read).ok()?;
    after_name(&line[..read], 1).and_then(|parent| pid_t::try_from(parent).ok())
}

fn number(name: &[u8]) -> Option<pid_t> {
    if name.is_empty() || !name.iter().all(u8::is_ascii_digit) {
        return None;
    }
    let mut value: pid_t = 0;
    for &digit in name {
        value = value.checked_mul(10)?.checked_add(pid_t::from(digit - b'0'))?;
    }
    Some(value)
}

// value: every process of this pid namespace whose parent is one of those given, read from `/proc`.
fn children_of(parents: &[pid_t]) -> Result<Vec<pid_t>, &'static str> {
    let mut found = Vec::new();
    unsafe {
        let proc = libc::opendir(c"/proc".as_ptr());
        if proc.is_null() {
            return Err("/proc cannot be read");
        }
        loop {
            let entry = libc::readdir(proc);
            if entry.is_null() {
                break;
            }
            let name = core::ffi::CStr::from_ptr((*entry).d_name.as_ptr()).to_bytes();
            if let Some(pid) = number(name) {
                if parent_of(name).is_some_and(|parent| parents.contains(&parent)) {
                    found.push(pid);
                }
            }
        }
        libc::closedir(proc);
    }
    Ok(found)
}

// invariant: a process is stopped before it is signalled, top-down from the helper's own children, which the helper
// does not reap meanwhile: a stopped parent reaps nothing, so the pids of its children cannot be given to another
// process before they are signalled.
fn stopped_tree() -> Result<Vec<pid_t>, &'static str> {
    let own = unsafe { libc::getpid() };
    let mut tree: Vec<pid_t> = Vec::new();
    let mut level = children_of(&[own])?;
    while !level.is_empty() {
        for &pid in &level {
            unsafe {
                libc::kill(pid, libc::SIGSTOP);
            }
        }
        tree.extend_from_slice(&level);
        level = children_of(&level)?;
        level.retain(|pid| !tree.contains(pid));
    }
    Ok(tree)
}

// invariant: the sweep: every process of the tree stopped, sent SIGTERM, then continued leaf-first, and given the
// grace to end; then, round after round, stopped and killed until the helper has no child left.
fn swept(step: pid_t) -> Result<Vec<pid_t>, &'static str> {
    let mut ended = Vec::new();
    let tree = stopped_tree()?;
    for &pid in &tree {
        unsafe {
            libc::kill(pid, libc::SIGTERM);
        }
    }
    for &pid in tree.iter().rev() {
        unsafe {
            libc::kill(pid, libc::SIGCONT);
        }
    }
    ended.extend_from_slice(&tree);
    let mut waited = 0;
    while waited < GRACE {
        reaped(step);
        if childless() {
            return Ok(ended);
        }
        pause(20);
        waited += 20;
    }
    for _ in 0..ROUNDS {
        reaped(step);
        let tree = stopped_tree()?;
        if tree.is_empty() {
            return Ok(ended);
        }
        for &pid in &tree {
            unsafe {
                libc::kill(pid, libc::SIGKILL);
            }
        }
        ended.extend_from_slice(&tree);
        pause(5);
    }
    Err("the processes of the step could not all be ended")
}

pub fn run(argv: *const *const c_char, at: usize) -> Result<Told, &'static str> {
    let mask = held()?;
    let step = start(argv, at)?;
    let told = waited_for(&mask, step)?;
    let ended = swept(step)?;
    if let Told::Ended(_) = told {
        told_ended(counted(ended.into_iter().filter(|&pid| pid != step).collect()));
    }
    Ok(told)
}
