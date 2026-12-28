use std::cell::{Cell, RefCell};
use std::io;
use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4, UdpSocket};
use std::time::Duration;

use super::{answered, asked as asked_once, held, sent, Stood, BRIEF, DATAGRAM, EVERY, GROUP, HOPS, SAID, TRIES};

// value: what macOS answers the datagram of an app Local Network is not granted to, and a failure that is not its hold.
fn hold() -> io::Result<usize> {
    Err(io::Error::from_raw_os_error(libc::EHOSTUNREACH))
}

fn down() -> io::Result<usize> {
    Err(io::Error::from_raw_os_error(libc::ENETDOWN))
}

// value: an ask over sends that answer `each` in turn, then hold: its word, how many left, how many waits it made.
fn asked(first: bool, tries: usize, each: Vec<io::Result<usize>>) -> (&'static str, usize, usize) {
    let left = RefCell::new(each.into_iter());
    let sends = Cell::new(0);
    let waits = Cell::new(0);
    let said = answered(
        first,
        tries,
        &|| {
            sends.set(sends.get() + 1);
            left.borrow_mut().next().unwrap_or_else(hold)
        },
        &|| waits.set(waits.get() + 1),
    );
    (said, sends.get(), waits.get())
}

#[test]
fn the_datagram_is_one_zero_byte_for_the_group_of_mdns_at_the_discard_port_one_hop_away() {
    // Given - what the ask sends, where, and how far

    // Then - one byte, zero, to 224.0.0.251:9, which no router passes on, in the three words the window reads
    assert_eq!(DATAGRAM, [0]);
    assert_eq!(GROUP, SocketAddrV4::new(Ipv4Addr::new(224, 0, 0, 251), 9));
    assert!(GROUP.ip().is_multicast());
    assert_eq!(HOPS, 1);
    assert_eq!(SAID, ["allowed", "not-yet", "refused-or-unreachable"]);
}

#[test]
fn an_ask_waits_for_the_owner_no_longer_than_nineteen_seconds() {
    // Given - how many times an ask sends, and how long it waits between two

    // Then - twenty sends a second apart, so nineteen waits
    assert_eq!(TRIES, 20);
    assert_eq!(EVERY, Duration::from_secs(1));
}

#[test]
fn a_send_puts_the_one_byte_on_the_wire_once_and_nothing_else() {
    // Given - a listener of this Mac alone, on a port of its own
    let listener = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).expect("a listener is bound");
    listener
        .set_read_timeout(Some(Duration::from_millis(300)))
        .expect("the listener waits a moment");
    let SocketAddr::V4(at) = listener.local_addr().expect("the listener has an address") else {
        panic!("the listener is on IPv4");
    };

    // When - the datagram is sent to it
    let left = sent(at).expect("the datagram leaves");
    let mut read = [7u8; 8];
    let (first, _) = listener.recv_from(&mut read).expect("the datagram arrives");
    let second = listener.recv_from(&mut read);

    // Then - one byte left, the zero, and no second datagram follows it
    assert_eq!(left, 1);
    assert_eq!((first, read[0]), (1, 0));
    assert!(second.is_err());
}

#[test]
fn only_no_route_to_the_host_is_the_hold_of_macos() {
    // Given - a datagram that left, one macOS held, and one that failed another way

    // Then - the hold is the one error macOS answers an app not allowed
    assert!(!held(&Ok(1)));
    assert!(held(&hold()));
    assert!(!held(&down()));
    assert!(!held(&Err(io::Error::from_raw_os_error(libc::ENETUNREACH))));
}

#[test]
fn an_ask_is_allowed_at_the_first_datagram_that_leaves_and_sends_no_more() {
    // Given - an app already allowed, and one the owner allows while the prompt is up

    // When - each asks
    let at_once = asked(true, TRIES, vec![Ok(1)]);
    let after_the_prompt = asked(true, TRIES, vec![hold(), hold(), Ok(1)]);
    let later = asked(false, TRIES, vec![hold(), Ok(1)]);

    // Then - allowed with one send and no wait, or at the first that leaves, a wait before each send but the first
    assert_eq!(at_once, ("allowed", 1, 0));
    assert_eq!(after_the_prompt, ("allowed", 3, 2));
    assert_eq!(later, ("allowed", 2, 1));
}

#[test]
fn a_first_ask_macos_holds_to_its_end_is_not_yet_and_a_later_one_is_refused_or_unreachable() {
    // Given - an app macOS holds through the whole ask

    // When - it asks for the first time, then again
    let first = asked(true, TRIES, vec![]);
    let again = asked(false, TRIES, vec![]);

    // Then - each sent its twenty and waited nineteen times; only the first, whose prompt may still be up, is not yet
    assert_eq!(first, ("not-yet", 20, 19));
    assert_eq!(again, ("refused-or-unreachable", 20, 19));
}

