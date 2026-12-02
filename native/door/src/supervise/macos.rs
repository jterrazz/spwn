use alloc::vec;
use alloc::vec::Vec;
use core::ffi::{c_char, c_int, c_void};
use core::{mem, ptr};

use libc::pid_t;

use crate::{counted, pause, start, told_ended, Told, GRACE, INTERRUPTS, ROUNDS};

#[repr(C)]
#[derive(Clone, Copy)]
struct Mask {
    success: u32,
    failure: u32,
}

#[repr(C)]
#[derive(Clone, Copy)]
struct Terminal {
    port: i32,
    kind: u32,
    address: [u32; 4],
}

// value: `struct auditinfo_addr` of `<bsm/audit.h>`.
#[repr(C)]
#[derive(Clone, Copy)]
struct Session {
    auid: u32,
    mask: Mask,
    terminal: Terminal,
    asid: i32,
    flags: u64,
}

// value: `struct auditpinfo_addr` of `<bsm/audit.h>`.
#[repr(C)]
#[derive(Clone, Copy)]
struct Asked {
    pid: pid_t,
    auid: u32,
    mask: Mask,
    terminal: Terminal,
    asid: i32,
    flags: u64,
}

extern "C" {
    fn getaudit_addr(session: *mut Session, length: c_int) -> c_int;
    fn setaudit_addr(session: *const Session, length: c_int) -> c_int;
    fn auditon(command: c_int, data: *mut c_void, length: c_int) -> c_int;
}

// value: `AU_ASSIGN_ASID` and `A_GETPINFO_ADDR` of `<bsm/audit.h>`, and `SZOMB` of `<sys/proc.h>`.
const ASSIGN: i32 = -1;
const PROCESS_SESSION: c_int = 28;
const ZOMBIE: u32 = 5;

// value: the audit session a process stands in, none when the system does not say.
fn session_of(pid: pid_t) -> Option<i32> {
    let mut asked: Asked = unsafe { mem::zeroed() };
    asked.pid = pid;
    let told = unsafe { auditon(PROCESS_SESSION, ptr::addr_of_mut!(asked).cast(), mem::size_of::<Asked>() as c_int) };
    (told == 0).then_some(asked.asid)
}

// value: the parent of a process that has not ended, none for one that ended or is gone.
fn parent_of(pid: pid_t) -> Option<pid_t> {
    let mut info: libc::proc_bsdinfo = unsafe { mem::zeroed() };
    let size = mem::size_of::<libc::proc_bsdinfo>() as c_int;
    let told = unsafe { libc::proc_pidinfo(pid, libc::PROC_PIDTBSDINFO, 0, ptr::addr_of_mut!(info).cast(), size) };
    if told != size || info.pbi_status == ZOMBIE {
        return None;
    }
    pid_t::try_from(info.pbi_ppid).ok()
}

struct Held {
    asid: i32,
    queue: c_int,
}

fn watched(queue: c_int, ident: usize, filter: i16, flags: u32) -> bool {
    let change = libc::kevent {
        ident,
        filter,
        flags: libc::EV_ADD | libc::EV_ENABLE,
        fflags: flags,
        data: 0,
        udata: ptr::null_mut(),
    };
    unsafe { libc::kevent(queue, &change, 1, ptr::null_mut(), 0, ptr::null()) == 0 }
}

// invariant: before the step starts, the helper stands in a fresh audit session, which the step and everything it
// starts inherit and only root's `setaudit_addr` leaves; the system must say the session of a process. Every signal
// sudo relays is set aside and watched, SIGPIPE is ignored, and the end of sudo, its parent, is watched; a parent
// already gone refuses the step. Any of these that fails starts nothing.
fn held() -> Result<Held, &'static str> {
    unsafe {
        let parent = libc::getppid();
        let length = mem::size_of::<Session>() as c_int;
        let mut session: Session = mem::zeroed();
        if getaudit_addr(&mut session, length) != 0 {
            return Err("getaudit_addr failed");
        }
        let before = session.asid;
        session.asid = ASSIGN;
        if setaudit_addr(&session, length) != 0 {
            return Err("setaudit_addr failed");
        }
        if getaudit_addr(&mut session, length) != 0 || session.asid == before || session.asid == ASSIGN {
            return Err("no fresh audit session was given");
        }
        if session_of(libc::getpid()) != Some(session.asid) {
            return Err("auditon(A_GETPINFO_ADDR) failed");
        }
        let queue = libc::kqueue();
        if queue < 0 {
            return Err("kqueue failed");
        }
        for signal in INTERRUPTS {
            if libc::signal(signal, libc::SIG_IGN) == libc::SIG_ERR
                || !watched(queue, signal as usize, libc::EVFILT_SIGNAL, 0)
            {
                return Err("a signal cannot be watched");
            }
        }
        if libc::signal(libc::SIGPIPE, libc::SIG_IGN) == libc::SIG_ERR {
            return Err("signal(SIGPIPE) failed");
        }
        if !watched(queue, parent as usize, libc::EVFILT_PROC, libc::NOTE_EXIT) || libc::getppid() != parent {
            return Err("its parent ended before the step started");
        }
        Ok(Held { asid: session.asid, queue })
    }
}

