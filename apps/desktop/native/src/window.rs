use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Manager, State, WebviewWindow};

const MAIN: &str = "main";

// value: the shell's own cap, counted from its setup: the page shows the window once it has drawn, and past this the
// value: shell shows it whatever the page did, so a page that never ran, threw before it drew, or was refused its
// value: show never leaves the window hidden.
pub const HARD_CAP: Duration = Duration::from_millis(1500);

#[derive(Default)]
pub struct Shown(AtomicBool);

impl Shown {
    pub fn claim(&self) -> bool {
        !self.0.swap(true, Ordering::SeqCst)
    }
}

pub fn capped(wait: impl FnOnce(Duration), claim: impl FnOnce() -> bool, show: impl FnOnce()) {
    wait(HARD_CAP);
    if claim() {
        show();
    }
}

// value: where the app stands in the Dock: in it, `Regular`, or out of it, `Accessory`, its menu bar item alone.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Dock {
    Regular,
    Accessory,
}

// invariant: the app is in the Dock while its window shows, and leaves it once the window is closed. With its icon out
// invariant: of the menu bar it never leaves the Dock, so there is always one way back to it.
pub fn docked(shown: bool) -> Dock {
    if shown {
        Dock::Regular
    } else {
        Dock::Accessory
    }
}

// invariant: a launch macOS made at login claims the window, so neither the page nor the cap shows it, and keeps the
// invariant: app out of the Dock: the menu bar alone shows until the owner opens the window. A launch by hand leaves
// invariant: the window to the page.
pub fn launched_as(at_login: bool, icon: bool, shown: &Shown) -> Dock {
    if at_login {
        shown.claim();
    }
    docked(!at_login || !icon)
}

#[cfg(target_os = "macos")]
fn stand(app: &AppHandle, dock: Dock) {
    let policy = match dock {
        Dock::Regular => tauri::ActivationPolicy::Regular,
        Dock::Accessory => tauri::ActivationPolicy::Accessory,
    };
    let _ = app.set_activation_policy(policy);
}

#[cfg(not(target_os = "macos"))]
fn stand(_app: &AppHandle, _dock: Dock) {}

// invariant: macOS puts the traffic lights back at its default place when a hidden window is shown or resized; setting
// invariant: the title again makes tao put them back where `trafficLightPosition` asks, on the page's head row.
fn lights(window: &WebviewWindow) {
    if let Ok(title) = window.title() {
        let _ = window.set_title(&title);
    }
}

fn reveal(window: &WebviewWindow) {
    stand(window.app_handle(), docked(true));
    let _ = window.show();
    lights(window);
}

// value: the launch read at setup: one macOS made at login shows no window and stands out of the Dock.
pub fn launched_at_login(app: &AppHandle) {
    let dock = launched_as(crate::login::at_login(), crate::chosen::on(crate::chosen::ICON), &app.state::<Shown>());
    if dock == Dock::Accessory {
        stand(app, dock);
    }
}

// invariant: only the initial readiness signal may reveal the window. Later acknowledgements check the native epoch.
#[tauri::command]
pub fn window_ready(
    window: WebviewWindow,
    shown: State<'_, Shown>,
    seen: Option<u32>,
    stats: Option<[u32; 7]>,
) -> bool {
    if let Some(serial) = seen {
        let calls = window.state::<std::sync::Arc<crate::next::Calls>>();
        let current = calls.current(serial);
        if let Some([hidden, active, running, paused, canvases, timers, ticks]) = stats {
            crate::calls::trace(format_args!(
                "web serial={serial} current={current} hidden={hidden} active={active} running={running} paused={paused} canvases={canvases} timers={timers} ticks={ticks}"
            ));
        } else {
            crate::calls::trace(format_args!("check serial={serial} current={current}"));
        }
        return current;
    }
    if shown.claim() {
        reveal(&window);
    }
    #[cfg(target_os = "macos")]
    crate::menubar::observe(&window);
    true
}

// value: the height a launch that asks for a width alone is given.
const TALL: f64 = 1000.0;

// value: whether this process was built for development: the feature `dev` of its build. A build without it is a
// value: release.
const DEV: bool = cfg!(feature = "dev");

