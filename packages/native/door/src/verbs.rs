use alloc::ffi::CString;
use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;
use core::ffi::CStr;
use core::mem;

use libc::{c_int, c_void};

// value: what a verb answers: its value, or the number the system gave for why not.
pub type Answer<T> = Result<T, c_int>;

// value: what the system says of a file: where it is, what it is, whose it is, how many names it has and how long it is.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Stat {
    pub dev: u64,
    pub ino: u64,
    pub mode: u32,
    pub nlink: u64,
    pub uid: u32,
    pub size: i64,
}

// value: the two ways a rename can refuse to lose a name, as this system numbers them.
#[cfg(target_os = "linux")]
pub const RENAME_EXCLUSIVE: u32 = libc::RENAME_NOREPLACE;
#[cfg(target_os = "linux")]
pub const RENAME_SWAP: u32 = libc::RENAME_EXCHANGE;
#[cfg(target_os = "macos")]
pub const RENAME_EXCLUSIVE: u32 = libc::RENAME_EXCL;
#[cfg(target_os = "macos")]
pub const RENAME_SWAP: u32 = libc::RENAME_SWAP;

// value: the nine bits of permission and the three above them: every bit a mode may hold.
const MODE: u32 = 0o7777;

#[cfg(target_os = "linux")]
fn errno() -> *mut c_int {
    unsafe { libc::__errno_location() }
}

#[cfg(target_os = "macos")]
fn errno() -> *mut c_int {
    unsafe { libc::__error() }
}

fn refused() -> c_int {
    match unsafe { *errno() } {
        0 => libc::EIO,
        number => number,
    }
}

fn ran(answer: c_int) -> Answer<c_int> {
    if answer < 0 { Err(refused()) } else { Ok(answer) }
}

fn done(answer: c_int) -> Answer<()> {
    ran(answer).map(|_| ())
}

// invariant: a path is given to the system as it was written, never cut short at a zero byte, and never empty.
fn path(written: &str) -> Answer<CString> {
    if written.is_empty() {
        return Err(libc::EINVAL);
    }
    CString::new(written).map_err(|_| libc::EINVAL)
}

// invariant: a path below a folder held open starts at that folder: the system reads one that starts at the root from
// the root, whatever folder is held.
fn below(written: &str) -> Answer<CString> {
    if written.starts_with('/') { Err(libc::EINVAL) } else { path(written) }
}

// invariant: one name is one step from the folder held open: it holds no separator, so it is that folder, the one
// above it, or something right under it, and nothing further.
fn step(written: &str) -> Answer<CString> {
    if written.contains('/') { Err(libc::EINVAL) } else { path(written) }
}

// invariant: an entry is a name right under the folder held open: never that folder itself and never the one above it,
// so what is made, renamed, changed or taken away is always in the folder that is held.
fn entry(written: &str) -> Answer<CString> {
    if written == "." || written == ".." { Err(libc::EINVAL) } else { step(written) }
}

fn bits(mode: u32) -> Answer<libc::mode_t> {
    if mode & !MODE != 0 { Err(libc::EINVAL) } else { Ok(mode as libc::mode_t) }
}

fn told(stat: &libc::stat) -> Stat {
    Stat {
        dev: stat.st_dev as u64,
        ino: stat.st_ino as u64,
        mode: stat.st_mode as u32,
        nlink: stat.st_nlink as u64,
        uid: stat.st_uid,
        size: stat.st_size as i64,
    }
}

// invariant: the peer is asked of a local socket that has one, and is the user the system holds for the process at
// its other end, and that process, 0 once the system names none. A descriptor that is no local socket answers no user; so does a socket the system names no peer
// of, one that listens among them, which Linux would answer by the user who listens.
pub fn peer(fd: c_int) -> Answer<(u32, c_int)> {
    let mut address: libc::sockaddr_storage = unsafe { mem::zeroed() };
    let whole = mem::size_of::<libc::sockaddr_storage>() as libc::socklen_t;
    let mut size = whole;
    done(unsafe { libc::getsockname(fd, (&raw mut address).cast::<libc::sockaddr>(), &mut size) })?;
    if c_int::from(address.ss_family) != libc::AF_UNIX {
        return Err(libc::EOPNOTSUPP);
    }
    size = whole;
    done(unsafe { libc::getpeername(fd, (&raw mut address).cast::<libc::sockaddr>(), &mut size) })?;
    credentials(fd)
}

