#[cfg(any(test, target_os = "macos"))]
mod panel {
    use std::ffi::OsString;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::path::{Path, PathBuf};
    use std::time::Duration;

    use serde_json::{json, Value};

    use crate::link::connect_within;

    // invariant: the stories are held by a build of development and by the tests alone: a release holds none of them, since
    // invariant: it reads no word that could name one.
    #[cfg(any(feature = "dev", test))]
    include!(concat!(env!("OUT_DIR"), "/stories.rs"));

    #[cfg(not(any(feature = "dev", test)))]
    const STORIES: &[(&str, &str)] = &[];

    // value: the calls the menu bar's panel asks the engine: the status, what needs the owner, a machine's overview, and the
    // value: two acts on a need, each by its id. No other call leaves the panel.
    pub const ASKED: [&str; 5] = [
        "engine.status",
        "needs.list",
        "needs.fix",
        "needs.clear",
        "overview.read",
    ];

    // value: the place of the engine's socket under the home, as `packages/core/kernel/configuration` places it: in the state
    // value: folder of the channel's leaf, which the build hands the app.
    const UNDER_HOME: &str = concat!(".local/state/", env!("SPWN_LEAF"), "/engine.sock");

    const CONNECT: Duration = Duration::from_secs(3);

    // value: how long a call may stay silent before it is said lost: a fix runs its call before it answers.
    const PATIENCE: Duration = Duration::from_secs(120);

    // value: the longest line of the engine the panel reads, past which the call is said lost.
    const LONGEST: usize = 4 << 20;

    // value: how a call of the panel ended: the engine's last line, `answer` or `failure`, as it wrote it; nobody at the
    // value: socket; or the call lost on the way. Its kind is the number the panel reads it by.
    #[derive(Debug, PartialEq)]
    pub enum Heard {
        Line(String),
        Absent(String),
        Lost(String),
    }

    impl Heard {
        pub fn kind(&self) -> u32 {
            match self {
                Heard::Line(_) => 0,
                Heard::Absent(_) => 1,
                Heard::Lost(_) => 2,
            }
        }

        pub fn text(&self) -> &str {
            match self {
                Heard::Line(text) | Heard::Absent(text) | Heard::Lost(text) => text,
            }
        }
    }

    // invariant: a call is asked only by one of the names of `ASKED`, with an input that is an object.
    pub fn refusal(call: &str, input: &Value) -> Option<String> {
        if !ASKED.contains(&call) {
            return Some(format!("{call} is no call the menu bar asks the engine"));
        }
        if !input.is_object() {
            return Some(format!("the input of {call} is not an object"));
        }
        None
    }

    // invariant: the socket is the engine's own place under the home, and the home alone places it: a home that is not
    // invariant: absolute places none.
    pub fn socket(home: Option<OsString>) -> Option<PathBuf> {
        let home = PathBuf::from(home?);
        home.is_absolute().then(|| home.join(UNDER_HOME))
    }

    fn last(line: &str) -> Option<bool> {
        let Ok(Value::Object(words)) = serde_json::from_str::<Value>(line) else {
            return None;
        };
        if words.contains_key("answer") || words.contains_key("failure") {
            return Some(true);
        }
        words.contains_key("each").then_some(false)
    }

    // invariant: one connection asks one call, as `packages/core/kernel/command` serves it: its line is written, the documents of a
    // invariant: watch are passed over, and the call ends on the engine's answer or failure, handed on as it wrote it. A
    // invariant: connection that ends first, a line that is no answer, one past `LONGEST` or a silence past `PATIENCE` is
    // invariant: the call lost.
    pub fn ask(path: &Path, call: &str, input: &Value, patience: Duration) -> Heard {
        let mut stream = match connect_within(path, CONNECT) {
            Ok(stream) => stream,
            Err(error) => {
                return Heard::Absent(format!("no engine answers at {}: {error}", path.display()))
            }
        };
        let _ = stream.set_read_timeout(Some(patience));
        let _ = stream.set_write_timeout(Some(CONNECT));
        let mut asked = json!({ "call": call, "input": input }).to_string();
        asked.push('\n');
        if let Err(error) = stream.write_all(asked.as_bytes()) {
            return Heard::Lost(error.to_string());
        }
        let mut reader = BufReader::new(stream);
        loop {
            let mut line = Vec::new();
            match reader
                .by_ref()
                .take(LONGEST as u64 + 1)
                .read_until(b'\n', &mut line)
            {
                Ok(0) => {
                    return Heard::Lost(String::from(
                        "the engine closed the call before it answered",
                    ))
                }
                Ok(_) if line.len() > LONGEST || line.last() != Some(&b'\n') => {
                    return Heard::Lost(String::from(
                        "the engine wrote a line longer than the menu bar reads, or cut one short",
                    ))
                }
                Ok(_) => {
                    let text = String::from_utf8_lossy(&line).trim_end().to_owned();
                    match last(&text) {
                        Some(true) => return Heard::Line(text),
                        Some(false) => continue,
                        None => {
                            return Heard::Lost(String::from(
                                "a line of the engine is neither an answer nor a failure",
                            ))
                        }
                    }
                }
                Err(error) => return Heard::Lost(error.to_string()),
            }
        }
    }

