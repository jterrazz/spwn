use std::fs;
use std::net::UdpSocket;
use std::os::fd::{AsRawFd, FromRawFd, IntoRawFd};
use std::os::unix::fs::{symlink, PermissionsExt};
use std::os::unix::net::{UnixDatagram, UnixListener, UnixStream};
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};

use libc::c_int;

use crate::verbs::{self, RENAME_EXCLUSIVE, RENAME_SWAP};

static MADE: AtomicU32 = AtomicU32::new(0);

// value: a folder of one test, under the system's folder for what is temporary, taken away when the test ends, and a
// descriptor that holds it open.
struct Held {
    path: PathBuf,
    dir: c_int,
}

impl Held {
    fn new() -> Held {
        let name = format!("door-{}-{}", std::process::id(), MADE.fetch_add(1, Ordering::SeqCst));
        let path = fs::canonicalize(std::env::temp_dir()).unwrap().join(name);
        fs::create_dir(&path).unwrap();
        fs::create_dir(path.join("held")).unwrap();
        let dir = fs::File::open(path.join("held")).unwrap().into_raw_fd();
        Held { path, dir }
    }

    fn lay(&self, name: &str, data: &str) {
        fs::write(self.path.join("held").join(name), data).unwrap();
    }

    fn holds(&self, name: &str) -> String {
        fs::read_to_string(self.path.join("held").join(name)).unwrap_or_else(|err| format!("<{err}>"))
    }

    fn at(&self, name: &str) -> PathBuf {
        self.path.join("held").join(name)
    }
}

