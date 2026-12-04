use std::fs;
use std::io::{self, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpListener};
use std::os::fd::AsRawFd;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use super::{address_of, guests, hardware, reached, running, said, tried, LEASES, PORT, SAID};

// value: the lease list of a Mac as its DHCP server writes it: one machine leased twice, the later lease last read
// value: first, its hardware address written without the leading zeros of each byte; another machine; a lease with
// value: no hardware address.
const LISTED: &str = "{
\tname=dev
\tip_address=192.168.64.9
\thw_address=1,e6:2f:e:0:1:aa
\tidentifier=1,e6:2f:e:0:1:aa
\tlease=0x6750abcd
}
{
\tname=dev
\tip_address=192.168.64.5
\thw_address=1,e6:2f:e:0:1:aa
\tidentifier=1,e6:2f:e:0:1:aa
\tlease=0x6750ab00
}
{
\tname=other
\tip_address=192.168.64.7
\thw_address=1,2:0:0:0:0:7
\tlease=0x6750ffff
}
{
\tname=bare
\tip_address=192.168.64.8
\tlease=0x6750ffff
}
";

// value: a folder of its own under the system's folder of temporary files, gone at the end of the test.
struct Scratch(PathBuf);

impl Scratch {
    fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!("spwn-reach-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&path);
        fs::create_dir_all(&path).expect("a scratch folder is made");
        Self(path)
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

// value: a guest of the engine's tart, a folder of its name holding the configuration `tart` writes.
fn guest(folder: &Path, name: &str, config: &str) -> PathBuf {
    let at = folder.join(name);
    fs::create_dir_all(&at).expect("a guest's folder is made");
    fs::write(at.join("config.json"), config).expect("a guest's configuration is written");
    at.join("config.json")
}

fn configured(mac: &str) -> String {
    format!("{{\"version\":1,\"os\":\"linux\",\"arch\":\"arm64\",\"cpuCount\":4,\"macAddress\":\"{mac}\"}}")
}

// value: the variable that hands the run below the configuration it holds, and the word it says once it holds it.
const HOLDS: &str = "SPWN_REACH_HOLDS";
const HELD: &[u8] = b"spwn-reach-held";

// value: a run of a guest as `tart run` holds it: another process, this test program started again on the one test
// value: below, holding a write lock on the guest's configuration for as long as it lives, ended when dropped.
struct Run(Child);

impl Run {
    fn of(config: &Path) -> Self {
        let mut child = Command::new(std::env::current_exe().expect("this test program"))
            .args(["--exact", "reach::tests::a_run_of_a_guest", "--ignored", "--nocapture"])
            .env(HOLDS, config)
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .expect("the run starts");
        let mut out = child.stdout.take().expect("the run's output");
        let mut said = Vec::new();
        let mut byte = [0u8; 1];
        while !said.windows(HELD.len()).any(|window| window == HELD) {
            assert_eq!(out.read(&mut byte).expect("the run says"), 1, "the run ended: {said:?}");
            said.push(byte[0]);
        }
        Self(child)
    }
}

impl Drop for Run {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

#[test]
#[ignore = "the run of a guest Run::of starts, holding its lock until it is ended"]
fn a_run_of_a_guest() {
    let Some(config) = std::env::var_os(HOLDS) else {
        return;
    };
    let file = fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(config)
        .expect("the configuration opens");
    let mut lock: libc::flock = unsafe { std::mem::zeroed() };
    lock.l_type = libc::F_WRLCK as _;
    lock.l_whence = libc::SEEK_SET as _;
    assert_eq!(unsafe { libc::fcntl(file.as_raw_fd(), libc::F_SETLK, &lock) }, 0);
    let mut out = io::stdout();
    out.write_all(HELD).expect("it says it holds");
    out.flush().expect("it says it now");
    loop {
        std::thread::sleep(Duration::from_secs(60));
    }
}

#[test]
fn a_hardware_address_is_read_as_tart_writes_it_and_as_the_lease_list_does() {
    // Then - each byte one or two hex digits, six of them; anything else names no machine
    let mac = [0xe6, 0x2f, 0x0e, 0x00, 0x01, 0xaa];
    assert_eq!(hardware("e6:2f:0e:00:01:aa"), Some(mac));
    assert_eq!(hardware("e6:2f:e:0:1:aa"), Some(mac));
    assert_eq!(hardware("E6:2F:0E:00:01:AA"), Some(mac));
    assert_eq!(hardware("e6:2f:0e:00:01"), None);
    assert_eq!(hardware("e6:2f:0e:00:01:aa:01"), None);
    assert_eq!(hardware("e6:2f:0e:00:01:aaa"), None);
    assert_eq!(hardware("e6:2f:0e:00:01:"), None);
    assert_eq!(hardware(""), None);
}

#[test]
fn a_machine_is_found_in_the_lease_list_by_its_hardware_address_its_latest_lease_first() {
    // Given - the lease list of a Mac, and the machines it names or not
    let dev = hardware("e6:2f:0e:00:01:aa").expect("an address");
    let other = hardware("02:00:00:00:00:07").expect("an address");
    let unknown = hardware("02:00:00:00:00:99").expect("an address");

    // Then - each leased machine has its latest lease's address; one never leased has none; the list is the system's
    assert_eq!(address_of(dev, LISTED), Some(Ipv4Addr::new(192, 168, 64, 9)));
    assert_eq!(address_of(other, LISTED), Some(Ipv4Addr::new(192, 168, 64, 7)));
    assert_eq!(address_of(unknown, LISTED), None);
    assert_eq!(address_of(dev, ""), None);
    assert_eq!(address_of(dev, "{\n\thw_address=1,e6:2f:e:0:1:aa\n\tlease=0x1\n}\n"), None);
    assert_eq!(LEASES, "/var/db/dhcpd_leases");
}

#[test]
fn the_machines_are_the_engines_own_found_under_the_home_never_another_folder() {
    // Then - the guests of the engine's tart under a home written clean; none without one
    assert_eq!(
        guests(Some("/Users/owner".into())),
        Some(PathBuf::from("/Users/owner/.local/share/spwn-next/vms/vms"))
    );
    assert_eq!(guests(None), None);
    assert_eq!(guests(Some("owner".into())), None);
    assert_eq!(guests(Some("/Users/owner/../other".into())), None);
    assert_eq!(guests(Some("".into())), None);
}

#[test]
fn a_machine_runs_while_its_run_holds_the_lock_on_its_configuration() {
    // Given - a guest stopped, the same guest run, a guest with no hardware address, and a folder with no guest
    let scratch = Scratch::new("running");
    let config = guest(&scratch.0, "dev", &configured("e6:2f:0e:00:01:aa"));
    let bare = guest(&scratch.0, "bare", "{\"version\":1}");

    // Then - stopped, it is no running machine; run, it is, by its address; one unread never is
    assert_eq!(running(&config), None);
    let run = Run::of(&config);
    assert_eq!(running(&config), hardware("e6:2f:0e:00:01:aa"));
    drop(run);
    assert_eq!(running(&config), None);
    let held = Run::of(&bare);
    assert_eq!(running(&bare), None);
    drop(held);
    assert_eq!(running(&scratch.0.join("gone").join("config.json")), None);
}

#[test]
fn with_no_machine_running_nothing_is_tried_and_the_step_is_never_allowed() {
    // Given - a listener every try would reach, and the lease list naming a guest at its address
    let listener = TcpListener::bind("127.0.0.1:0").expect("a port is free");
    let port = listener.local_addr().expect("an address").port();
    let leases = "{\n\tip_address=127.0.0.1\n\thw_address=1,e6:2f:e:0:1:aa\n\tlease=0x1\n}\n";
    let scratch = Scratch::new("none");
    let patience = Duration::from_secs(2);

    // When - the folder of guests is missing, empty, or holds that guest stopped
    let missing = reached(&scratch.0.join("vms"), leases, port, patience);
    let empty = reached(&scratch.0, leases, port, patience);
    guest(&scratch.0, "dev", &configured("e6:2f:0e:00:01:aa"));
    let stopped = reached(&scratch.0, leases, port, patience);

    // Then - each says no machine, and the listener was never reached
    assert_eq!([missing, empty, stopped], ["no-machine"; 3]);
    listener.set_nonblocking(true).expect("the listener is told not to wait");
    assert_eq!(
        listener.accept().map(|_| ()).map_err(|error| error.kind()),
        Err(io::ErrorKind::WouldBlock)
    );
}

#[test]
fn a_running_machine_with_no_lease_is_not_tried() {
    // Given - a guest that runs, which the lease list does not name yet
    let scratch = Scratch::new("unleased");
    let config = guest(&scratch.0, "dev", &configured("e6:2f:0e:00:01:aa"));
    let _run = Run::of(&config);
    let leases = LISTED.replace("e6:2f:e", "e6:2f:f");

    // Then - no machine to try
    assert_eq!(reached(&scratch.0, &leases, 1, Duration::from_secs(2)), "no-machine");
}

#[test]
fn a_running_machine_is_tried_once_at_its_lease_and_allowed_only_where_the_connection_went_through() {
    // Given - a guest that runs, leased on this computer's own address, where a listener waits
    let scratch = Scratch::new("tried");
    let config = guest(&scratch.0, "dev", &configured("e6:2f:0e:00:01:aa"));
    let _run = Run::of(&config);
    let listener = TcpListener::bind("127.0.0.1:0").expect("a port is free");
    let port = listener.local_addr().expect("an address").port();
    let leases = "{\n\tip_address=127.0.0.1\n\thw_address=1,e6:2f:e:0:1:aa\n\tlease=0x1\n}\n";

    // When - it is tried
    let found = reached(&scratch.0, leases, port, Duration::from_secs(2));

    // Then - allowed; one connection reached the listener, sent nothing and was closed at once
    assert_eq!(found, "allowed");
    let (mut accepted, _) = listener.accept().expect("the try connected once");
    accepted.set_read_timeout(Some(Duration::from_secs(2))).expect("a read is bounded");
    let mut sent = Vec::new();
    assert_eq!(accepted.read_to_end(&mut sent).expect("the try closed"), 0);
    listener.set_nonblocking(true).expect("the listener is told not to wait");
    assert!(listener.accept().is_err(), "a second connection was made");
    assert_eq!(PORT, 22);
}

#[test]
fn a_running_machine_the_kernel_never_reaches_is_dropped() {
    // Given - a guest that runs, leased on an address of documentation no route reaches
    let scratch = Scratch::new("dropped");
    let config = guest(&scratch.0, "dev", &configured("e6:2f:0e:00:01:aa"));
    let _run = Run::of(&config);
    let leases = "{\n\tip_address=192.0.2.1\n\thw_address=1,e6:2f:e:0:1:aa\n\tlease=0x1\n}\n";

    // Then - dropped, never allowed
    assert_eq!(reached(&scratch.0, leases, 22, Duration::from_millis(300)), "dropped");
}

#[test]
fn a_try_is_said_allowed_where_it_went_through_and_dropped_where_the_kernel_held_it() {
    // Given - each answer the kernel gives a connect, by its errno
    let failed = |errno: i32| Err(io::Error::from_raw_os_error(errno));

    // Then - refused went there and back, allowed; no route and timed out are the drop macOS makes; any other is unread
    assert_eq!(said(&failed(libc::ECONNREFUSED)), "allowed");
    assert_eq!(said(&failed(libc::EHOSTUNREACH)), "dropped");
    assert_eq!(said(&failed(libc::ENETUNREACH)), "dropped");
    assert_eq!(said(&failed(libc::ETIMEDOUT)), "dropped");
    assert_eq!(said(&Err(io::Error::from(io::ErrorKind::TimedOut))), "dropped");
    assert_eq!(said(&failed(libc::EADDRNOTAVAIL)), "unread");
    assert_eq!(SAID, ["allowed", "dropped", "no-machine", "unread"]);
}

#[test]
fn a_real_try_that_reaches_a_listener_or_a_closed_port_is_allowed() {
    // Given - a listener on this computer, and the port it held once closed
    let listener = TcpListener::bind("127.0.0.1:0").expect("a port is free");
    let open = listener.local_addr().expect("the listener has an address");
    let closed = {
        let gone = TcpListener::bind("127.0.0.1:0").expect("a port is free");
        gone.local_addr().expect("the listener has an address")
    };

    // When - each is tried as the window's try does
    let patience = Duration::from_secs(2);

    // Then - both went through: one connected, the other refused
    assert_eq!(tried(open, patience), "allowed");
    assert_eq!(tried(closed, patience), "allowed");
    assert!(matches!(open, SocketAddr::V4(_)));
}