// value: what a launch asks, as the page is handed it: whether the build is one of development, and the words it
// value: was started with.
// value: and, when its bundle starts no engine for a reason the owner can mend, that reason in the window's words;
// value: and the HOME the process runs with, which what the window keeps is kept under; and the name of the app,
// value: Tauri's product name, which the build of its channel gives it, so the window says the app it is drawn in;
// value: and the version of the app, its package's, which Settings says.
#[derive(serde::Serialize)]
pub struct Launch {
    dev: bool,
    words: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    unplaced: Option<&'static str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    home: Option<String>,
    app: String,
    version: String,
}

impl Launch {
    pub fn of(
        dev: bool,
        words: Vec<String>,
        unplaced: Option<&'static str>,
        home: Option<String>,
        app: &str,
        version: &str,
    ) -> Self {
        Launch {
            dev,
            words,
            unplaced,
            home,
            app: app.to_owned(),
            version: version.to_owned(),
        }
    }
}

// invariant: a build of development reads the words it was started with, after the name of the process; a release
// invariant: reads none, whatever it was started with, so no word makes it draw anything but the engine.
pub fn worded(dev: bool, started: impl Iterator<Item = String>) -> Vec<String> {
    if dev {
        started.skip(1).collect()
    } else {
        Vec::new()
    }
}

// invariant: the page reads which source, which page and which variant the words ask for; the process reads the size
// invariant: alone.
#[tauri::command]
pub fn window_asked(app: AppHandle) -> Launch {
    Launch::of(
        DEV,
        worded(DEV, std::env::args()),
        crate::engine_child::unplaced(app.path().resource_dir().ok()),
        std::env::var("HOME").ok(),
        &app.package_info().name,
        &app.package_info().version.to_string(),
    )
}

// value: the engine's folder of state, where its socket, its lock and its memory lie.
fn state_folder() -> std::path::PathBuf {
    let socket = crate::next::socket_path();
    socket.parent().map(std::path::Path::to_path_buf).unwrap_or(socket)
}

// invariant: the page reads why its engine is not running each time no engine answers: the last lines the engine the
// invariant: app started wrote on its stream of errors before it ended on its own, or the refusal it left in its lock,
// invariant: and whether a fresh memory repairs it, never the refusal's code; none while it runs.
#[tauri::command]
pub fn window_refused(
    engine: State<'_, std::sync::Arc<crate::engine_child::Engine>>,
) -> Option<crate::refusal::Refusal> {
    crate::refusal::refusal(&engine, &state_folder())
}

// invariant: the memory is set aside only on the owner's yes, carried as `confirmed`, and only while the engine the
// invariant: app started refused its memory as one of another shape, by that refusal's code: then `memory.db` is
// invariant: moved aside beside itself, never deleted, and the engine is started again at once, which makes an empty
// invariant: memory. The page never names a file: it is answered the name the memory took, or why nothing moved.
#[tauri::command(async)]
pub fn window_fresh_memory(
    app: AppHandle,
    engine: State<'_, std::sync::Arc<crate::engine_child::Engine>>,
    confirmed: bool,
) -> Result<String, String> {
    if !confirmed {
        return Err(String::from("nothing was moved: the memory is set aside only on your yes"));
    }
    let state = state_folder();
    if !crate::refusal::refusal(&engine, &state).is_some_and(|refused| refused.fresh) {
        return Err(String::from(
            "nothing was moved: the engine did not refuse its memory as one of another shape",
        ));
    }
    let aside = crate::refusal::set_aside(&state, std::time::SystemTime::now())?;
    let resources = app.path().resource_dir().map_err(|error| error.to_string())?;
    engine
        .again(&resources)
        .map_err(|error| format!("memory.db was set aside as {aside}, and the engine was not started again: {error}"))?;
    Ok(aside)
}

// value: what the Guide checks of this Mac, as the page is handed it: whether its chip is Apple silicon, and the bytes
// value: free on the volume of its home, where the machines are kept; and the name the owner gave it in System
// value: Settings, which the name step proposes, none where macOS says none.
#[derive(serde::Serialize, Debug, PartialEq)]
pub struct Mac {
    arm64: bool,
    free: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
}

// invariant: the name of this Mac is the one macOS says to any app, read whole as UTF-8, its outer spaces dropped; an
// invariant: empty one, or one that is no text, is none. Off macOS there is none.
#[cfg(target_os = "macos")]
pub fn computer_name() -> Option<String> {
    let text = unsafe { spwn_computer_name() };
    if text.is_null() {
        return None;
    }
    let read = unsafe { std::ffi::CStr::from_ptr(text) }
        .to_str()
        .ok()
        .map(|name| name.trim().to_owned());
    unsafe { spwn_permissions_free(text) };
    read.filter(|name| !name.is_empty())
}

