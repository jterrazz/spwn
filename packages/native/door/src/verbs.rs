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

// value: the bytes a call of the system answers, first asked how many they are, then read whole; one that
// grew between the two is the system's refusal.
fn whole(read: impl Fn(*mut u8, usize) -> isize) -> Answer<Vec<u8>> {
    let size = read(core::ptr::null_mut(), 0);
    if size < 0 {
        return Err(refused());
    }
    let mut held = vec![0u8; size as usize];
    if size > 0 {
        let got = read(held.as_mut_ptr(), held.len());
        if got < 0 {
            return Err(refused());
        }
        held.truncate(got as usize);
    }
    Ok(held)
}

#[cfg(target_os = "linux")]
fn listed(fd: c_int, held: *mut u8, size: usize) -> isize {
    unsafe { libc::flistxattr(fd, held.cast(), size) }
}

#[cfg(target_os = "macos")]
fn listed(fd: c_int, held: *mut u8, size: usize) -> isize {
    unsafe { libc::flistxattr(fd, held.cast(), size, 0) }
}

#[cfg(target_os = "linux")]
fn attribute(fd: c_int, name: &CStr, held: *mut u8, size: usize) -> isize {
    unsafe { libc::fgetxattr(fd, name.as_ptr(), held.cast(), size) }
}

#[cfg(target_os = "macos")]
fn attribute(fd: c_int, name: &CStr, held: *mut u8, size: usize) -> isize {
    unsafe { libc::fgetxattr(fd, name.as_ptr(), held.cast(), size, 0, 0) }
}

// value: each extended attribute of an open file with its value; a disk that keeps none has none.
fn attributes(fd: c_int) -> Answer<Vec<(CString, Vec<u8>)>> {
    let names = match whole(|held, size| listed(fd, held, size)) {
        Err(libc::ENOTSUP) => return Ok(Vec::new()),
        told => told?,
    };
    let mut held = Vec::new();
    for name in names.split(|byte| *byte == 0).filter(|name| !name.is_empty()) {
        let name = CString::new(name).map_err(|_| libc::EINVAL)?;
        let value = whole(|held, size| attribute(fd, &name, held, size))?;
        held.push((name, value));
    }
    Ok(held)
}

// invariant: a mark is written by hand: the formatter of the library is linked with the unwinding this door has none of.
fn mark(kind: &str, said: &str) -> String {
    let mut held = String::from(kind);
    held.push(' ');
    held.push_str(said);
    held
}

fn digit(value: u32) -> char {
    char::from_digit(value, 16).unwrap_or('0')
}

fn numbered(kind: &str, mut number: u32, base: u32) -> String {
    let mut digits = vec![digit(number % base)];
    while number >= base {
        number /= base;
        digits.push(digit(number % base));
    }
    let mut held = mark(kind, "");
    held.extend(digits.iter().rev());
    held
}

fn valued(kind: &str, name: &str, value: &[u8]) -> String {
    let mut held = mark(kind, name);
    held.push(' ');
    for byte in value {
        held.push(digit(u32::from(byte >> 4)));
        held.push(digit(u32::from(byte & 15)));
    }
    held
}

// value: where a Linux keeps the access list of a file: in one attribute, which takes the place of the list here.
#[cfg(target_os = "linux")]
const ACCESS: &CStr = c"system.posix_acl_access";

#[cfg(target_os = "linux")]
fn kind(name: &CStr) -> &'static str {
    if name == ACCESS { "list" } else { "attribute" }
}

#[cfg(target_os = "macos")]
fn kind(_name: &CStr) -> &'static str {
    "attribute"
}

#[cfg(target_os = "linux")]
fn own(_fd: c_int, _stat: &libc::stat) -> Answer<Vec<String>> {
    Ok(Vec::new())
}

#[cfg(target_os = "macos")]
extern "C" {
    fn acl_get_fd_np(fd: c_int, kind: c_int) -> *mut c_void;
    fn acl_to_text(list: *mut c_void, size: *mut isize) -> *mut libc::c_char;
    fn acl_free(held: *mut c_void) -> c_int;
    fn acl_init(count: c_int) -> *mut c_void;
    fn acl_set_fd(fd: c_int, list: *mut c_void) -> c_int;
}

// value: the one kind of access list a Mac keeps, as its `sys/acl.h` numbers it.
#[cfg(target_os = "macos")]
const ACL_TYPE_EXTENDED: c_int = 0x100;

