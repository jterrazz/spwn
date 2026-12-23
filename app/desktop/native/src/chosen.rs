use serde::Serialize;

use crate::notices::KINDS;

// value: the choice of the icon in the menu bar; the others are the kinds of notice, `notices::KINDS`.
pub const ICON: &str = "menu-bar";

// value: what the owner chose, each on until it was turned off.
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub struct Chosen {
    pub menu_bar: bool,
    pub act_ended: bool,
    pub need: bool,
}

// invariant: a choice is one of these names and no other, so the window writes nothing else in the app's preferences.
pub fn named(name: &str) -> bool {
    name == ICON || KINDS.contains(&name)
}

pub fn read(on: &dyn Fn(&str) -> bool) -> Chosen {
    Chosen {
        menu_bar: on(ICON),
        act_ended: on(KINDS[0]),
        need: on(KINDS[1]),
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use std::ffi::{c_char, CString};

    extern "C" {
        fn spwn_chosen_on(name: *const c_char) -> bool;
        fn spwn_chosen_choose(name: *const c_char, on: bool);
    }

    pub fn on(name: &str) -> bool {
        CString::new(name).is_ok_and(|name| unsafe { spwn_chosen_on(name.as_ptr()) })
    }

    pub fn choose(name: &str, on: bool) {
        if let Ok(name) = CString::new(name) {
            unsafe { spwn_chosen_choose(name.as_ptr(), on) };
        }
    }
}

// value: whether a choice is on. Off macOS nothing keeps one, and each is on.
#[cfg(target_os = "macos")]
pub use mac::on;

#[cfg(not(target_os = "macos"))]
pub fn on(_name: &str) -> bool {
    true
}

#[cfg(target_os = "macos")]
use mac::choose;

#[cfg(not(target_os = "macos"))]
fn choose(_name: &str, _on: bool) {}

#[tauri::command(async)]
pub fn chosen_read() -> Chosen {
    read(&on)
}

// invariant: a choice is written only at the owner's press of its switch, then read back, so the window draws what is
// kept.
#[tauri::command(async)]
pub fn chosen_set(name: String, shown: bool) -> Result<Chosen, String> {
    if !named(&name) {
        return Err(format!("{name} is no choice of this window"));
    }
    choose(&name, shown);
    Ok(read(&on))
}

#[cfg(test)]
#[path = "chosen_test.rs"]
mod tests;
