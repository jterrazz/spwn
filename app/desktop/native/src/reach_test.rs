use std::io;
use std::net::{Ipv4Addr, SocketAddr, TcpListener};
use std::time::Duration;

use super::{gateway_among, interfaces, said, tried, PORT, SAID};

fn named(name: &str, address: [u8; 4]) -> (String, Ipv4Addr) {
    (name.to_string(), Ipv4Addr::from(address))
}

#[test]
fn the_network_of_the_machines_is_the_hypervisors_bridge_never_another_interface() {
    // Given - the interfaces of a Mac running a machine: its loopback, its Wi-Fi, Thunderbolt Bridge with a link-local
    // address, and the hypervisor's bridge
    let running = [
        named("lo0", [127, 0, 0, 1]),
        named("en0", [192, 168, 1, 20]),
        named("bridge0", [169, 254, 3, 7]),
        named("bridge100", [192, 168, 64, 1]),
    ];

    // Then - the gateway is the hypervisor's bridge; on a Mac running none there is no network of machines to try
    assert_eq!(gateway_among(running.clone()), Some(Ipv4Addr::new(192, 168, 64, 1)));
    assert_eq!(gateway_among(running[..3].to_vec()), None);
    assert_eq!(gateway_among(Vec::new()), None);
}

#[test]
fn the_interfaces_of_this_computer_are_read_with_its_loopback_among_them() {
    // Given - the interfaces the kernel lists

    // When - they are read
    let read = interfaces();

    // Then - the loopback is among them, by its address
    assert!(read.iter().any(|(_, address)| address.is_loopback()), "{read:?}");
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
    assert_eq!(SAID, ["allowed", "dropped", "no-network", "unread"]);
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
    assert_eq!(PORT, 9);
    assert!(matches!(open, SocketAddr::V4(_)));
}