// value: what a Mac alone keeps on a file: its flags, and each line of its access list; a file with no list has none.
#[cfg(target_os = "macos")]
fn own(fd: c_int, stat: &libc::stat) -> Answer<Vec<String>> {
    let mut held = vec![numbered("flags", stat.st_flags, 10)];
    let list = unsafe { acl_get_fd_np(fd, ACL_TYPE_EXTENDED) };
    if list.is_null() {
        return match refused() {
            libc::ENOENT | libc::ENOTSUP | libc::EOPNOTSUPP => Ok(held),
            number => Err(number),
        };
    }
    let text = unsafe { acl_to_text(list, core::ptr::null_mut()) };
    let told = if text.is_null() {
        Err(refused())
    } else {
        let said = String::from_utf8(unsafe { CStr::from_ptr(text) }.to_bytes().to_vec());
        unsafe { acl_free(text.cast()) };
        said.map_err(|_| libc::EILSEQ)
    };
    unsafe { acl_free(list) };
    held.extend(told?.lines().filter(|line| !line.starts_with("!#")).map(|line| mark("list", line)));
    Ok(held)
}

fn stated(fd: c_int) -> Answer<libc::stat> {
    let mut stat: libc::stat = unsafe { mem::zeroed() };
    done(unsafe { libc::fstat(fd, &mut stat) })?;
    Ok(stat)
}

// value: all an open file carries beside its text and its dates, one line each, the kind then what it is: its mode in
// octal, its owner and its group by number, its flags on a Mac, its access list, and each attribute by its name, a
// space and its value in hex.
pub fn marks(fd: c_int) -> Answer<Vec<String>> {
    let stat = stated(fd)?;
    let mut held = vec![
        numbered("mode", stat.st_mode as u32 & MODE, 8),
        numbered("owner", stat.st_uid, 10),
        numbered("group", stat.st_gid, 10),
    ];
    held.extend(own(fd, &stat)?);
    for (name, value) in attributes(fd)? {
        let said = name.to_str().map_err(|_| libc::EILSEQ)?;
        held.push(valued(kind(&name), said, &value));
    }
    Ok(held)
}

// invariant: all one open file carries is put on another, no byte of its text, by the system and no program. What the
// system left out without a word shows when the marks of the two are compared, which is the caller's to do. The access
// list is put whole by hand, since the system leaves there what the folder gave the new file, and so is each attribute it
// wrote otherwise, as it does the mark of a download.
#[cfg(target_os = "macos")]
pub fn carry(from: c_int, to: c_int) -> Answer<()> {
    let [had, given] = [from, to].map(|fd| unsafe { acl_get_fd_np(fd, ACL_TYPE_EXTENDED) });
    if !had.is_null() || !given.is_null() {
        let list = if had.is_null() { unsafe { acl_init(0) } } else { had };
        let put = done(unsafe { acl_set_fd(to, list) });
        for one in [list, given] {
            unsafe { acl_free(one) };
        }
        put?;
    }
    let all = libc::COPYFILE_STAT | libc::COPYFILE_XATTR;
    done(unsafe { libc::fcopyfile(from, to, core::ptr::null_mut(), all) })?;
    let there = attributes(to)?;
    for (name, value) in attributes(from)?.iter().filter(|one| !there.contains(one)) {
        unsafe { libc::fsetxattr(to, name.as_ptr(), value.as_ptr().cast(), value.len(), 0, 0) };
    }
    Ok(())
}

// invariant: the mode is set after the owner, which clears two of its bits, and the access list after the mode, which
// writes over it. A list the folder gave the new file is taken away when the old one has none.
#[cfg(target_os = "linux")]
pub fn carry(from: c_int, to: c_int) -> Answer<()> {
    let (was, is) = (stated(from)?, stated(to)?);
    if (was.st_uid, was.st_gid) != (is.st_uid, is.st_gid) {
        done(unsafe { libc::fchown(to, was.st_uid, was.st_gid) })?;
    }
    let (held, there) = (attributes(from)?, attributes(to)?);
    let listed = |all: &[(CString, Vec<u8>)]| all.iter().any(|(name, _)| name.as_c_str() == ACCESS);
    if listed(&there) && !listed(&held) {
        done(unsafe { libc::fremovexattr(to, ACCESS.as_ptr()) })?;
    }
    done(unsafe { libc::fchmod(to, was.st_mode & MODE) })?;
    for one in held.iter().filter(|one| !there.contains(one)) {
        let (name, value) = one;
        done(unsafe { libc::fsetxattr(to, name.as_ptr(), value.as_ptr().cast(), value.len(), 0) })?;
    }
    Ok(())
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
