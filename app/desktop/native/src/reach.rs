use std::ffi::OsString;
use std::fs;
use std::io;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, TcpStream};
use std::os::fd::AsRawFd;
use std::path::{Path, PathBuf};
use std::time::Duration;

// value: the words a try of Local Network is said in, as the window reads them (`shell/macos.ts`, `reachedOf`): the
// value: connection to a running machine went through, macOS dropped it, no machine of the engine runs to try, or the
// value: kernel said something else, which tells nothing.
pub const SAID: [&str; 4] = ["allowed", "dropped", "no-machine", "unread"];

// value: the port a try knocks on, ssh's, the one the engine's own connections to a machine take.
pub const PORT: u16 = 22;

// value: how long a try waits for the machine: it runs on this Mac, so it answers at once, unless macOS holds the try.
pub const PATIENCE: Duration = Duration::from_secs(2);

// value: the lease list of this Mac's DHCP server, which the hypervisor's machines take their addresses from: the
// value: list `tart ip` reads, the engine's way to the address of a machine.
pub const LEASES: &str = "/var/db/dhcpd_leases";

// value: where the engine's `tart` keeps its guests under the home: TART_HOME, the folder `vms` of the engine's data
// value: (`core/machine/hypervisor/internal/infrastructure/tart/home.ts`), then `tart`'s own folder `vms`.
const GUESTS: &str = concat!(".local/share/", env!("SPWN_LEAF"), "/vms/vms");

// value: a hardware address, as a guest's configuration and the lease list each write it.
pub type Hardware = [u8; 6];

// invariant: a hardware address is six bytes of one or two hex digits each, joined by colons: `tart` writes each byte
// invariant: in two, the lease list drops a byte's leading zero; anything else names no machine.
pub fn hardware(text: &str) -> Option<Hardware> {
    let mut read = [0u8; 6];
    let mut bytes = text.split(':');
    for byte in &mut read {
        let digits = bytes.next()?;
        if digits.is_empty() || digits.len() > 2 {
            return None;
        }
        *byte = u8::from_str_radix(digits, 16).ok()?;
    }
    bytes.next().is_none().then_some(read)
}

// invariant: a machine's address is the one its latest lease gives its hardware address, as `tart ip` reads the
// invariant: list: an entry between braces, its `ip_address`, its `hw_address` after the `1,` of Ethernet, and its
// invariant: `lease`, the hex time it ends; an entry missing one of them gives nothing.
pub fn address_of(machine: Hardware, leases: &str) -> Option<Ipv4Addr> {
    leases
        .split('}')
        .filter_map(|entry| {
            let field = |name: &str| {
                entry.lines().find_map(|line| {
                    line.trim()
                        .strip_prefix(name)
                        .and_then(|rest| rest.strip_prefix('='))
                })
            };
            let address = field("ip_address")?.parse::<Ipv4Addr>().ok()?;
            let leased = hardware(field("hw_address")?.strip_prefix("1,")?)?;
            let ends = u64::from_str_radix(field("lease")?.strip_prefix("0x")?, 16).ok()?;
            (leased == machine).then_some((ends, address))
        })
        .max_by_key(|(ends, _)| *ends)
        .map(|(_, address)| address)
}

// invariant: the engine's guests are found under the home alone, written absolute and clean, as the engine places
// invariant: its folder of data (`core/kernel/configuration/place.ts`); a home missing or not clean finds none.
pub fn guests(home: Option<OsString>) -> Option<PathBuf> {
    let home = home?.into_string().ok()?;
    let clean = home == "/"
        || (home.starts_with('/')
            && home
                .split('/')
                .skip(1)
                .all(|step| !step.is_empty() && step != "." && step != ".."));
    clean.then(|| Path::new(&home).join(GUESTS))
}

// invariant: a guest runs while its run holds the lock `tart run` takes on its configuration, read as `tart` reads it,
// invariant: by asking the kernel who holds it; a running guest is said by the hardware address its configuration
// invariant: gives, and one whose configuration cannot be read, or gives none, is no machine to try.
pub fn running(config: &Path) -> Option<Hardware> {
    let file = fs::File::open(config).ok()?;
    let mut lock: libc::flock = unsafe { std::mem::zeroed() };
    lock.l_type = libc::F_RDLCK as _;
    lock.l_whence = libc::SEEK_SET as _;
    if unsafe { libc::fcntl(file.as_raw_fd(), libc::F_GETLK, &mut lock) } != 0
        || i32::from(lock.l_type) == i32::from(libc::F_UNLCK)
    {
        return None;
    }
    let read: serde_json::Value = serde_json::from_reader(file).ok()?;
    hardware(read.get("macAddress")?.as_str()?)
}

// invariant: a try is allowed where it went through, connected or refused, since either came back; dropped where the
// invariant: kernel held it, as macOS does to an app Local Network is not granted to: no route to the host or the
// invariant: network, or no answer in time; anything else is unread, never guessed.
pub fn said(tried: &io::Result<TcpStream>) -> &'static str {
    match tried {
        Ok(_) => SAID[0],
        Err(error) if error.kind() == io::ErrorKind::ConnectionRefused => SAID[0],
        Err(error)
            if error.kind() == io::ErrorKind::TimedOut
                || matches!(
                    error.raw_os_error(),
                    Some(libc::EHOSTUNREACH | libc::ENETUNREACH | libc::ETIMEDOUT)
                ) =>
        {
            SAID[1]
        }
        Err(_) => SAID[3],
    }
}

// invariant: one connection, which sends nothing and is closed as soon as it is said.
pub fn tried(address: SocketAddr, patience: Duration) -> &'static str {
    said(&TcpStream::connect_timeout(&address, patience))
}

// invariant: the machine tried is the first running guest, by name, that the lease list gives an address; with none,
// invariant: nothing is tried, and the step is never said allowed.
pub fn reached(folder: &Path, leases: &str, port: u16, patience: Duration) -> &'static str {
    let mut names: Vec<PathBuf> = fs::read_dir(folder)
        .map(|listed| listed.filter_map(|one| one.ok().map(|one| one.path())).collect())
        .unwrap_or_default();
    names.sort();
    names
        .iter()
        .filter_map(|guest| running(&guest.join("config.json")))
        .find_map(|machine| address_of(machine, leases))
        .map_or(SAID[2], |address| {
            tried(SocketAddr::V4(SocketAddrV4::new(address, port)), patience)
        })
}

// invariant: one try, from this process, which macOS holds the grant of, to a running machine of the engine at the
// invariant: address the lease list gives it: the very way the engine's connections take, never an address the
// invariant: window or the wire hands.
pub fn reach() -> &'static str {
    guests(std::env::var_os("HOME")).map_or(SAID[2], |folder| {
        let leases = fs::read_to_string(LEASES).unwrap_or_default();
        reached(&folder, &leases, PORT, PATIENCE)
    })
}

// invariant: the window's Ask on Local Network tries it once, off the main thread, since a try may wait its patience.
#[tauri::command]
pub async fn window_local_network() -> &'static str {
    reach()
}

#[cfg(target_os = "macos")]
extern "C" {
    fn spwn_local_network_open();
}

// invariant: the window's button to System Settings opens its pane of Local Network; off macOS there is none.
#[tauri::command]
pub fn window_local_network_open() {
    #[cfg(target_os = "macos")]
    unsafe {
        spwn_local_network_open();
    }
}

#[cfg(test)]
#[path = "reach_test.rs"]
mod tests;
