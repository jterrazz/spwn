use std::collections::HashMap;
use std::net::Shutdown;
use std::os::unix::net::UnixStream;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

pub fn probing() -> bool {
    static ENABLED: OnceLock<bool> = OnceLock::new();
    *ENABLED.get_or_init(|| std::env::var("SPWN_IDLE_PROBE").as_deref() == Ok("1"))
}

// invariant: the optional probe records counts and window state only. It never logs a payload or a target.
pub fn trace(event: std::fmt::Arguments<'_>) {
    if probing() {
        let ms = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis();
        eprintln!("spwn-idle {ms} {event}");
    }
}

struct Pending {
    watch: bool,
    stream: Option<UnixStream>,
}

#[derive(Default)]
struct Window {
    serial: u32,
    visible: bool,
    next: u32,
    held: HashMap<u32, Pending>,
}

#[derive(Default)]
pub struct Calls(Mutex<Window>);

impl Calls {
    // invariant: AppKit can suspend a watch before WebKit receives its event. Actions live through suspension.
    #[cfg(any(test, target_os = "macos"))]
    pub fn visibility(&self, visible: bool) -> (u32, usize) {
        let Ok(mut window) = self.0.lock() else { return (0, 0) };
        window.serial = window.serial.wrapping_add(1);
        window.visible = visible;
        let before = window.held.len();
        if !visible {
            window.held.retain(|_, pending| {
                if !pending.watch {
                    return true;
                }
                if let Some(stream) = &pending.stream {
                    let _ = stream.shutdown(Shutdown::Both);
                }
                false
            });
        }
        (window.serial, before - window.held.len())
    }

    pub fn current(&self, serial: u32) -> bool {
        self.0.lock().is_ok_and(|window| window.visible && window.serial == serial)
    }

    // invariant: reserve the handle before returning it to the page. A close can then win even during connect.
    pub fn reserve(&self, call: &str) -> Result<u32, String> {
        let mut window = self.0.lock().map_err(|_| "the window is closing")?;
        let watch = matches!(call, "facts.watch" | "operations.watch");
        let poll = matches!(call, "engine.status" | "engine.judge" | "activity.show");
        if !window.visible && (watch || poll) {
            trace(format_args!("blocked serial={}", window.serial));
            return Err(String::from("the window is paused"));
        }
        let handle = window.next;
        window.next = handle.wrapping_add(1);
        window.held.insert(handle, Pending { watch, stream: None });
        trace(format_args!("ask serial={} handle={handle} watch={watch} poll={poll}", window.serial));
        Ok(handle)
    }

    pub fn hold(&self, handle: u32, stream: &UnixStream) {
        if let Ok(mut window) = self.0.lock() {
            if let Some(pending) = window.held.get_mut(&handle) {
                if let Ok(clone) = stream.try_clone() {
                    pending.stream = Some(clone);
                    return;
                }
            }
        }
        let _ = stream.shutdown(Shutdown::Both);
    }

    pub fn hang(&self, handle: u32) {
        if let Some(pending) = self.0.lock().ok().and_then(|mut window| window.held.remove(&handle)) {
            if let Some(stream) = pending.stream {
                let _ = stream.shutdown(Shutdown::Both);
            }
            trace(format_args!("end handle={handle} watch={}", pending.watch));
        }
    }
}

#[cfg(test)]
#[path = "calls_test.rs"]
mod tests;