// invariant: an option the system answers at another size than asked is no answer.
fn option<T>(fd: c_int, level: c_int, name: c_int, held: &mut T) -> Answer<()> {
    let whole = mem::size_of::<T>() as libc::socklen_t;
    let mut size = whole;
    done(unsafe { libc::getsockopt(fd, level, name, (held as *mut T).cast::<c_void>(), &mut size) })?;
    if size == whole { Ok(()) } else { Err(libc::ENOTCONN) }
}

#[cfg(target_os = "linux")]
fn credentials(fd: c_int) -> Answer<(u32, c_int)> {
    let mut held = libc::ucred { pid: 0, uid: u32::MAX, gid: u32::MAX };
    option(fd, libc::SOL_SOCKET, libc::SO_PEERCRED, &mut held)?;
    if held.uid == u32::MAX { Err(libc::ENOTCONN) } else { Ok((held.uid, held.pid)) }
}

#[cfg(target_os = "macos")]
fn credentials(fd: c_int) -> Answer<(u32, c_int)> {
    let mut held: libc::xucred = unsafe { mem::zeroed() };
    (held.cr_version, held.cr_uid) = (u32::MAX, u32::MAX);
    option(fd, libc::SOL_LOCAL, libc::LOCAL_PEERCRED, &mut held)?;
    let mut pid: libc::pid_t = 0;
    let _ = option(fd, libc::SOL_LOCAL, libc::LOCAL_PEERPID, &mut pid);
    let known = held.cr_version == libc::XUCRED_VERSION && held.cr_uid != u32::MAX;
    if known { Ok((held.cr_uid, pid)) } else { Err(libc::ENOTCONN) }
}

// invariant: a name is opened one step from the folder held open, and a file is made right under it alone, through
// no link: the system would make it where a link at that name points, so making is refused unless no link is followed.
// No descriptor the door opens is left to a program this process starts.
pub fn openat(dir: c_int, written: &str, flags: c_int, mode: u32) -> Answer<c_int> {
    let making = flags & libc::O_CREAT != 0;
    if making && flags & libc::O_NOFOLLOW == 0 {
        return Err(libc::EINVAL);
    }
    let name = if making { entry(written)? } else { step(written)? };
    let mode = bits(mode)?;
    ran(unsafe { libc::openat(dir, name.as_ptr(), flags | libc::O_CLOEXEC, libc::c_uint::from(mode)) })
}

// invariant: only what says what a file is may follow a link, and only when asked to.
pub fn fstatat(dir: c_int, written: &str, flags: c_int) -> Answer<Stat> {
    let name = below(written)?;
    if flags & !libc::AT_SYMLINK_NOFOLLOW != 0 {
        return Err(libc::EINVAL);
    }
    let mut stat: libc::stat = unsafe { mem::zeroed() };
    done(unsafe { libc::fstatat(dir, name.as_ptr(), &mut stat, flags) })?;
    Ok(told(&stat))
}

pub fn mkdirat(dir: c_int, written: &str, mode: u32) -> Answer<()> {
    let name = entry(written)?;
    let mode = bits(mode)?;
    done(unsafe { libc::mkdirat(dir, name.as_ptr(), mode) })
}

pub fn unlinkat(dir: c_int, written: &str, flags: c_int) -> Answer<()> {
    let name = entry(written)?;
    if flags & !libc::AT_REMOVEDIR != 0 {
        return Err(libc::EINVAL);
    }
    done(unsafe { libc::unlinkat(dir, name.as_ptr(), flags) })
}

// invariant: a rename is between two names of the one folder held open, so nothing is renamed into it or out of it;
// asked to be exclusive it never replaces what is at the name, and asked to swap it trades the two.
pub fn renameat(dir: c_int, from: &str, to: &str, flags: u32) -> Answer<()> {
    let from = entry(from)?;
    let to = entry(to)?;
    match flags {
        0 => done(unsafe { libc::renameat(dir, from.as_ptr(), dir, to.as_ptr()) }),
        RENAME_EXCLUSIVE | RENAME_SWAP => renamed(dir, &from, &to, flags),
        _ => Err(libc::EINVAL),
    }
}

