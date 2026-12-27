use alloc::vec;
use alloc::vec::Vec;
use core::ffi::{c_int, c_void};
use core::{mem, ptr};

use libc::pid_t;

use crate::{Told, INTERRUPTS};

// value: `struct auditinfo_addr` and `struct auditpinfo_addr` of `<bsm/audit.h>`, read as words of 32 bits: the first
// holds its `ai_asid` at word 9 in 48 bytes, the second its `ap_pid` at word 0 and its `ap_asid` at word 10 in 56.
type Session = [i32; 12];
type Asked = [i32; 14];

extern "C" {
    fn getaudit_addr(session: *mut Session, length: c_int) -> c_int;
    fn setaudit_addr(session: *const Session, length: c_int) -> c_int;
    fn auditon(command: c_int, data: *mut c_void, length: c_int) -> c_int;
}

// value: `AU_ASSIGN_ASID` and `A_GETPINFO_ADDR` of `<bsm/audit.h>`, and `SZOMB` of `<sys/proc.h>`.
const ASSIGN: i32 = -1;
const PROCESS_SESSION: c_int = 28;
const ZOMBIE: u32 = 5;

pub struct Held {
    asid: i32,
    queue: c_int,
}

// value: the audit session a process stands in, none when the system does not say.
fn session_of(pid: pid_t) -> Option<i32> {
    let mut asked: Asked = [0; 14];
    asked[0] = pid;
    let told = unsafe { auditon(PROCESS_SESSION, asked.as_mut_ptr().cast(), mem::size_of::<Asked>() as c_int) };
    (told == 0).then_some(asked[10])
}

// value: the parent of a process that has not ended, none for one that ended or is gone.
fn parent_of(pid: pid_t) -> Option<pid_t> {
    let mut info: libc::proc_bsdinfo = unsafe { mem::zeroed() };
    let size = mem::size_of::<libc::proc_bsdinfo>() as c_int;
    let told = unsafe { libc::proc_pidinfo(pid, libc::PROC_PIDTBSDINFO, 0, ptr::addr_of_mut!(info).cast(), size) };
    (told == size && info.pbi_status != ZOMBIE).then(|| pid_t::try_from(info.pbi_ppid).ok())?
}

fn watched(queue: c_int, ident: usize, filter: i16, flags: u32) -> bool {
    let change = libc::kevent { ident, filter, flags: libc::EV_ADD, fflags: flags, data: 0, udata: ptr::null_mut() };
    unsafe { libc::kevent(queue, &change, 1, ptr::null_mut(), 0, ptr::null()) == 0 }
}

// invariant: before the step starts, the helper stands in a fresh audit session, which the step and everything it
// starts inherit and only root's `setaudit_addr` leaves; the system must say the session of a process. Every signal
// sudo relays, and the end of sudo, its parent, are watched; a parent already gone refuses the step. Any of these that
// fails starts nothing.
pub fn held(_mask: libc::sigset_t, parent: pid_t) -> Result<Held, &'static str> {
    let length = mem::size_of::<Session>() as c_int;
    let mut session: Session = [0; 12];
    if unsafe { getaudit_addr(&mut session, length) } != 0 {
        return Err("getaudit_addr failed");
    }
    let before = session[9];
    session[9] = ASSIGN;
    if unsafe { setaudit_addr(&session, length) } != 0 {
        return Err("setaudit_addr failed");
    }
    if unsafe { getaudit_addr(&mut session, length) } != 0 || session[9] == before || session[9] == ASSIGN {
        return Err("no fresh audit session was given");
    }
    if session_of(unsafe { libc::getpid() }) != Some(session[9]) {
        return Err("auditon(A_GETPINFO_ADDR) failed");
    }
    let queue = unsafe { libc::kqueue() };
    let signals = INTERRUPTS.iter().all(|&signal| watched(queue, signal as usize, libc::EVFILT_SIGNAL, 0));
    if queue < 0 || !signals {
        return Err("a signal cannot be watched");
    }
    if !watched(queue, parent as usize, libc::EVFILT_PROC, libc::NOTE_EXIT) || unsafe { libc::getppid() } != parent {
        return Err("its parent ended before the step started");
    }
    Ok(Held { asid: session[9], queue })
}

