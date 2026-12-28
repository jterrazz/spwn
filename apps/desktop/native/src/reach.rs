use std::cell::Cell;
use std::io;
use std::net::{Ipv4Addr, SocketAddrV4, UdpSocket};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

// value: the words an ask of Local Network is answered in, as the window reads them (`shell/macos.ts`, `reachedOf`):
// value: the datagram left, so macOS lets the app through; macOS held every one of the first ask this process made,
// value: whose prompt may still be on screen; or the datagram failed another way, which is a refusal or a Mac on no
// value: network, and nothing here tells them apart; or macOS held an ask that follows one it had held whole, so the
// value: owner had the time of its prompt: the one word the next launch is told of.
pub const SAID: [&str; 4] = ["allowed", "not-yet", "refused-or-unreachable", "held"];

// value: where the one datagram goes: the group of mDNS, which every local network has and no router passes on, at the
// value: discard port, where no service reads.
pub const GROUP: SocketAddrV4 = SocketAddrV4::new(Ipv4Addr::new(224, 0, 0, 251), 9);

// value: the datagram: one byte, zero.
pub const DATAGRAM: [u8; 1] = [0];

// value: how far the datagram goes: the link it is sent on, and no router beyond.
pub const HOPS: u32 = 1;

// value: how many times one ask sends, and how long it waits between two: the prompt macOS shows at the first lets the
// value: next one through about a second and a half after the owner's Allow, so an ask waits 19 s for it and no longer.
pub const TRIES: usize = 20;
pub const EVERY: Duration = Duration::from_secs(1);

// value: how many times an ask sends once macOS held one whole: no prompt is left to wait for, so three, two seconds.
pub const BRIEF: usize = 3;

// value: what this process learned of its asks: whether one was made, since the first may have raised the prompt and a
// value: later one never does, and whether macOS held the last one whole, as long as its prompt may be up.
pub struct Stood {
    asked: AtomicBool,
    kept_out: AtomicBool,
}

impl Stood {
    pub const fn new() -> Self {
        Self { asked: AtomicBool::new(false), kept_out: AtomicBool::new(false) }
    }

    // invariant: an earlier launch that was held stands for the first ask of this one, and for no later one.
    fn recall(&self, earlier: bool) {
        if earlier && !self.asked.swap(true, Ordering::SeqCst) {
            self.kept_out.store(true, Ordering::SeqCst);
        }
    }
}

static ASKED: Stood = Stood::new();

// invariant: one socket of this process, bound to no address and no port of its choosing, sends the datagram once to
// invariant: the address it is handed, and is closed; nothing is read from it.
pub fn sent(to: SocketAddrV4) -> io::Result<usize> {
    let socket = UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))?;
    socket.set_multicast_ttl_v4(HOPS)?;
    socket.send_to(&DATAGRAM, to)
}

// invariant: macOS holds the datagram of an app Local Network is not granted to, asked or refused, by saying no route
// invariant: to the host, at once; any other failure is none of its hold.
pub fn held(tried: &io::Result<usize>) -> bool {
    matches!(tried, Err(error) if error.raw_os_error() == Some(libc::EHOSTUNREACH))
}

// invariant: an ask sends until one datagram leaves, at most `tries` times, waiting between two and never after the
// invariant: last: allowed at the first that leaves; not yet only where this is the first ask of the process and macOS
// invariant: held every one; refused or unreachable otherwise, never guessed allowed.
pub fn answered(
    first: bool,
    tries: usize,
    send: &dyn Fn() -> io::Result<usize>,
    wait: &dyn Fn(),
) -> &'static str {
    let mut holding = true;
    for tried in 0..tries {
        if tried > 0 {
            wait();
        }
        let left = send();
        if left.is_ok() {
            return SAID[0];
        }
        holding = holding && held(&left);
    }
    if first && holding && tries > 0 {
        SAID[1]
    } else {
        SAID[2]
    }
}

// invariant: an ask is the first only once per process: `once` is turned at each, whatever it then finds, so a held
// invariant: ask is said not yet one time. Once macOS held one whole, in this launch or an earlier one, the next sends
// invariant: `BRIEF` times at most, and is said held when macOS holds it whole too; a network that was down is no
// invariant: refusal, is never said held and shortens nothing.
pub fn asked(
    stood: &Stood,
    earlier: bool,
    tries: usize,
    send: &dyn Fn() -> io::Result<usize>,
    wait: &dyn Fn(),
) -> &'static str {
    stood.recall(earlier);
    let first = !stood.asked.swap(true, Ordering::SeqCst);
    let again = stood.kept_out.load(Ordering::SeqCst);
    let tries = if again { tries.min(BRIEF) } else { tries };
    let holding = Cell::new(true);
    let word = answered(
        first,
        tries,
        &|| {
            let left = send();
            holding.set(holding.get() && held(&left));
            left
        },
        wait,
    );
    let kept_out = word != SAID[0] && holding.get();
    stood.kept_out.store(kept_out, Ordering::SeqCst);
    if again && kept_out && tries > 0 {
        SAID[3]
    } else {
        word
    }
}

// invariant: the ask of this process, which macOS holds the grant of: the datagram to the group, and nothing the
// invariant: window or the wire hands.
type Flight = Mutex<Option<Arc<OnceLock<&'static str>>>>;

fn shared(flight: &Flight, probe: impl FnOnce() -> &'static str) -> &'static str {
    let own = flight.lock().unwrap_or_else(|e| e.into_inner()).get_or_insert_with(Default::default).clone();
    let result = *own.get_or_init(probe);
    let mut running = flight.lock().unwrap_or_else(|e| e.into_inner());
    if running.as_ref().is_some_and(|current| Arc::ptr_eq(current, &own)) {
        *running = None;
    }
    result
}

pub fn ask(earlier: bool) -> &'static str {
    static FLIGHT: Flight = Mutex::new(None);
    shared(&FLIGHT, || asked(&ASKED, earlier, TRIES, &|| sent(GROUP), &|| std::thread::sleep(EVERY)))
}

// invariant: the window's Ask on Local Network takes from the window only whether an earlier launch was held, which
// invariant: changes how many times it sends and never what or where, and asks once, off the main thread and off
// invariant: the threads the other commands answer on, since an ask may wait for the owner; an ask that could not run
// invariant: is never said allowed.
#[tauri::command]
pub async fn window_local_network_ask(earlier: bool) -> &'static str {
    tauri::async_runtime::spawn_blocking(move || ask(earlier)).await.unwrap_or(SAID[2])
}

#[cfg(target_os = "macos")]
extern "C" {
    fn spwn_local_network_open();
}

// invariant: the window's button to System Settings opens Privacy & Security, which holds the list of Local Network;
// invariant: macOS has no address for the list itself. Off macOS there is none.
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