#[cfg(not(target_os = "macos"))]
pub fn computer_name() -> Option<String> {
    None
}

// invariant: the bytes this user may still write on the volume that holds `path`, as statvfs counts them; a path
// invariant: that cannot be read gives none.
pub fn free_at(path: &std::path::Path) -> Option<u64> {
    use std::os::unix::ffi::OsStrExt;
    let named = std::ffi::CString::new(path.as_os_str().as_bytes()).ok()?;
    let mut seen: libc::statvfs = unsafe { std::mem::zeroed() };
    if unsafe { libc::statvfs(named.as_ptr(), &mut seen) } != 0 {
        return None;
    }
    u64::try_from(seen.f_bavail)
        .ok()?
        .checked_mul(u64::try_from(seen.f_frsize).ok()?)
}

// invariant: Apple silicon is what the kernel of macOS says by `hw.optional.arm64`, which a process Rosetta translates
// invariant: reads too; a kernel that has no such name runs on another chip.
#[cfg(target_os = "macos")]
pub fn arm64() -> bool {
    let mut value: libc::c_int = 0;
    let mut size = std::mem::size_of::<libc::c_int>();
    let named = c"hw.optional.arm64";
    let read = unsafe {
        libc::sysctlbyname(
            named.as_ptr(),
            std::ptr::from_mut(&mut value).cast(),
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    };
    read == 0 && value == 1
}

#[cfg(not(target_os = "macos"))]
pub fn arm64() -> bool {
    std::env::consts::ARCH == "aarch64"
}

#[cfg(target_os = "macos")]
extern "C" {
    fn spwn_permissions_read() -> *mut std::ffi::c_char;
    fn spwn_permissions_free(text: *mut std::ffi::c_char);
    fn spwn_computer_name() -> *mut std::ffi::c_char;
}

#[cfg(any(test, target_os = "macos"))]
use permissions_read::{touch_id, unswitched};

#[cfg(any(test, target_os = "macos"))]
mod permissions_read {
    // value: the codes of LocalAuthentication's `LAError` a read of Touch ID answers: none where it can confirm, then no
    // value: finger enrolled, and no sensor on this Mac.
    const CONFIRMS: i64 = 0;
    const NOT_ENROLLED: i64 = -7;
    const NOT_AVAILABLE: i64 = -6;
    // value: LAError.biometryNotPaired and biometryDisconnected: a Mac whose Touch ID is a keyboard's, none paired or the
    // value: paired one away, as a Mac mini with no Magic Keyboard with Touch ID at hand.
    const NOT_PAIRED: i64 = -12;
    const DISCONNECTED: i64 = -13;

    // invariant: Touch ID is granted where it can confirm, not asked where no finger is enrolled, unavailable on a Mac
    // invariant: without its sensor, and denied where it is there and refused, as when it is locked out; a code that is
    // invariant: no number is not read.
    pub fn touch_id(code: &str) -> &'static str {
        match code.parse::<i64>() {
            Ok(CONFIRMS) => "granted",
            Ok(NOT_ENROLLED) => "not-asked",
            Ok(NOT_AVAILABLE | NOT_PAIRED | DISCONNECTED) => "unavailable",
            Ok(_) => "denied",
            Err(_) => "unread",
        }
    }

    // invariant: a build that switches no login item says it unavailable, whatever macOS holds for the bundle, so no page
    // invariant: offers a press that build would refuse; one that switches it says what macOS holds.
    pub fn unswitched(read: &mut serde_json::Map<String, serde_json::Value>, switches: bool) {
        if !switches {
            read.insert(String::from("login"), serde_json::Value::from("unavailable"));
        }
    }
}

// invariant: the permissions as the panel's `Permissions.swift` reads them of macOS, one object of a state by name,
// invariant: Touch ID said in a word from its code; an answer that is no JSON is none, and off macOS there is nothing
// invariant: to read.
#[cfg(target_os = "macos")]
fn permissions() -> Option<serde_json::Value> {
    let text = unsafe { spwn_permissions_read() };
    if text.is_null() {
        return None;
    }
    let mut read: Option<serde_json::Value> = unsafe { std::ffi::CStr::from_ptr(text) }
        .to_str()
        .ok()
        .and_then(|said| serde_json::from_str(said).ok());
    unsafe { spwn_permissions_free(text) };
    if let Some(serde_json::Value::Object(named)) = read.as_mut() {
        if let Some(code) = named.get("touch-id").and_then(serde_json::Value::as_str) {
            let word = touch_id(code);
            named.insert(String::from("touch-id"), serde_json::Value::from(word));
        }
        unswitched(named, crate::login::SWITCHES);
    }
    read
}