fn waited_for(held: &Held, step: pid_t) -> Result<Told, &'static str> {
    let mut status = 0;
    let ended = |status: &mut c_int| {
        if unsafe { libc::waitpid(step, status, 0) } == step {
            Ok(Told::Ended(*status))
        } else {
            Err("waitpid failed")
        }
    };
    if !watched(held.queue, step as usize, libc::EVFILT_PROC, libc::NOTE_EXIT) {
        return ended(&mut status);
    }
    loop {
        let mut event: libc::kevent = unsafe { mem::zeroed() };
        let got = unsafe { libc::kevent(held.queue, ptr::null(), 0, &mut event, 1, ptr::null()) };
        if got < 0 {
            if unsafe { *libc::__error() } == libc::EINTR {
                continue;
            }
            return Err("kevent failed");
        }
        if got == 1 && event.filter == libc::EVFILT_SIGNAL {
            return Ok(Told::Signal(event.ident as c_int));
        }
        if got == 1 && event.filter == libc::EVFILT_PROC {
            if event.ident == step as usize {
                return ended(&mut status);
            }
            return Ok(Told::Signal(libc::SIGHUP));
        }
    }
}

// value: every pid the system lists.
fn listed() -> Result<Vec<pid_t>, &'static str> {
    let count = unsafe { libc::proc_listallpids(ptr::null_mut(), 0) };
    let room = usize::try_from(count).map_err(|_| "proc_listallpids failed")? + 64;
    let mut pids: Vec<pid_t> = vec![0; room];
    let size = c_int::try_from(room * mem::size_of::<pid_t>()).map_err(|_| "too many processes")?;
    let got = unsafe { libc::proc_listallpids(pids.as_mut_ptr().cast(), size) };
    pids.truncate(usize::try_from(got).map_err(|_| "proc_listallpids failed")?);
    Ok(pids)
}

// value: the members of the step's tree, recomputed each round: every live process of the helper's audit session,
// and every live ppid-descendant of the step, the helper itself aside.
fn members(asid: i32, step: pid_t) -> Result<Vec<pid_t>, &'static str> {
    let own = unsafe { libc::getpid() };
    let alive: Vec<(pid_t, pid_t)> = listed()?
        .into_iter()
        .filter(|&pid| pid > 1 && pid != own)
        .filter_map(|pid| parent_of(pid).map(|parent| (pid, parent)))
        .collect();
    let mut descent = vec![step];
    let mut grown = true;
    while grown {
        grown = false;
        for &(pid, parent) in &alive {
            if descent.contains(&parent) && !descent.contains(&pid) {
                descent.push(pid);
                grown = true;
            }
        }
    }
    Ok(alive
        .into_iter()
        .map(|(pid, _)| pid)
        .filter(|&pid| descent.contains(&pid) || session_of(pid) == Some(asid))
        .collect())
}

// invariant: a pid is stopped, then read again: it is signalled only when it is still in the helper's session or
// still a descendant of a member, and continued otherwise, so a pid given to another process meanwhile is never
// signalled but SIGSTOP and SIGCONT.
fn pinned(asid: i32, among: &[pid_t], pid: pid_t, signal: c_int) -> bool {
    unsafe {
        libc::kill(pid, libc::SIGSTOP);
    }
    let still = session_of(pid) == Some(asid) || parent_of(pid).is_some_and(|parent| among.contains(&parent));
    unsafe {
        libc::kill(pid, if still { signal } else { libc::SIGCONT });
    }
    still
}

fn swept(held: &Held, step: pid_t) -> Result<Vec<pid_t>, &'static str> {
    let mut ended = Vec::new();
    let tree = members(held.asid, step)?;
    let mut among = tree.clone();
    among.push(step);
    for &pid in &tree {
        if pinned(held.asid, &among, pid, libc::SIGTERM) {
            ended.push(pid);
        }
    }
    for &pid in &ended {
        unsafe {
            libc::kill(pid, libc::SIGCONT);
        }
    }
    let mut waited = 0;
    while waited < GRACE {
        unsafe {
            libc::waitpid(step, ptr::null_mut(), libc::WNOHANG);
        }
        if members(held.asid, step)?.is_empty() {
            return Ok(ended);
        }
        pause(20);
        waited += 20;
    }
    for _ in 0..ROUNDS {
        unsafe {
            libc::waitpid(step, ptr::null_mut(), libc::WNOHANG);
        }
        let tree = members(held.asid, step)?;
        if tree.is_empty() {
            return Ok(ended);
        }
        let mut among = tree.clone();
        among.push(step);
        for &pid in &tree {
            if pinned(held.asid, &among, pid, libc::SIGKILL) {
                ended.push(pid);
            }
        }
        pause(5);
    }
    Err("the processes of the step could not all be ended")
}

pub fn run(argv: *const *const c_char, at: usize) -> Result<Told, &'static str> {
    let held = held()?;
    let step = start(argv, at)?;
    let told = waited_for(&held, step)?;
    let ended = swept(&held, step)?;
    if let Told::Ended(_) = told {
        told_ended(counted(ended.into_iter().filter(|&pid| pid != step).collect()));
    }
    Ok(told)
}
