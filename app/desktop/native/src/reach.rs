use std::io;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, TcpStream};
use std::time::Duration;

// value: the words a try of Local Network is said in, as the window reads them (`shell/macos.ts`, `reachedOf`): the
// value: connection went through, macOS dropped it, this Mac has no network of machines to try, or the kernel said
// value: something else, which tells nothing.
pub const SAID: [&str; 4] = ["allowed", "dropped", "no-network", "unread"];

// value: the port a try knocks on, discard's, which nothing of a Mac serves: a refusal came back, so the way is open.
pub const PORT: u16 = 9;

// value: how long a try waits for the gateway: it answers on this Mac itself, at once, unless macOS holds the try.
pub const PATIENCE: Duration = Duration::from_secs(2);

// invariant: the network of the machines is the hypervisor's bridge on this Mac, an interface `bridge` with an IPv4
// invariant: address that is not link-local (Thunderbolt Bridge, `bridge0`, has none or a link-local one); its address
// invariant: is the gateway the machines are reached through. A Mac that runs no machine has no such bridge.
pub fn gateway_among(interfaces: impl IntoIterator<Item = (String, Ipv4Addr)>) -> Option<Ipv4Addr> {
    interfaces
        .into_iter()
        .filter(|(name, address)| {
            name.starts_with("bridge")
                && !address.is_link_local()
                && !address.is_loopback()
                && !address.is_unspecified()
        })
        .min_by(|one, other| one.0.cmp(&other.0))
        .map(|(_, address)| address)
}

// invariant: every IPv4 address of this computer by the name of its interface, as `getifaddrs` lists them; a list
// invariant: that cannot be read is empty.
pub fn interfaces() -> Vec<(String, Ipv4Addr)> {
    let mut first: *mut libc::ifaddrs = std::ptr::null_mut();
    if unsafe { libc::getifaddrs(&mut first) } != 0 {
        return Vec::new();
    }
    let mut found = Vec::new();
    let mut at = first;
    while !at.is_null() {
        let one = unsafe { &*at };
        if !one.ifa_addr.is_null()
            && i32::from(unsafe { (*one.ifa_addr).sa_family }) == libc::AF_INET
        {
            let address: libc::sockaddr_in = unsafe { std::ptr::read_unaligned(one.ifa_addr.cast()) };
            let name = unsafe { std::ffi::CStr::from_ptr(one.ifa_name) }
                .to_string_lossy()
                .into_owned();
            found.push((name, Ipv4Addr::from(u32::from_be(address.sin_addr.s_addr))));
        }
        at = one.ifa_next;
    }
    unsafe { libc::freeifaddrs(first) };
    found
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

pub fn tried(address: SocketAddr, patience: Duration) -> &'static str {
    said(&TcpStream::connect_timeout(&address, patience))
}

// invariant: one try, from this process, which macOS holds the grant of: to the gateway of the machines, on a port
// invariant: nothing serves; with no network of machines, nothing is tried.
pub fn reach() -> &'static str {
    gateway_among(interfaces()).map_or(SAID[2], |gateway| {
        tried(SocketAddr::V4(SocketAddrV4::new(gateway, PORT)), PATIENCE)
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