#[cfg(not(target_os = "macos"))]
fn permissions() -> Option<serde_json::Value> {
    None
}

// invariant: the permissions are read each time the page asks, off the main thread, since the read of the
// invariant: notifications waits on macOS; the read asks the owner nothing.
#[tauri::command]
pub async fn window_permissions() -> Option<serde_json::Value> {
    permissions()
}

// invariant: the Mac is read once the page asks, at its launch: its chip, the room on the volume of its HOME and the
// invariant: name macOS says of it; a HOME that is missing or cannot be read gives no answer, and the page says it was
// invariant: not read.
// invariant: it runs off the main thread, so no read of this Mac can hold the window at launch.
#[tauri::command(async)]
pub fn window_mac() -> Option<Mac> {
    let home = std::env::var_os("HOME")?;
    mac_at(std::path::Path::new(&home), computer_name())
}

pub fn mac_at(home: &std::path::Path, name: Option<String>) -> Option<Mac> {
    Some(Mac {
        arm64: arm64(),
        free: free_at(home)?,
        name,
    })
}

pub fn measure(words: &[String], flag: &str) -> Option<f64> {
    let at = words.iter().position(|word| word == flag)?;
    words.get(at + 1)?.parse().ok().filter(|size| *size > 0.0)
}

pub fn launched() -> Vec<String> {
    worded(DEV, std::env::args())
}

// value: the smallest window the page is drawn for, the configuration's `minWidth` and `minHeight`.
pub const FLOOR: (f64, f64) = (900.0, 640.0);

// invariant: a size a launch asks is never under the floor: each side under it is raised to it.
pub fn floored(width: f64, height: f64) -> (f64, f64) {
    (width.max(FLOOR.0), height.max(FLOOR.1))
}

// invariant: a launch that asks for `--width`, with or without `--height`, asks that size, floored; one that asks for
// invariant: no width asks none, and the window keeps the size the configuration gives.
pub fn size_asked(words: &[String]) -> Option<(f64, f64)> {
    let width = measure(words, "--width")?;
    Some(floored(width, measure(words, "--height").unwrap_or(TALL)))
}

pub fn sized(app: &AppHandle) {
    if let (Some(window), Some((width, height))) =
        (app.get_webview_window(MAIN), size_asked(&launched()))
    {
        let _ = window.set_size(tauri::LogicalSize::new(width, height));
    }
}

pub fn backstop(app: AppHandle) {
    thread::spawn(move || {
        capped(
            thread::sleep,
            || app.state::<Shown>().claim(),
            || {
                if let Some(window) = app.get_webview_window(MAIN) {
                    reveal(&window);
                }
            },
        );
    });
}

// invariant: closing the window hides it and ends nothing: the process, its menu bar and its link live until Quit; the
// invariant: app leaves the Dock with it, and the panel's Open Spwn shows the same window again, back in the Dock.
// invariant: a resize of the window puts its traffic lights back where `trafficLightPosition` asks, as a show does.
#[cfg(target_os = "macos")]
pub fn resized(window: &tauri::Window) {
    if window.label() == MAIN {
        if let Ok(title) = window.title() {
            let _ = window.set_title(&title);
        }
    }
}

#[cfg(target_os = "macos")]
pub fn closing(window: &tauri::Window, api: &tauri::CloseRequestApi) {
    if window.label() == MAIN {
        api.prevent_close();
        let _ = window.hide();
        stand(window.app_handle(), docked(!crate::chosen::on(crate::chosen::ICON)));
    }
}

// value: the Dock's click on an app with no window on screen, the window still hidden or minimized among them.
#[cfg(target_os = "macos")]
pub fn reopened(app: &AppHandle) {
    app.state::<Shown>().claim();
    if let Some(window) = app.get_webview_window(MAIN) {
        let _ = window.unminimize();
        reveal(&window);
        let _ = window.set_focus();
    }
}

#[cfg(test)]
#[path = "window_test.rs"]
mod tests;