#[test]
fn a_failure_that_is_not_the_hold_of_macos_is_never_said_not_yet_nor_allowed() {
    // Given - a first ask on a Mac whose network is down, once among holds, and an ask that sends nothing

    // When - each asks
    let unreachable = asked(true, 3, vec![hold(), down(), hold()]);
    let never = asked(true, 0, vec![]);

    // Then - refused or unreachable, since nothing says a prompt waits
    assert_eq!(unreachable, ("refused-or-unreachable", 3, 2));
    assert_eq!(never, ("refused-or-unreachable", 0, 0));
}

#[test]
fn a_process_asks_for_the_first_time_once_whatever_the_ask_found() {
    // Given - a process that never asked, and a macOS that holds every datagram
    let once = Stood::new();
    let ask = || asked_once(&once, false, 2, &hold, &|| ());

    // When - it asks three times
    let said = [ask(), ask(), ask()];

    // Then - not yet the first time alone, since only that one may have raised the prompt
    assert_eq!(said, ["not-yet", "refused-or-unreachable", "refused-or-unreachable"]);
}

#[test]
fn an_overlapping_ask_shares_only_the_outstanding_probe() {
    // Given - two callers and a blocked probe with no socket
    let flight = super::Flight::new(None);
    std::thread::scope(|scope| {
        let first = scope.spawn(|| super::shared(&flight, || {
            while flight.lock().unwrap().as_ref().is_some_and(|own| std::sync::Arc::strong_count(own) < 3) {
                std::thread::yield_now();
            }
            "allowed"
        }));
        while flight.lock().unwrap().is_none() {
            std::thread::yield_now();
        }

        // Then - both see the same reply and a later check runs again
        assert_eq!(super::shared(&flight, || "allowed"), "allowed");
        assert_eq!(first.join().unwrap(), "allowed");
    });
    assert_eq!(super::shared(&flight, || "unread"), "unread");
}

#[test]
fn an_ask_after_a_refusal_waits_for_no_prompt_and_a_network_that_was_down_shortens_none() {
    // Given - a process, and how many times each of its asks sent
    let stood = Stood::new();
    let ask = |send: &dyn Fn() -> io::Result<usize>| {
        let sends = Cell::new(0);
        let said = asked_once(&stood, false, TRIES, &|| { sends.set(sends.get() + 1); send() }, &|| ());
        (said, sends.get())
    };

    // When - its network is down, macOS then holds it three times, lets it through, and holds it once more
    let said = [ask(&down), ask(&hold), ask(&hold), ask(&|| Ok(1)), ask(&hold)];

    // Then - only the ask that follows a refusal is brief: the prompt may still be up in every other
    assert_eq!(BRIEF, 3);
    assert_eq!(
        said,
        [
            ("refused-or-unreachable", 20),
            ("refused-or-unreachable", 20),
            ("refused-or-unreachable", 3),
            ("allowed", 1),
            ("refused-or-unreachable", 20),
        ]
    );
}

#[test]
fn the_first_try_again_after_a_prompt_macos_held_is_brief() {
    // Given - a process, and how many times each of its asks sent
    let stood = Stood::new();
    let ask = |send: &dyn Fn() -> io::Result<usize>| {
        let sends = Cell::new(0);
        let said = asked_once(&stood, false, TRIES, &|| { sends.set(sends.get() + 1); send() }, &|| ());
        (said, sends.get())
    };

    // When - macOS holds the first ask as long as its prompt may be up, then the one a person tries again
    let said = [ask(&hold), ask(&hold), ask(&|| Ok(1))];

    // Then - the second answers within `BRIEF`, and one let through is said at once
    assert_eq!(said, [("not-yet", 20), ("refused-or-unreachable", 3), ("allowed", 1)]);
}

#[test]
fn the_first_ask_after_an_earlier_launch_was_held_is_brief_and_speaks_of_no_prompt() {
    // Given - two launches told that an earlier one was held, and how many times each ask sent
    let ask = |stood: &Stood, send: &dyn Fn() -> io::Result<usize>| {
        let sends = Cell::new(0);
        let said = asked_once(stood, true, TRIES, &|| { sends.set(sends.get() + 1); send() }, &|| ());
        (said, sends.get())
    };
    let [refused, allowed] = [Stood::new(), Stood::new()];

    // When - macOS still holds the one, whose network is then down, and the owner has allowed the other meanwhile
    let still = [ask(&refused, &hold), ask(&refused, &down), ask(&refused, &down)];
    let meanwhile = [ask(&allowed, &|| Ok(1)), ask(&allowed, &hold)];

    // Then - refused within `BRIEF`, allowed at the first that leaves, and what this launch learned then stands alone
    assert_eq!(
        still,
        [("refused-or-unreachable", 3), ("refused-or-unreachable", 3), ("refused-or-unreachable", 20)]
    );
    assert_eq!(meanwhile, [("allowed", 1), ("refused-or-unreachable", 20)]);
}