pub fn waited(held: &Held, step: pid_t) -> Result<Told, &'static str> {
    let mut status = 0;
    if watched(held.queue, step as usize, libc::EVFILT_PROC, libc::NOTE_EXIT) {
        loop {
            let mut event: libc::kevent = unsafe { mem::zeroed() };
            let got = unsafe { libc::kevent(held.queue, ptr::null(), 0, &mut event, 1, ptr::null()) };
            if got < 0 && unsafe { *libc::__error() } != libc::EINTR {
                return Err("kevent failed");
            }
            if got == 1 && event.filter == libc::EVFILT_SIGNAL {
                return Ok(Told::Signal(event.ident as c_int));
            }
            if got == 1 && event.ident != step as usize {
                return Ok(Told::Signal(libc::SIGHUP));
            }
            if got == 1 {
                break;
            }
        }
    }
    if unsafe { libc::waitpid(step, &mut status, 0) } != step {
        return Err("waitpid failed");
    }
    Ok(Told::Ended(status))
}

// value: the members of the step's tree as the system lists them now: every live process of the helper's audit
// session, and every live ppid-descendant of one, of the helper itself, or of a process already held.
fn members(held: &Held, kept: &[pid_t]) -> Result<Vec<pid_t>, &'static str> {
    let own = unsafe { libc::getpid() };
    let count = usize::try_from(unsafe { libc::proc_listallpids(ptr::null_mut(), 0) }).map_err(|_| "no pid list")?;
    let mut pids: Vec<pid_t> = vec![0; count + 64];
    let size = c_int::try_from(pids.len() * mem::size_of::<pid_t>()).map_err(|_| "too many processes")?;
    let got = unsafe { libc::proc_listallpids(pids.as_mut_ptr().cast(), size) };
    pids.truncate(usize::try_from(got).map_err(|_| "no pid list")?);
    let alive: Vec<(pid_t, pid_t)> = pids
        .into_iter()
        .filter(|&pid| pid > 1 && pid != own)
        .filter_map(|pid| parent_of(pid).map(|parent| (pid, parent)))
        .collect();
    let mut members: Vec<pid_t> =
        alive.iter().map(|&(pid, _)| pid).filter(|&pid| session_of(pid) == Some(held.asid)).collect();
    let mut grown = true;
    while grown {
        grown = false;
        for &(pid, parent) in &alive {
            let held_parent = parent == own || members.contains(&parent) || kept.contains(&parent);
            if held_parent && !members.contains(&pid) {
                members.push(pid);
                grown = true;
            }
        }
    }
    Ok(members)
}

// invariant: the step's tree, recomputed at each call. Asked to stop it, every member is stopped, pass after pass,
// until a pass finds no member it has not stopped, so no member forks or exits while the rest are read; each is then
// read again and kept only while it is still in the session or a child of a member or of the helper, and one that no
// longer is is continued, so a pid given to another process meanwhile is never signalled but SIGSTOP and SIGCONT. A
// member outside the session (what `su -l` or `launchctl asuser` started) is killed there and then, while its parent
// is stopped, never sent SIGTERM: ended by it, its own children would go to launchd, out of the session and out of
// reach. Those are counted in `ended` and not returned.
pub fn tree(held: &Held, stop: bool, ended: &mut Vec<pid_t>) -> Result<Vec<pid_t>, &'static str> {
    if !stop {
        return members(held, &[]);
    }
    let own = unsafe { libc::getpid() };
    let mut stopped: Vec<pid_t> = Vec::new();
    loop {
        let found: Vec<pid_t> = members(held, &stopped)?.into_iter().filter(|pid| !stopped.contains(pid)).collect();
        if found.is_empty() {
            break;
        }
        for &pid in &found {
            unsafe { libc::kill(pid, libc::SIGSTOP) };
        }
        stopped.extend_from_slice(&found);
    }
    let among = stopped.clone();
    let parented = |pid: pid_t| parent_of(pid).is_some_and(|up| up == own || among.contains(&up));
    let mut inside = Vec::new();
    let mut outside = Vec::new();
    for &pid in &stopped {
        if session_of(pid) == Some(held.asid) {
            inside.push(pid);
        } else if parented(pid) {
            outside.push(pid);
        } else {
            unsafe { libc::kill(pid, libc::SIGCONT) };
        }
    }
    for &pid in &outside {
        unsafe { libc::kill(pid, libc::SIGKILL) };
    }
    ended.extend_from_slice(&outside);
    Ok(inside)
}
