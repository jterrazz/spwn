use serde::Serialize;

pub const NOT_SWITCHED: &str = "login.not-switched";

// invariant: a debug build and any build off macOS never touch a login item
#[cfg(target_os = "macos")]
pub const SWITCHES: bool = !cfg!(debug_assertions);

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Status {
    Enabled,
    NotRegistered,
    RequiresApproval,
    NotFound,
}

// value: Login.swift returns 3 outside an app bundle. Unknown codes leave the switch unavailable.
impl From<i32> for Status {
    fn from(code: i32) -> Self {
        match code {
            0 => Self::Enabled,
            1 => Self::NotRegistered,
            2 => Self::RequiresApproval,
            _ => Self::NotFound,
        }
    }
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Read {
    Shown,
    Hidden,
    Approval,
    Unsupported,
}

// value: a press macOS refused, in its words.
#[derive(Debug, PartialEq, Serialize)]
pub struct Refusal {
    pub code: &'static str,
    pub message: String,
}

pub trait LoginItem {
    fn status(&self) -> Status;
    fn register(&self) -> Result<(), String>;
    fn unregister(&self) -> Result<(), String>;
}

pub fn read(item: &dyn LoginItem) -> Read {
    match item.status() {
        Status::Enabled => Read::Shown,
        Status::NotRegistered => Read::Hidden,
        Status::RequiresApproval => Read::Approval,
        Status::NotFound => Read::Unsupported,
    }
}

// value: the switch's press: the login item registered or unregistered, then its status read back, so the window
// value: draws what macOS holds; one already as asked is left alone.
pub fn show(item: &dyn LoginItem, shown: bool) -> Result<Read, Refusal> {
    let held = read(item);
    if held == Read::Unsupported || (held == Read::Hidden) != shown {
        return Ok(held);
    }
    let done = if shown {
        item.register()
    } else {
        item.unregister()
    };
    done.map_err(|message| Refusal {
        code: NOT_SWITCHED,
        message,
    })?;
    Ok(read(item))
}

#[cfg(target_os = "macos")]
mod service {
    use std::ffi::{c_char, CStr};

    use super::{LoginItem, Status};

    extern "C" {
        fn spwn_login_status() -> i32;
        fn spwn_login_switch(on: bool) -> *mut c_char;
        fn spwn_login_launched() -> bool;
        fn spwn_login_free(text: *mut c_char);
    }

    // value: the app's own login item, `SMAppService.mainApp`, as the panel's `Login.swift` reaches it.
    pub struct MainApp;

    fn switched(said: *mut c_char) -> Result<(), String> {
        if said.is_null() {
            return Ok(());
        }
        let words = unsafe { CStr::from_ptr(said) }
            .to_string_lossy()
            .into_owned();
        unsafe { spwn_login_free(said) };
        Err(words)
    }

    impl LoginItem for MainApp {
        fn status(&self) -> Status {
            Status::from(unsafe { spwn_login_status() })
        }

        fn register(&self) -> Result<(), String> {
            switched(unsafe { spwn_login_switch(true) })
        }

        fn unregister(&self) -> Result<(), String> {
            switched(unsafe { spwn_login_switch(false) })
        }
    }

    pub fn launched() -> bool {
        unsafe { spwn_login_launched() }
    }
}

struct Absent;

impl LoginItem for Absent {
    fn status(&self) -> Status {
        Status::NotFound
    }

    fn register(&self) -> Result<(), String> {
        Err(String::from("this build has no login item to switch"))
    }

    fn unregister(&self) -> Result<(), String> {
        Err(String::from("this build has no login item to switch"))
    }
}

#[cfg(target_os = "macos")]
fn item() -> Box<dyn LoginItem> {
    if SWITCHES {
        Box::new(service::MainApp)
    } else {
        Box::new(Absent)
    }
}

#[cfg(not(target_os = "macos"))]
fn item() -> Box<dyn LoginItem> {
    Box::new(Absent)
}

// invariant: a launch macOS made at login, as the event that opened the app says (`keyAELaunchedAsLogInItem`); a
// invariant: build that switches no login item is never launched so.
#[cfg(target_os = "macos")]
pub fn at_login() -> bool {
    SWITCHES && service::launched()
}

#[cfg(not(target_os = "macos"))]
pub fn at_login() -> bool {
    false
}

// invariant: the window reads the item's state with the other permissions (`window_permissions`); this command is
// invariant: the one press that switches it.
#[tauri::command(async)]
pub fn login_show(shown: bool) -> Result<Read, Refusal> {
    show(item().as_ref(), shown)
}

#[cfg(test)]
#[path = "login_test.rs"]
mod tests;