    // value: where the panel's calls are answered: the engine at its socket, a story of the panel's suite in a build of
    // value: development, or nowhere, with the reason.
    pub enum Source {
        Engine(PathBuf),
        Story(&'static str),
        Nowhere(String),
    }

    pub fn story(id: &str) -> Option<&'static str> {
        STORIES
            .iter()
            .find(|(name, _)| *name == id)
            .map(|(_, raw)| *raw)
    }

    fn key(call: &str, input: &Value) -> String {
        match input.get("machine").and_then(Value::as_str) {
            Some(machine) => format!("{call} {machine}"),
            None => call.to_owned(),
        }
    }

    // invariant: a story answers a call as the engine answered it when the story was written: the line it holds under the
    // invariant: call and its machine, nobody, or a call lost; a call it holds nothing for is lost, never made up.
    pub fn told(raw: &str, call: &str, input: &Value) -> Heard {
        let asked = key(call, input);
        let Ok(story) = serde_json::from_str::<Value>(raw) else {
            return Heard::Lost(String::from("the story is no JSON"));
        };
        let Some(heard) = story.pointer("/heard").and_then(|heard| heard.get(&asked)) else {
            return Heard::Lost(format!("the story holds no answer to {asked}"));
        };
        if let Some(at) = heard.get("absent").and_then(Value::as_str) {
            return Heard::Absent(at.to_owned());
        }
        if let Some(why) = heard.get("lost").and_then(Value::as_str) {
            return Heard::Lost(why.to_owned());
        }
        Heard::Line(heard.to_string())
    }

    pub fn unfolded(raw: &str) -> Vec<String> {
        serde_json::from_str::<Value>(raw)
            .ok()
            .and_then(|story| story.get("unfolded").cloned())
            .and_then(|machines| serde_json::from_value(machines).ok())
            .unwrap_or_default()
    }

    pub fn answer(source: &Source, call: &str, input: &Value) -> Heard {
        if let Some(refused) = refusal(call, input) {
            return Heard::Lost(refused);
        }
        match source {
            Source::Engine(path) => ask(path, call, input, PATIENCE),
            Source::Story(raw) => told(raw, call, input),
            Source::Nowhere(why) => Heard::Absent(why.clone()),
        }
    }

    // value: what a launch asks of the panel: where its answers come from, the machines it unfolds, and whether it opens.
    pub struct Launch {
        pub source: Source,
        pub unfolded: Vec<String>,
        pub open: bool,
    }

    // invariant: a build of development draws a story when its words name one with `--menubar <story>`, and opens the
    // invariant: panel at once with `--menubar-open`; a release reads no word (`window::worded`), so it draws the engine
    // invariant: alone.
    pub fn launch(words: &[String], home: Option<OsString>) -> Launch {
        let open = words.iter().any(|word| word == "--menubar-open");
        let named = words
            .iter()
            .position(|word| word == "--menubar")
            .and_then(|at| words.get(at + 1));
        if let Some(id) = named {
            return match story(id) {
                Some(raw) => Launch {
                    source: Source::Story(raw),
                    unfolded: unfolded(raw),
                    open,
                },
                None => Launch {
                    source: Source::Nowhere(format!("no story of the menu bar is named {id}")),
                    unfolded: Vec::new(),
                    open,
                },
            };
        }
        let source = socket(home).map_or_else(
            || Source::Nowhere(String::from("the home is not an absolute path")),
            Source::Engine,
        );
        Launch {
            source,
            unfolded: Vec::new(),
            open,
        }
    }
}

#[cfg(target_os = "macos")]
pub use panel::socket;

#[cfg(target_os = "macos")]
mod mac {
    use std::ffi::{c_char, CStr, CString};
    use std::sync::OnceLock;
    use std::thread;

    use serde_json::Value;
    use tauri::AppHandle;

    use super::panel::{answer, launch, Heard, Source};

    extern "C" {
        fn spwn_menubar_start(
            name: *const c_char,
            unfolded: *const c_char,
            open: bool,
            asking: extern "C" fn(*const c_char, *const c_char, u64),
            doing: extern "C" fn(u32),
        );
        fn spwn_window_observe(window: *mut std::ffi::c_void);
        fn spwn_menubar_heard(token: u64, kind: u32, text: *const c_char);
        fn spwn_menubar_quit(quit: bool) -> bool;
    }