#[cfg(target_os = "linux")]
fn renamed(dir: c_int, from: &CStr, to: &CStr, flags: u32) -> Answer<()> {
    done(unsafe { libc::renameat2(dir, from.as_ptr(), dir, to.as_ptr(), flags) })
}

#[cfg(target_os = "macos")]
fn renamed(dir: c_int, from: &CStr, to: &CStr, flags: u32) -> Answer<()> {
    done(unsafe { libc::renameatx_np(dir, from.as_ptr(), dir, to.as_ptr(), flags) })
}

// invariant: the mode of a name is changed through no link, on both systems: the name is opened with no link followed
// and without waiting on what it is, and the mode is set on what was opened, so nothing put at the name between the
// two is reached.
pub fn fchmodat(dir: c_int, written: &str, mode: u32) -> Answer<()> {
    let name = entry(written)?;
    let mode = bits(mode)?;
    let how = libc::O_RDONLY | libc::O_NOFOLLOW | libc::O_NONBLOCK | libc::O_CLOEXEC;
    let opened = ran(unsafe { libc::openat(dir, name.as_ptr(), how) })?;
    let changed = done(unsafe { libc::fchmod(opened, mode) });
    unsafe { libc::close(opened) };
    changed
}

pub fn readlinkat(dir: c_int, written: &str) -> Answer<String> {
    let name = entry(written)?;
    let mut held = vec![0u8; libc::PATH_MAX as usize];
    let read = unsafe { libc::readlinkat(dir, name.as_ptr(), held.as_mut_ptr().cast(), held.len()) };
    if read < 0 {
        return Err(refused());
    }
    held.truncate(read as usize);
    String::from_utf8(held).map_err(|_| libc::EILSEQ)
}

// invariant: a folder is listed through a descriptor of its own, opened from the one held, so the place of the held
// one in its listing never moves; a name that is no text is an answer of no names at all, never a name made up.
pub fn readdir(fd: c_int) -> Answer<Vec<String>> {
    let again = ran(unsafe { libc::openat(fd, c".".as_ptr(), libc::O_RDONLY | libc::O_DIRECTORY | libc::O_CLOEXEC) })?;
    let folder = unsafe { libc::fdopendir(again) };
    if folder.is_null() {
        let why = refused();
        unsafe { libc::close(again) };
        return Err(why);
    }
    let listed = names(folder);
    unsafe { libc::closedir(folder) };
    listed
}

fn names(folder: *mut libc::DIR) -> Answer<Vec<String>> {
    let mut listed = Vec::new();
    loop {
        unsafe { *errno() = 0 };
        let entry = unsafe { libc::readdir(folder) };
        if entry.is_null() {
            return match unsafe { *errno() } {
                0 => Ok(listed),
                number => Err(number),
            };
        }
        let name = unsafe { CStr::from_ptr((*entry).d_name.as_ptr()) }.to_bytes();
        if name == b"." || name == b".." {
            continue;
        }
        listed.push(String::from_utf8(name.to_vec()).map_err(|_| libc::EILSEQ)?);
    }
}

// invariant: the door never waits: a lock another holds is an answer, not a pause of the whole program.
pub fn flock(fd: c_int, operation: c_int) -> Answer<()> {
    let known = [libc::LOCK_UN, libc::LOCK_SH | libc::LOCK_NB, libc::LOCK_EX | libc::LOCK_NB];
    if !known.contains(&operation) {
        return Err(libc::EINVAL);
    }
    done(unsafe { libc::flock(fd, operation) })
}

pub fn fchdir(fd: c_int) -> Answer<()> {
    done(unsafe { libc::fchdir(fd) })
}

pub fn writer(fd: c_int) -> Answer<c_int> {
    let mut lock: libc::flock = unsafe { mem::zeroed() };
    lock.l_type = libc::F_RDLCK as _;
    done(unsafe { libc::fcntl(fd, libc::F_GETLK, &mut lock) })?;
    Ok(if lock.l_type == libc::F_UNLCK as _ { 0 } else { lock.l_pid })
}