impl Drop for Held {
    fn drop(&mut self) {
        unsafe { libc::close(self.dir) };
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn kind(mode: u32) -> u32 {
    mode & u32::from(libc::S_IFMT)
}

#[test]
fn the_peer_of_a_local_socket_is_the_user_and_the_process_it_runs_as() {
    let (one, _other) = UnixStream::pair().unwrap();
    assert_eq!(verbs::peer(one.as_raw_fd()), Ok((unsafe { libc::getuid() }, unsafe { libc::getpid() })));
}

#[test]
fn a_descriptor_that_is_no_local_socket_has_no_peer() {
    let held = Held::new();
    assert_eq!(verbs::peer(held.dir), Err(libc::ENOTSOCK));
    let network = UdpSocket::bind("127.0.0.1:0").unwrap();
    assert_eq!(verbs::peer(network.as_raw_fd()), Err(libc::EOPNOTSUPP));
    assert_eq!(verbs::peer(c_int::MAX), Err(libc::EBADF));
}

#[test]
fn a_local_socket_with_no_peer_has_none() {
    let alone = UnixDatagram::unbound().unwrap();
    assert_eq!(verbs::peer(alone.as_raw_fd()), Err(libc::ENOTCONN));
}

#[test]
fn a_socket_that_listens_has_no_peer() {
    let held = Held::new();
    let listening = UnixListener::bind(held.at("listening.sock")).unwrap();
    assert_eq!(verbs::peer(listening.as_raw_fd()), Err(libc::ENOTCONN));
}

#[test]
fn a_link_is_never_followed_when_it_is_opened_so() {
    let held = Held::new();
    held.lay("real", "real");
    fs::create_dir(held.at("folder")).unwrap();
    symlink("real", held.at("link")).unwrap();
    symlink("folder", held.at("way")).unwrap();
    let no_link = libc::O_RDONLY | libc::O_NOFOLLOW | libc::O_NONBLOCK;

    assert_eq!(verbs::openat(held.dir, "link", no_link, 0), Err(libc::ELOOP));
    let through = verbs::openat(held.dir, "way", no_link | libc::O_DIRECTORY, 0);
    assert!(through == Err(libc::ELOOP) || through == Err(libc::ENOTDIR), "a link to a folder: got {through:?}");
    let real = unsafe { fs::File::from_raw_fd(verbs::openat(held.dir, "real", no_link, 0).unwrap()) };
    assert!(real.metadata().unwrap().is_file());
}

#[test]
fn a_name_is_one_step_from_the_folder_held() {
    let held = Held::new();
    fs::create_dir(held.at("folder")).unwrap();
    held.lay("folder/file", "file");
    let read = libc::O_RDONLY;
    let make = libc::O_WRONLY | libc::O_CREAT | libc::O_EXCL | libc::O_NOFOLLOW;

    for name in ["folder/file", "/etc/hosts", "", "fi\0le", "../held/folder"] {
        assert_eq!(verbs::openat(held.dir, name, read, 0), Err(libc::EINVAL), "opening {name:?}");
    }
    for name in [".", "..", "folder/new", "/tmp/new"] {
        assert_eq!(verbs::openat(held.dir, name, make, 0o600), Err(libc::EINVAL), "making {name:?}");
        assert_eq!(verbs::mkdirat(held.dir, name, 0o700), Err(libc::EINVAL), "making the folder {name:?}");
        assert_eq!(verbs::unlinkat(held.dir, name, 0), Err(libc::EINVAL), "unlinking {name:?}");
        assert_eq!(verbs::fchmodat(held.dir, name, 0o600), Err(libc::EINVAL), "changing {name:?}");
        assert_eq!(verbs::readlinkat(held.dir, name), Err(libc::EINVAL), "reading the link {name:?}");
    }
    assert_eq!(fs::read_dir(held.at("folder")).unwrap().count(), 1);
    assert_eq!(fs::read_dir(held.at("")).unwrap().count(), 1);

    for step in [".", ".."] {
        let opened = verbs::openat(held.dir, step, read | libc::O_DIRECTORY, 0).unwrap();
        unsafe { libc::close(opened) };
    }
}

#[test]
fn a_file_is_made_through_no_link() {
    let held = Held::new();
    let outside = held.path.join("out");
    symlink(&outside, held.at("dangling")).unwrap();
    let make = libc::O_WRONLY | libc::O_CREAT;

    assert_eq!(verbs::openat(held.dir, "dangling", make, 0o600), Err(libc::EINVAL));
    assert_eq!(verbs::openat(held.dir, "dangling", make | libc::O_EXCL, 0o600), Err(libc::EINVAL));
    assert_eq!(verbs::openat(held.dir, "free", make, 0o600), Err(libc::EINVAL));
    assert_eq!(verbs::openat(held.dir, "dangling", make | libc::O_NOFOLLOW, 0o600), Err(libc::ELOOP));
    assert!(!outside.exists());
    assert!(!held.at("free").exists());
    let made = verbs::openat(held.dir, "made", make | libc::O_NOFOLLOW, 0o600).unwrap();
    unsafe { libc::close(made) };
    assert_eq!(held.holds("made"), "");
}

#[test]
fn a_rename_never_leaves_the_folder_held() {
    let held = Held::new();
    held.lay("new", "new");
    fs::create_dir(held.at("folder")).unwrap();
    held.lay("folder/inner", "inner");
    let outside = held.path.join("out");

    for flags in [0, RENAME_EXCLUSIVE, RENAME_SWAP] {
        for to in ["../out", "folder/new", outside.to_str().unwrap(), "..", ".", ""] {
            assert_eq!(verbs::renameat(held.dir, "new", to, flags), Err(libc::EINVAL), "onto {to:?}");
        }
        for from in ["folder/inner", "../held/new", "..", "."] {
            assert_eq!(verbs::renameat(held.dir, from, "taken", flags), Err(libc::EINVAL), "from {from:?}");
        }
    }
    assert_eq!(held.holds("new"), "new");
    assert_eq!(held.holds("folder/inner"), "inner");
    assert!(!outside.exists());
    assert!(!held.at("taken").exists());
    assert_eq!(verbs::renameat(held.dir, "new", "free", 8), Err(libc::EINVAL));
}

#[test]
fn a_rename_never_replaces() {
    let held = Held::new();
    held.lay("new", "new");
    held.lay("theirs", "theirs");
    for folder in ["made", "kept"] {
        fs::create_dir(held.at(folder)).unwrap();
    }
    held.lay("made/a", "a");
    held.lay("kept/b", "b");

    assert_eq!(verbs::renameat(held.dir, "new", "theirs", RENAME_EXCLUSIVE), Err(libc::EEXIST));
    assert_eq!((held.holds("new"), held.holds("theirs")), ("new".into(), "theirs".into()));
    let onto = verbs::renameat(held.dir, "made", "kept", RENAME_EXCLUSIVE);
    assert!(onto == Err(libc::EEXIST) || onto == Err(libc::ENOTEMPTY), "a folder onto a folder: got {onto:?}");
    assert_eq!((held.holds("made/a"), held.holds("kept/b")), ("a".into(), "b".into()));
    assert_eq!(verbs::renameat(held.dir, "new", "free", RENAME_EXCLUSIVE), Ok(()));
    assert_eq!(held.holds("free"), "new");
}

#[test]
fn a_swap_trades_two_names_and_a_plain_rename_replaces() {
    let held = Held::new();
    held.lay("one", "one");
    held.lay("other", "other");

    assert_eq!(verbs::renameat(held.dir, "one", "other", RENAME_SWAP), Ok(()));
    assert_eq!((held.holds("one"), held.holds("other")), ("other".into(), "one".into()));
    assert_eq!(verbs::renameat(held.dir, "one", "absent", RENAME_SWAP), Err(libc::ENOENT));
    assert_eq!(verbs::renameat(held.dir, "one", "other", 0), Ok(()));
    assert_eq!(held.holds("other"), "other");
    assert!(!held.at("one").exists());
}

#[test]
fn a_stat_follows_a_link_only_when_asked() {
    let held = Held::new();
    held.lay("real", "real");
    symlink("real", held.at("link")).unwrap();

    let link = verbs::fstatat(held.dir, "link", libc::AT_SYMLINK_NOFOLLOW).unwrap();
    assert_eq!(kind(link.mode), u32::from(libc::S_IFLNK));
    let real = verbs::fstatat(held.dir, "link", 0).unwrap();
    assert_eq!((kind(real.mode), real.size, real.nlink, real.uid), (u32::from(libc::S_IFREG), 4, 1, unsafe { libc::getuid() }));
    let named = verbs::fstatat(held.dir, "real", libc::AT_SYMLINK_NOFOLLOW).unwrap();
    assert_eq!((real.dev, real.ino), (named.dev, named.ino));
    assert_eq!(verbs::fstatat(held.dir, "absent", 0), Err(libc::ENOENT));
    assert_eq!(verbs::fstatat(held.dir, held.at("real").to_str().unwrap(), 0), Err(libc::EINVAL));
    assert_eq!(verbs::fstatat(held.dir, "real", libc::AT_REMOVEDIR), Err(libc::EINVAL));
    let above = verbs::fstatat(held.dir, "../held", 0).unwrap();
    assert_eq!((above.dev, above.ino), { let own = verbs::fstatat(held.dir, ".", 0).unwrap(); (own.dev, own.ino) });
}

#[test]
fn a_folder_is_listed_by_its_names_and_its_place_never_moves() {
    let held = Held::new();
    for name in ["b", "a", ".hidden"] {
        held.lay(name, name);
    }
    fs::create_dir(held.at("folder")).unwrap();

    for _ in 0..2 {
        let mut names = verbs::readdir(held.dir).unwrap();
        names.sort();
        assert_eq!(names, [".hidden", "a", "b", "folder"]);
    }
    let file = verbs::openat(held.dir, "a", libc::O_RDONLY, 0).unwrap();
    assert_eq!(verbs::readdir(file), Err(libc::ENOTDIR));
    unsafe { libc::close(file) };
}

#[cfg(target_os = "linux")]
#[test]
fn a_name_that_is_no_text_lists_no_name() {
    use std::ffi::OsStr;
    use std::os::unix::ffi::OsStrExt;

    let held = Held::new();
    held.lay("text", "text");
    fs::write(held.path.join("held").join(OsStr::from_bytes(b"no-\xff-text")), "bytes").unwrap();

    assert_eq!(verbs::readdir(held.dir), Err(libc::EILSEQ));
}

#[test]
#[ignore = "the other process in the file lock test"]
fn the_writer_seen_by_a_reader() {
    let file = fs::File::open("config.json").unwrap();
    println!("writer={}", verbs::writer(file.as_raw_fd()).unwrap());
}

#[test]
fn the_writer_can_be_observed_without_taking_a_lock() {
    let held = Held::new();
    held.lay("config.json", "");
    let file = fs::File::create(held.at("config.json")).unwrap();
    let mut lock: libc::flock = unsafe { std::mem::zeroed() };
    lock.l_type = libc::F_WRLCK as _;
    assert_eq!(unsafe { libc::fcntl(file.as_raw_fd(), libc::F_SETLK, &lock) }, 0);
    let probe = || {
        let read = Command::new(std::env::current_exe().unwrap())
            .args(["--exact", "verbs_test::the_writer_seen_by_a_reader", "--ignored", "--nocapture"])
            .current_dir(held.path.join("held"))
            .output()
            .unwrap();
        assert!(read.status.success());
        String::from_utf8(read.stdout).unwrap()
    };
    assert!(probe().contains(&format!("writer={}", std::process::id())));
    drop(file);
    assert!(probe().contains("writer=0"));
}

#[test]
fn a_lock_another_holds_is_an_answer_and_never_a_wait() {
    let held = Held::new();
    let one = verbs::openat(held.dir, ".", libc::O_RDONLY | libc::O_DIRECTORY, 0).unwrap();
    let other = verbs::openat(held.dir, ".", libc::O_RDONLY | libc::O_DIRECTORY, 0).unwrap();

    assert_eq!(verbs::flock(one, libc::LOCK_EX | libc::LOCK_NB), Ok(()));
    assert_eq!(verbs::flock(other, libc::LOCK_EX | libc::LOCK_NB), Err(libc::EWOULDBLOCK));
    assert_eq!(verbs::flock(other, libc::LOCK_SH | libc::LOCK_NB), Err(libc::EWOULDBLOCK));
    assert_eq!(verbs::flock(other, libc::LOCK_EX), Err(libc::EINVAL));
    assert_eq!(verbs::flock(other, libc::LOCK_SH), Err(libc::EINVAL));
    assert_eq!(verbs::flock(one, libc::LOCK_UN), Ok(()));
    assert_eq!(verbs::flock(other, libc::LOCK_EX | libc::LOCK_NB), Ok(()));
    unsafe {
        libc::close(one);
        libc::close(other);
    }
}

// invariant: what is typed ahead is let go whole, a line not ended with it, and what is typed after is read.
#[test]
fn what_was_typed_at_a_terminal_is_let_go() {
    let held = Held::new();
    assert_eq!(verbs::tcflush(held.dir), Err(libc::ENOTTY));
    unsafe {
        let person = libc::posix_openpt(libc::O_RDWR | libc::O_NOCTTY);
        assert!(person >= 0 && libc::grantpt(person) == 0 && libc::unlockpt(person) == 0);
        let terminal = libc::open(libc::ptsname(person), libc::O_RDWR | libc::O_NOCTTY);
        assert!(terminal >= 0);
        let typed = |keys: &str| {
            assert_eq!(libc::write(person, keys.as_ptr().cast(), keys.len()), keys.len() as isize);
            let mut shown = 0;
            while shown < keys.len() {
                let mut echo = [0u8; 64];
                shown += libc::read(person, echo.as_mut_ptr().cast(), echo.len()) as usize;
            }
        };
        typed("no\nye");
        assert_eq!(verbs::tcflush(terminal), Ok(()));
        typed("s\n");
        let mut line = [0u8; 64];
        let count = libc::read(terminal, line.as_mut_ptr().cast(), line.len());
        assert_eq!(&line[..count as usize], b"s\n");
        libc::close(terminal);
        libc::close(person);
    }
}

#[test]
fn a_mode_is_changed_through_no_link() {
    let held = Held::new();
    held.lay("real", "real");
    fs::set_permissions(held.at("real"), fs::Permissions::from_mode(0o644)).unwrap();
    symlink("real", held.at("link")).unwrap();
    let mode = |name: &str| fs::metadata(held.at(name)).unwrap().permissions().mode() & 0o7777;

    assert_eq!(verbs::fchmodat(held.dir, "link", 0o600), Err(libc::ELOOP));
    assert_eq!(mode("real"), 0o644);
    assert_eq!(verbs::fchmodat(held.dir, "real", 0o10600), Err(libc::EINVAL));
    assert_eq!(verbs::fchmodat(held.dir, "real", 0o600), Ok(()));
    assert_eq!(mode("real"), 0o600);
    assert_eq!(verbs::mkdirat(held.dir, "folder", 0o700), Ok(()));
    assert_eq!(verbs::fchmodat(held.dir, "folder", 0o755), Ok(()));
    assert_eq!(mode("folder"), 0o755);
}

#[test]
fn a_link_is_read_and_a_name_taken_away_without_following_it() {
    let held = Held::new();
    held.lay("real", "real");
    symlink("real", held.at("link")).unwrap();
    fs::create_dir(held.at("folder")).unwrap();

    assert_eq!(verbs::readlinkat(held.dir, "link"), Ok("real".into()));
    assert_eq!(verbs::readlinkat(held.dir, "real"), Err(libc::EINVAL));
    assert_eq!(verbs::unlinkat(held.dir, "link", 0), Ok(()));
    assert_eq!(held.holds("real"), "real");
    assert_eq!(verbs::unlinkat(held.dir, "real", libc::AT_SYMLINK_NOFOLLOW), Err(libc::EINVAL));
    assert!(verbs::unlinkat(held.dir, "folder", 0).is_err());
    assert_eq!(verbs::unlinkat(held.dir, "folder", libc::AT_REMOVEDIR), Ok(()));
    assert_eq!(verbs::unlinkat(held.dir, "folder", libc::AT_REMOVEDIR), Err(libc::ENOENT));
}

#[test]
fn no_descriptor_the_door_opens_is_left_to_a_program_started() {
    let held = Held::new();
    held.lay("file", "file");
    let closes = |fd: c_int| unsafe { libc::fcntl(fd, libc::F_GETFD) } & libc::FD_CLOEXEC != 0;

    let make = libc::O_WRONLY | libc::O_CREAT | libc::O_EXCL | libc::O_NOFOLLOW;
    let by_name = verbs::openat(held.dir, "file", libc::O_RDONLY, 0).unwrap();
    let made = verbs::openat(held.dir, "made", make, 0o600).unwrap();
    assert!(closes(by_name) && closes(made));
    assert_eq!(verbs::openat(held.dir, "other", make, 0o10000), Err(libc::EINVAL));
    unsafe {
        libc::close(by_name);
        libc::close(made);
    }
}

#[test]
fn the_session_is_read_and_a_folder_entered_by_its_descriptor_alone() {
    let held = Held::new();
    held.lay("file", "file");
    let file = verbs::openat(held.dir, "file", libc::O_RDONLY, 0).unwrap();

    assert_eq!(verbs::getsid(0), Ok(unsafe { libc::getsid(0) }));
    assert_eq!(verbs::getsid(c_int::MAX), Err(libc::ESRCH));
    assert_eq!(verbs::fchdir(file), Err(libc::ENOTDIR));
    assert_eq!(verbs::fchdir(c_int::MAX), Err(libc::EBADF));
    unsafe { libc::close(file) };
}

#[test]
fn the_group_of_a_process_is_read() {
    assert_eq!(verbs::getpgid(0), Ok(unsafe { libc::getpgid(0) }));
    assert_eq!(verbs::getpgid(c_int::MAX), Err(libc::ESRCH));
}

#[test]
fn a_copy_of_a_descriptor_reads_the_same_file_and_is_closed_to_a_program_started() {
    let held = Held::new();
    held.lay("file", "file");
    let file = verbs::openat(held.dir, "file", libc::O_RDONLY, 0).unwrap();
    let copy = verbs::dup(file).unwrap();

    let mut one: libc::stat = unsafe { std::mem::zeroed() };
    let mut other: libc::stat = unsafe { std::mem::zeroed() };
    unsafe {
        libc::fstat(file, &mut one);
        libc::fstat(copy, &mut other);
    }
    assert_ne!(copy, file);
    assert_eq!((one.st_dev, one.st_ino), (other.st_dev, other.st_ino));
    assert_eq!(unsafe { libc::fcntl(copy, libc::F_GETFD) } & libc::FD_CLOEXEC, libc::FD_CLOEXEC);
    assert_eq!(verbs::dup(c_int::MAX), Err(libc::EBADF));
    unsafe {
        libc::close(copy);
        libc::close(file);
    }
}

#[test]
fn a_link_is_made_right_under_the_folder_held_open_and_names_what_it_was_given() {
    let held = Held::new();
    held.lay("real", "real");

    assert_eq!(verbs::symlinkat(held.dir, "link", "real"), Ok(()));
    assert_eq!(fs::read_link(held.at("link")).unwrap().to_str(), Some("real"));
    assert_eq!(verbs::symlinkat(held.dir, "far", "/etc/passwd"), Ok(()));
    assert_eq!(fs::read_link(held.at("far")).unwrap().to_str(), Some("/etc/passwd"));
    assert_eq!(verbs::symlinkat(held.dir, "link", "other"), Err(libc::EEXIST));
    for name in ["..", ".", "a/b", "/abs", ""] {
        assert_eq!(verbs::symlinkat(held.dir, name, "real"), Err(libc::EINVAL), "{name}");
    }
    assert_eq!(verbs::symlinkat(held.dir, "empty", ""), Err(libc::EINVAL));
}

#[test]
fn a_second_name_is_given_in_the_folder_held_open_and_never_through_a_link() {
    let held = Held::new();
    held.lay("real", "real");
    symlink("real", held.at("link")).unwrap();

    assert_eq!(verbs::linkat(held.dir, "real", "again"), Ok(()));
    assert_eq!(verbs::fstatat(held.dir, "real", 0).unwrap().nlink, 2);
    assert_eq!(verbs::linkat(held.dir, "link", "linked"), Ok(()));
    let linked = verbs::fstatat(held.dir, "linked", libc::AT_SYMLINK_NOFOLLOW).unwrap();
    assert_eq!(kind(linked.mode), u32::from(libc::S_IFLNK));
    assert_eq!(verbs::linkat(held.dir, "real", "again"), Err(libc::EEXIST));
    assert_eq!(verbs::linkat(held.dir, "absent", "other"), Err(libc::ENOENT));
    for name in ["..", ".", "a/b", "/abs", ""] {
        assert_eq!(verbs::linkat(held.dir, name, "other"), Err(libc::EINVAL), "{name}");
        assert_eq!(verbs::linkat(held.dir, "real", name), Err(libc::EINVAL), "{name}");
    }
}

// value: what `the_account_is_the_listed_one_whatever_the_environment_says` starts this program to run, alone, in the
// environment it hands: it prints the account the door answers there.
#[test]
#[ignore = "run by the test of the account, in an environment of its own"]
fn the_account_asked_in_the_environment_given() {
    let account = verbs::getpwuid().unwrap();
    println!("account: {} {}", account.name, account.home);
}

#[test]
fn the_account_is_the_listed_one_whatever_the_environment_says() {
    let listed = Command::new("/bin/sh")
        .args(["-c", "name=$(/usr/bin/id -un); eval \"echo $name ~$name\""])
        .env_clear()
        .output()
        .unwrap();
    let asked = Command::new(std::env::current_exe().unwrap())
        .args(["--exact", "verbs_test::the_account_asked_in_the_environment_given", "--ignored", "--nocapture"])
        .env_clear()
        .envs([("HOME", "/nowhere"), ("USER", "evil"), ("LOGNAME", "evil")])
        .output()
        .unwrap();

    let expected = String::from_utf8(listed.stdout).unwrap();
    let printed = String::from_utf8(asked.stdout).unwrap();
    let account = printed.lines().find_map(|line| line.strip_prefix("account: "));
    assert!(asked.status.success(), "{printed}");
    assert_eq!(account, Some(expected.trim()));
    assert!(!expected.contains("/nowhere") && !expected.starts_with("evil "));
}