    pub fn observe(window: &tauri::WebviewWindow) {
        let main = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Ok(pointer) = main.ns_window() {
                unsafe { spwn_window_observe(pointer) };
            }
        });
    }

    static SOURCE: OnceLock<Source> = OnceLock::new();
    static APP: OnceLock<AppHandle> = OnceLock::new();

    fn owned(text: *const c_char) -> String {
        if text.is_null() {
            return String::new();
        }
        unsafe { CStr::from_ptr(text) }
            .to_string_lossy()
            .into_owned()
    }

    fn c_text(text: &str) -> CString {
        CString::new(text.replace('\0', " ")).unwrap_or_default()
    }

    // invariant: every call of the panel is answered off the main thread, so an engine that stalls never freezes the
    // invariant: menu bar; its end is handed back once, under the token it was asked with.
    extern "C" fn asking(call: *const c_char, input: *const c_char, token: u64) {
        crate::calls::trace(format_args!("panel"));
        let call = owned(call);
        let input = serde_json::from_str::<Value>(&owned(input)).unwrap_or(Value::Null);
        thread::spawn(move || {
            let heard = SOURCE.get().map_or_else(
                || Heard::Absent(String::from("the menu bar has no source")),
                |source| answer(source, &call, &input),
            );
            crate::calls::trace(format_args!("panel-heard call={call} kind={}", heard.kind()));
            let text = c_text(heard.text());
            unsafe { spwn_menubar_heard(token, heard.kind(), text.as_ptr()) };
        });
    }

    // invariant: Quit Spwn, and every quit macOS asks of the app (Cmd-Q, the Dock's Quit), which the panel's
    // invariant: `Quitting` hands here, asks the engine first what runs, off the main thread: while an operation runs
    // invariant: it quits nothing, and the window comes forward and asks Wait or Cancel and quit, naming them,
    // invariant: as it does when the engine says nothing in time (`next::quit::quitting`);
    // invariant: otherwise it asks the engine `engine.quit`, and the app exits once it answered, refused or was not
    // invariant: there; the exit then ends the child (`engine_child.rs`). A quit macOS asked and that waits is answered
    // invariant: as decided, Stay or Quit, and macOS then ends the app itself (`Quitting.swift`).
    extern "C" fn doing(gesture: u32) {
        let Some(app) = APP.get() else { return };
        match gesture {
            0 => crate::window::reopened(app),
            2..=7 => {
                let visible = gesture == 2;
                let calls = tauri::Manager::state::<std::sync::Arc<crate::next::Calls>>(app);
                let (serial, closed) = calls.visibility(visible);
                let event = (visible, serial, crate::calls::probing());
                let sent = tauri::Emitter::emit(app, "spwn-window-visible", event).is_ok();
                crate::calls::trace(format_args!(
                    "native serial={serial} reason={gesture} visible={visible} closed={closed} sent={sent}"
                ));
            }
            1 => {
                let app = app.clone();
                thread::spawn(move || {
                    if let Some(path) = super::socket(std::env::var_os("HOME")) {
                        if let crate::next::quit::Quitted::Ask(running) = crate::next::quit::quitting(&path) {
                            unsafe { spwn_menubar_quit(false) };
                            crate::window::reopened(&app);
                            let _ = tauri::Emitter::emit(&app, crate::next::quit::QUIT_ASKED, running);
                            return;
                        }
                        let engine = tauri::Manager::state::<std::sync::Arc<crate::engine_child::Engine>>(&app);
                        let _ = engine.quit(&path);
                    }
                    if !unsafe { spwn_menubar_quit(true) } {
                        app.exit(0);
                    }
                });
            }
            _ => {}
        }
    }

    // invariant: started once, from the setup of the app on its main thread: the panel lives in this process, in the
    // invariant: same application as the window, and its item stays when the window closes.
    pub fn start(app: &AppHandle, words: &[String]) {
        let asked = launch(words, std::env::var_os("HOME"));
        if SOURCE.set(asked.source).is_err() || APP.set(app.clone()).is_err() {
            return;
        }
        let name = c_text(&app.package_info().name);
        let unfolded = c_text(&asked.unfolded.join("\n"));
        unsafe { spwn_menubar_start(name.as_ptr(), unfolded.as_ptr(), asked.open, asking, doing) };
    }
}

#[cfg(target_os = "macos")]
pub use mac::{observe, start};

#[cfg(test)]
#[path = "menubar_test.rs"]
mod tests;