// invariant: what was typed at a terminal and not read yet is taken, and how much is answered: a line not ended yet
// shows to no read until line editing is off. The terminal is as it was before this answers, and nothing waits. A
// process left behind its shell is stopped by the first call, until it is brought back: the settings read after that
// are its own, never those the shell edits its lines with.
pub fn ahead(fd: c_int) -> Answer<c_int> {
    while ran(unsafe { libc::tcflow(fd, libc::TCOON) }) == Err(libc::EINTR) {}
    let mut kept: libc::termios = unsafe { mem::zeroed() };
    done(unsafe { libc::tcgetattr(fd, &mut kept) })?;
    let mut open = kept;
    open.c_lflag &= !(libc::ICANON | libc::ECHO);
    open.c_cc[libc::VMIN] = 0;
    open.c_cc[libc::VTIME] = 0;
    let mut keys = [0u8; 4096];
    done(unsafe { libc::tcsetattr(fd, libc::TCSANOW, &open) })?;
    let taken = ran(unsafe { libc::read(fd, keys.as_mut_ptr().cast(), keys.len()) as c_int });
    done(unsafe { libc::tcsetattr(fd, libc::TCSANOW, &kept) })?;
    taken
}

pub fn getsid(pid: c_int) -> Answer<c_int> {
    ran(unsafe { libc::getsid(pid) })
}

pub fn getpgid(pid: c_int) -> Answer<c_int> {
    ran(unsafe { libc::getpgid(pid) })
}

// invariant: a copy of a descriptor is closed to a program this process starts, as every descriptor the door opens.
pub fn dup(fd: c_int) -> Answer<c_int> {
    ran(unsafe { libc::fcntl(fd, libc::F_DUPFD_CLOEXEC, 0) })
}

// invariant: a link is made right under the folder held open, and names the text it is given as it is: the door reads
// nothing at what it names.
pub fn symlinkat(dir: c_int, written: &str, target: &str) -> Answer<()> {
    let name = entry(written)?;
    let target = path(target)?;
    done(unsafe { libc::symlinkat(target.as_ptr(), dir, name.as_ptr()) })
}

// invariant: a second name is given between two names of the one folder held open, and to a link itself, never to
// what it points to: no link is followed.
pub fn linkat(dir: c_int, from: &str, to: &str) -> Answer<()> {
    let from = entry(from)?;
    let to = entry(to)?;
    done(unsafe { libc::linkat(dir, from.as_ptr(), dir, to.as_ptr(), 0) })
}

// value: an account as the system's list of users holds it: its name and its home.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Account {
    pub name: String,
    pub home: String,
}

// value: the most room the entry of one account is read into, 1 MiB; it starts at 1 KiB and doubles while the system
// says it is too small.
const ROOM: usize = 1 << 20;

// invariant: the account is the one the system's list of users holds for the real user of this process, found by
// its number: no variable of the environment, HOME, USER or LOGNAME, is ever read. A user the list does not
// hold has no account, and a name or a home that is no text is refused, never read as another.
pub fn getpwuid() -> Answer<Account> {
    let uid = unsafe { libc::getuid() };
    let mut room = 1024;
    loop {
        let mut entry: libc::passwd = unsafe { mem::zeroed() };
        let mut held: Vec<libc::c_char> = vec![0; room];
        let mut found: *mut libc::passwd = core::ptr::null_mut();
        let told = unsafe { libc::getpwuid_r(uid, &mut entry, held.as_mut_ptr(), held.len(), &mut found) };
        if told == libc::ERANGE && room < ROOM {
            room *= 2;
            continue;
        }
        if told != 0 {
            return Err(told);
        }
        if found.is_null() || entry.pw_name.is_null() || entry.pw_dir.is_null() {
            return Err(libc::ENOENT);
        }
        let text = |held: *const libc::c_char| {
            String::from_utf8(unsafe { CStr::from_ptr(held) }.to_bytes().to_vec()).map_err(|_| libc::EILSEQ)
        };
        return Ok(Account { name: text(entry.pw_name)?, home: text(entry.pw_dir)? });
    }
}
