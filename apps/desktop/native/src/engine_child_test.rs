use std::ffi::OsString;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::UnixListener;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, AtomicUsize, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use super::{bundled, handed, kept_from, quit, start, unplaced, watch, watched, Ended, OPEN_FOLDER, Engine, Held, Last, AGAIN, GRACE, KEPT_LENGTH, KEPT_LINES, LASTED, RENEW, UNDER_RESOURCES};
use crate::scratch::{folder, program};

// value: a stand-in for the engine, a script that writes its pid beside it, then runs the body given.
fn stand_in(name: &str, body: &str) -> (PathBuf, PathBuf) {
    let at = folder(name);
    let (engine, pid) = (at.join("spwn-next"), at.join("pid"));
    program(
        &engine,
        &format!("#!/bin/sh\n[ \"$1 $2\" = \"internal engine\" ] || exit 7\necho $$ > '{}'\n{body}\n", pid.display()),
    );
    (engine, pid)
}

fn alive(pid: i32) -> bool {
    unsafe { libc::kill(pid, 0) == 0 }
}

fn started_pid(file: &Path) -> i32 {
    let until = Instant::now() + Duration::from_secs(5);
    while Instant::now() < until {
        if let Ok(text) = std::fs::read_to_string(file) {
            if let Ok(pid) = text.trim().parse() {
                return pid;
            }
        }
        thread::sleep(Duration::from_millis(20));
    }
    panic!("the stand-in never started");
}

fn gone_within(pid: i32, limit: Duration) -> bool {
    let until = Instant::now() + limit;
    while Instant::now() < until {
        if !alive(pid) {
            return true;
        }
        thread::sleep(Duration::from_millis(20));
    }
    !alive(pid)
}

// value: a bundle laid in the build's own folder, whose way holds no link and nothing others can write, as an app
// value: in `/Applications` has: its folder of resources, holding the engine. It is removed whole when it is dropped,
// value: so no link of a proof is left in the tree.
struct Laid {
    root: PathBuf,
    resources: PathBuf,
}

impl Drop for Laid {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.root);
    }
}

fn bundle(name: &str) -> Laid {
    static NEXT: AtomicU32 = AtomicU32::new(0);
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join(format!("bundle-{name}-{}-{n}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    let resources = root.join("Spwn Next.app/Contents/Resources");
    std::fs::create_dir_all(resources.join("bin")).unwrap();
    program(&resources.join(UNDER_RESOURCES), "#!/bin/sh\n");
    Laid { root, resources }
}

#[test]
fn the_engine_is_the_program_of_the_bundle_and_never_one_of_the_path() {
    // Given - the folder of the bundle's resources, and folders that are not absolute
    let laid = bundle("placed");
    let resources = laid.resources.clone();

    // When - each places the engine
    let placed = bundled(Some(resources.clone()));

    // Then - the engine is under the resources, by an absolute path; no folder, or a relative one, places none
    assert_eq!(placed, Some(resources.join(UNDER_RESOURCES)));
    assert_eq!(UNDER_RESOURCES, "bin/spwn-engine");
    assert_eq!(bundled(Some(PathBuf::from("Resources"))), None);
    assert_eq!(bundled(None), None);
}

#[test]
fn a_bundle_reached_through_a_link_or_that_others_can_write_places_no_engine() {
    // Given - a bundle reached by a link to its folder, one whose engine is a link, one that climbs, one whose folder
    // others can write, one whose engine others can write, and one with no engine
    let linked = bundle("linked");
    let alias = linked.root.join("Alias.app");
    std::os::unix::fs::symlink(linked.root.join("Spwn Next.app"), &alias).unwrap();
    let pointed = bundle("pointed");
    let elsewhere = pointed.resources.join("bin/elsewhere");
    std::fs::rename(pointed.resources.join(UNDER_RESOURCES), &elsewhere).unwrap();
    std::os::unix::fs::symlink(&elsewhere, pointed.resources.join(UNDER_RESOURCES)).unwrap();
    let climbing = bundle("climbing");
    let open_folder = bundle("open-folder");
    std::fs::set_permissions(open_folder.resources.join("bin"), std::fs::Permissions::from_mode(0o777)).unwrap();
    let open_engine = bundle("open-engine");
    std::fs::set_permissions(open_engine.resources.join(UNDER_RESOURCES), std::fs::Permissions::from_mode(0o757)).unwrap();
    let empty = bundle("empty");
    std::fs::remove_file(empty.resources.join(UNDER_RESOURCES)).unwrap();

    // When - each places the engine
    let placed: Vec<Option<PathBuf>> = [
        alias.join("Contents/Resources"),
        pointed.resources.clone(),
        climbing.resources.join("../Resources"),
        open_folder.resources.clone(),
        open_engine.resources.clone(),
        empty.resources.clone(),
    ]
    .into_iter()
    .map(|resources| bundled(Some(resources)))
    .collect();

    // Then - none places one
    assert_eq!(placed, vec![None; 6]);
}

// invariant: a bundle under a folder others can write says why it starts no engine, in words that tell the owner what
// to do; a bundle that places its engine, or refuses it otherwise, says nothing.
#[test]
fn a_bundle_under_a_folder_others_can_write_says_why_it_starts_no_engine() {
    // Given - a bundle whose folder others can write, one whose engine others can write, a whole one, and an empty one
    let open_folder = bundle("said-open-folder");
    std::fs::set_permissions(open_folder.resources.join("bin"), std::fs::Permissions::from_mode(0o777)).unwrap();
    let open_engine = bundle("said-open-engine");
    std::fs::set_permissions(open_engine.resources.join(UNDER_RESOURCES), std::fs::Permissions::from_mode(0o757)).unwrap();
    let whole = bundle("said-whole");
    let empty = bundle("said-empty");
    std::fs::remove_file(empty.resources.join(UNDER_RESOURCES)).unwrap();

    // When - each is asked why it places no engine
    let said: Vec<Option<&str>> = [&open_folder, &open_engine, &whole, &empty]
        .into_iter()
        .map(|laid| unplaced(Some(laid.resources.clone())))
        .collect();

    // Then - the two open ones say to move the app, the others nothing
    assert_eq!(said, vec![Some(OPEN_FOLDER), Some(OPEN_FOLDER), None, None]);
    assert_eq!(
        OPEN_FOLDER,
        "Spwn Next starts its engine only from a folder others cannot write: move it to /Applications."
    );
    assert_eq!(unplaced(None), None);
}

#[test]
fn the_engine_is_handed_home_lang_and_the_fixed_path_and_nothing_else_of_the_app() {
    // Given - an app handed a home, a language, its own PATH, a variable that would choose the engine's hypervisor, a
    // root of state, and a configuration's folder
    let app = [
        ("SPWN_MACHINES_HYPERVISOR", "tart"),
        ("HOME", "/Users/owner"),
        ("PATH", "/Users/owner/.local/bin:/usr/bin"),
        ("XDG_STATE_HOME", "/tmp/elsewhere"),
        ("LANG", "fr_FR.UTF-8"),
        ("SPWN_ENGINE_SOCKET", "/tmp/elsewhere/engine.sock"),
    ]
    .map(|(name, value)| (OsString::from(name), OsString::from(value)));

    // When - the engine's environment is drawn from it
    let env = handed(app);

    // Then - only the home and the language pass, and the PATH and the pace of the collector are the fixed ones
    let said: Vec<(&str, &str)> = env
        .iter()
        .map(|(name, value)| (name.to_str().unwrap(), value.to_str().unwrap()))
        .collect();
    assert_eq!(
        said,
        [
            ("HOME", "/Users/owner"),
            ("LANG", "fr_FR.UTF-8"),
            ("PATH", "/usr/bin:/bin:/usr/sbin:/sbin"),
            ("BUN_GC_TIMER_INTERVAL", "30000"),
        ]
    );
}

#[test]
fn the_engine_starts_in_the_systems_root_with_none_of_the_apps_environment() {
    // Given - a stand-in that writes the folder it runs in and its environment, then holds its stdin; the tests run
    // with cargo's variables, which the app's own environment stands for
    let at = folder("handed");
    let (folder_file, env_file, done) = (at.join("folder"), at.join("env"), at.join("done"));
    let (program, pid_file) = stand_in(
        "handed",
        &format!(
            "pwd -P > '{}'\n/usr/bin/env > '{}'\n: > '{}'\ncat > /dev/null",
            folder_file.display(),
            env_file.display(),
            done.display()
        ),
    );
    assert!(std::env::vars_os().any(|(name, _)| name.to_string_lossy().starts_with("CARGO")));

    // When - the app starts it as it starts the engine
    let held = start(&program).unwrap();
    started_pid(&pid_file);
    let until = Instant::now() + Duration::from_secs(5);
    while !done.exists() && Instant::now() < until {
        thread::sleep(Duration::from_millis(20));
    }
    held.end(GRACE);

    // Then - it ran in the system's root, with HOME, LANG and the fixed PATH at most, beside what the shell sets itself
    assert_eq!(std::fs::read_to_string(&folder_file).unwrap(), "/\n");
    let env = std::fs::read_to_string(&env_file).unwrap();
    let names: Vec<&str> = env
        .lines()
        .filter_map(|line| line.split_once('=').map(|(name, _)| name))
        .filter(|name| !["PWD", "OLDPWD", "SHLVL", "_"].contains(name))
        .collect();
    assert!(names.iter().all(|name| ["HOME", "LANG", "PATH", "BUN_GC_TIMER_INTERVAL"].contains(name)), "handed {names:?}");
    assert!(env.lines().any(|line| line == "PATH=/usr/bin:/bin:/usr/sbin:/sbin"), "handed {env}");
}

#[test]
fn the_engine_ends_within_two_seconds_once_the_app_lets_go_of_it() {
    // Given - a stand-in that lives until its stdin ends, started as the app starts the engine
    let (program, pid_file) = stand_in("dropped", "cat > /dev/null");
    let Held { mut child, stdin, .. } = start(&program).unwrap();
    let pid = started_pid(&pid_file);
    assert!(alive(pid));

    // When - the app is gone without a word: the write end of the pipe closes, as a kill -9 closes it
    let asked = Instant::now();
    drop(stdin);

    // Then - the engine has ended within 2 s, with no signal sent
    let mut ended = false;
    while !ended && asked.elapsed() < Duration::from_secs(2) {
        ended = matches!(child.try_wait(), Ok(Some(_)));
        thread::sleep(Duration::from_millis(20));
    }
    assert!(ended, "the stand-in still ran 2 s after its stdin closed");
}

#[test]
fn the_engine_that_heeds_sigterm_ends_at_once() {
    // Given - a stand-in that ends on SIGTERM
    let (program, pid_file) = stand_in("termed", "while :; do sleep 0.1; done");
    let held = start(&program).unwrap();
    let pid = started_pid(&pid_file);

    // When - the app ends it
    let asked = Instant::now();
    let ended = held.end(GRACE);

    // Then - SIGTERM ended it, well before the grace
    assert_eq!(ended, Ended::Termed);
    assert!(asked.elapsed() < Duration::from_secs(2));
    assert!(!alive(pid));
}

#[test]
fn the_engine_that_ignores_sigterm_is_killed_after_five_seconds() {
    // Given - a stand-in that ignores SIGTERM and holds its stdin
    let (program, pid_file) = stand_in("killed", "trap '' TERM\nwhile :; do sleep 0.1; done");
    let held = start(&program).unwrap();
    let pid = started_pid(&pid_file);

    // When - the app ends it
    let asked = Instant::now();
    let ended = held.end(GRACE);
    let took = asked.elapsed();

    // Then - it is killed once 5 s have passed, and not before
    assert_eq!(GRACE, Duration::from_secs(5));
    assert_eq!(ended, Ended::Killed);
    assert!(took >= GRACE, "killed after {took:?}");
    assert!(took < GRACE + Duration::from_secs(2), "killed after {took:?}");
    assert!(gone_within(pid, Duration::from_secs(1)));
}

#[test]
fn quit_asks_the_engine_once_confirmed_and_stops_no_machine() {
    // Given - an engine that answers the quit
    let path = folder("quit").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"answer\":{\"stopped\":[]}}\n").unwrap();
        asked
    });

    // When - the app quits
    let quitted = quit(&path);

    // Then - the one line asked is the quit, confirmed, with no word that stops a machine
    assert_eq!(quitted, Ok(()));
    let asked: Value = serde_json::from_str(engine.join().unwrap().trim_end()).unwrap();
    assert_eq!(asked, json!({ "call": "engine.quit", "input": {}, "confirmed": true }));
}

#[test]
fn a_refused_quit_is_said_in_the_engines_words_and_nobody_is_said_so() {
    // Given - an engine that refuses, and a socket nobody answers
    let path = folder("refused").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream
            .write_all(b"{\"failure\":{\"code\":\"engine.busy\",\"when\":\"the engine is busy\"}}\n")
            .unwrap();
    });
    let nobody = folder("nobody").join("engine.sock");

    // When - the app quits each
    let refused = quit(&path);
    let absent = quit(&nobody);

    // Then - the refusal is the engine's sentence, and the absence names the socket
    engine.join().unwrap();
    assert_eq!(refused, Err(String::from("the engine is busy")));
    assert!(absent.unwrap_err().starts_with(&format!("no engine answers at {}", nobody.display())));
}

// value: how many times a stand-in that counts its starts in a file beside it was started.
fn starts(file: &Path) -> usize {
    std::fs::read_to_string(file).map(|text| text.lines().count()).unwrap_or(0)
}

// value: a bundle whose engine is a stand-in that counts its starts in the file `starts` beside the bundle, then runs
// value: the body given, then ends with status 3, an end nobody asked, unless the body ended it first; `$0` is the
// value: engine itself.
fn counted(name: &str, body: &str) -> (Laid, PathBuf, PathBuf) {
    let laid = bundle(name);
    let count = laid.root.join("starts");
    let engine = laid.resources.join(UNDER_RESOURCES);
    program(
        &engine,
        &format!(
            "#!/bin/sh\n[ \"$1 $2\" = \"internal engine\" ] || exit 7\ncount='{}'\necho $$ >> \"$count\"\n{body}\nexit 3\n",
            count.display()
        ),
    );
    (laid, engine, count)
}

// invariant: an engine that ends on its own is started again after each wait in turn, and no more past the last.
#[test]
fn an_engine_that_ends_on_its_own_is_started_again_within_its_waits() {
    // Given - an engine that counts its start, then ends at once, held by the app
    let (laid, program, count) = counted("again", "");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());

    // When - the app watches it with two short waits
    watch(&laid.resources, &engine, &[Duration::from_millis(20), Duration::from_millis(20)], LASTED);

    // Then - it was started three times, the first and once after each wait, and the watch then ended
    assert_eq!(starts(&count), 3);
    assert_eq!(AGAIN.len(), 5);
    assert_eq!(AGAIN.iter().sum::<Duration>(), Duration::from_secs(31));
    assert_eq!(LASTED, Duration::from_secs(60));
}

// invariant: an engine the app asked to quit is never started again once it ended, and the watch ends.
#[test]
fn an_engine_the_app_asked_to_quit_is_never_started_again() {
    // Given - an engine that answers the quit, then ends with status 0, held by the app
    let (laid, program, count) = counted("quit", "sleep 1\nexit 0");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());
    let path = folder("asked").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let answering = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"answer\":{\"stopped\":[]}}\n").unwrap();
    });

    // When - the app asks it to quit, then watches it with two short waits
    let quitted = engine.quit(&path);
    answering.join().unwrap();
    let asked = starts_asked(&laid.resources, &engine);

    // Then - the quit answered, no start was asked, and it was started once
    assert_eq!(quitted, Ok(()));
    assert_eq!(asked, 0);
    assert_eq!(starts(&count), 1);
}

// invariant: an engine that ends with status 0 though the app asked no quit, as after a quit asked by someone else, is
// invariant: an end nobody asked through the app, and it is started again within its waits.
#[test]
fn an_engine_that_ended_with_status_0_unasked_is_started_again() {
    // Given - an engine that counts its start, then ends with status 0, held by the app, which asked no quit
    let (laid, program, count) = counted("zero", "exit 0");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());

    // When - the app watches it with two short waits
    watch(&laid.resources, &engine, &[Duration::from_millis(20), Duration::from_millis(20)], LASTED);

    // Then - it was started three times
    assert_eq!(starts(&count), 3);
}

// invariant: an engine that heeds a SIGTERM nobody sent through the app by ending with status 0, as the engine does,
// invariant: is started again within its waits.
#[test]
fn an_engine_ended_by_a_sigterm_with_status_0_is_started_again() {
    // Given - an engine that counts its start, then ends with status 0 on a SIGTERM it is sent, held by the app
    let (laid, program, count) = counted("termed", "trap 'exit 0' TERM\nkill -TERM $$\nsleep 1");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());

    // When - the app watches it with two short waits
    watch(&laid.resources, &engine, &[Duration::from_millis(20), Duration::from_millis(20)], LASTED);

    // Then - it was started three times
    assert_eq!(starts(&count), 3);
}

// invariant: an engine ended by a signal nobody sent through the app is started again within its waits.
#[test]
fn an_engine_ended_by_a_signal_is_started_again() {
    // Given - an engine that counts its start, then is killed by a signal, held by the app
    let (laid, program, count) = counted("signalled", "kill -KILL $$");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());

    // When - the app watches it with two short waits
    watch(&laid.resources, &engine, &[Duration::from_millis(20), Duration::from_millis(20)], LASTED);

    // Then - it was started three times
    assert_eq!(starts(&count), 3);
}

// invariant: the app's own end stops the watch: the engine it ended is never started again.
#[test]
fn the_engine_the_app_ends_is_never_started_again() {
    // Given - an engine that counts its start, then waits, held and watched by the app
    let (laid, program, count) = counted("ended", "while :; do sleep 1; done");
    let engine = std::sync::Arc::new(Engine::default());
    engine.hold(start(&program).unwrap());
    let started = started_pid(&count);
    let watched = std::sync::Arc::clone(&engine);
    let resources = laid.resources.clone();
    let watcher = thread::spawn(move || watch(&resources, &watched, &[Duration::from_millis(10)], LASTED));

    // When - the app ends it
    let ended = engine.end();

    // Then - it ended, the watch returned, and it was started once
    watcher.join().unwrap();
    assert!(ended.is_some());
    assert!(gone_within(started, Duration::from_secs(5)));
    assert_eq!(starts(&count), 1);
}

// invariant: the app that ends while the watch waits to start its engine again starts none: the wait ends on the app's
// end, and no engine is started after it.
#[test]
fn the_app_that_ends_during_a_wait_starts_no_engine_again() {
    // Given - an app that ended while the watch waited: a computer too busy to end it before the wait was over proves
    // nothing, so it is asked again
    let ended_during = (0..20).find_map(|_| ended_during_a_wait(Duration::from_millis(600)));

    // Then - the watch asked no start after the wait, and the engine was started once
    assert_eq!(ended_during, Some((0, 1)));
}

// value: the app ends its engine, ended on its own, while the watch waits `wait` to start it again: how many starts the
// value: watch asked, and how many times the engine was started; none when the app ended only once the wait could be
// value: over.
fn ended_during_a_wait(wait: Duration) -> Option<(usize, usize)> {
    let (laid, ending, count) = counted("during", "");
    let script = std::fs::read_to_string(&ending).unwrap().replacen("count='", "trap '' TERM\ncount='", 1);
    program(&ending, &script);
    let engine = std::sync::Arc::new(Engine::default());
    engine.hold(start(&ending).unwrap());
    started_pid(&count);
    let held = std::sync::Arc::clone(&engine);
    let resources = laid.resources.clone();
    let asked = std::sync::Arc::new(AtomicUsize::new(0));
    let counting = std::sync::Arc::clone(&asked);
    let began = Instant::now();
    let watcher = thread::spawn(move || {
        watched(&resources, &held, &[wait], LASTED, |program: &Path| {
            counting.fetch_add(1, Ordering::SeqCst);
            start(program)
        });
    });
    thread::sleep(Duration::from_millis(250));
    engine.end();
    let during = began.elapsed() < wait;
    watcher.join().unwrap();
    during.then(|| (asked.load(Ordering::SeqCst), starts(&count)))
}

// value: the watch of a held engine with two short waits, handed a start that counts its calls: how many starts it
// value: asked.
fn starts_asked(resources: &Path, engine: &Engine) -> usize {
    let asked = AtomicUsize::new(0);
    watched(
        resources,
        engine,
        &[Duration::from_millis(20), Duration::from_millis(20)],
        LASTED,
        |program: &Path| {
            asked.fetch_add(1, Ordering::SeqCst);
            start(program)
        },
    );
    asked.load(Ordering::SeqCst)
}

// invariant: an engine handed to the app once it is ending is ended at once, never held.
#[test]
fn an_engine_held_once_the_app_is_ending_is_ended_at_once() {
    // Given - an app that has ended its engine
    let (_laid, program, count) = counted("late", "while :; do sleep 1; done");
    let engine = Engine::default();
    assert!(engine.end().is_none());

    // When - an engine started meanwhile is held
    let held = start(&program).unwrap();
    let late = started_pid(&count);
    engine.hold(held);

    // Then - it is gone, and the app holds none
    assert!(gone_within(late, Duration::from_secs(5)));
    assert!(engine.end().is_none());
}

// invariant: the waits are counted in a row: an engine that ran for `lasted` before it ended starts them over.
#[test]
fn the_waits_start_over_after_an_engine_that_lasted() {
    // Given - an engine that ends at once, watched with one wait, its second start dated `LASTED` before it was made
    let (laid, program, count) = counted("row", "");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());
    let asked = AtomicUsize::new(0);

    // When - the app watches it
    watched(&laid.resources, &engine, &[Duration::from_millis(20)], LASTED, |program: &Path| {
        let mut held = start(program)?;
        if asked.fetch_add(1, Ordering::SeqCst) == 0 {
            held.since -= LASTED;
        }
        Ok(held)
    });

    // Then - started three times: the first, after the one wait, then, the second having lasted, after the wait again
    assert_eq!(asked.load(Ordering::SeqCst), 2);
    assert_eq!(starts(&count), 3);
}

// invariant: the program is placed again before each start: a bundle that others can write since its first start
// is started no more.
#[test]
fn an_engine_whose_bundle_others_can_write_since_is_not_started_again() {
    // Given - an engine that makes its own folder writable by others, then ends
    let (laid, program, count) = counted("opened", "chmod 0777 \"$(dirname \"$0\")\"");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());

    // When - the app watches it with two short waits
    watch(&laid.resources, &engine, &[Duration::from_millis(20), Duration::from_millis(20)], LASTED);

    // Then - it was started once: the program placed again was refused
    assert_eq!(starts(&count), 1);
    assert_eq!(bundled(Some(laid.resources.clone())), None);
}

// invariant: the watch starts again only the program the app started: a program moved over it since, the same bytes
// at the same path, is another file, and is started no more.
#[test]
fn an_engine_whose_program_was_replaced_since_its_start_is_not_started_again() {
    // Given - an engine that lays a copy of itself over its own path, then ends
    let (laid, program, count) = counted("swapped", "cp \"$0\" \"$0.laid\" && mv -f \"$0.laid\" \"$0\"");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());

    // When - the app watches it with two short waits
    let asked = starts_asked(&laid.resources, &engine);

    // Then - no start was asked, though the bundle still places a program there, and it was started once
    assert_eq!(asked, 0);
    assert_eq!(starts(&count), 1);
    assert_eq!(bundled(Some(laid.resources.clone())), Some(program));
}

// value: whether the watch of an engine whose body is given asked the app to open again, and how many starts there were.
fn asks_to_open_again(name: &str, body: &str, quitting: bool) -> (bool, usize) {
    let (laid, program, count) = counted(name, body);
    let engine = Engine::default();
    let asked = std::sync::Arc::new(AtomicBool::new(false));
    let told = std::sync::Arc::clone(&asked);
    engine.renews_by(move || told.store(true, Ordering::SeqCst));
    engine.quitting.store(quitting, Ordering::SeqCst);
    engine.hold(start(&program).unwrap());
    watch(&laid.resources, &engine, &[Duration::from_millis(20)], LASTED);
    (asked.load(Ordering::SeqCst), starts(&count))
}

// invariant: an engine that ended for the new program has the app open again, only where another program lies at its
// place; the new one is never started by the app that runs, and a quit asks for neither.
#[test]
fn an_engine_that_ends_for_the_program_that_replaced_it_has_the_app_open_again() {
    // Given - an engine that ends to be renewed, replaced or not, and one replaced that ends otherwise
    let replaced = "cp \"$0\" \"$0.laid\" && mv -f \"$0.laid\" \"$0\"";
    let renewing = format!("{replaced}\nexit {RENEW}");

    // Then - only the first has the app open again, started once; the same program is started again as any other
    assert_eq!(asks_to_open_again("renewed", &renewing, false), (true, 1));
    assert_eq!(asks_to_open_again("renewed-same", &format!("exit {RENEW}"), false), (false, 2));
    assert_eq!(asks_to_open_again("renewed-not", replaced, false), (false, 1));
    assert_eq!(asks_to_open_again("renewed-quit", &renewing, true), (false, 1));
}

// invariant: a program changed in place since its start, its length or its time of modification, is started no more.
#[test]
fn an_engine_whose_program_was_rewritten_since_its_start_is_not_started_again() {
    // Given - an engine that adds a line to its own file, then ends
    let (laid, program, count) = counted("rewritten", "echo ': rewritten' >> \"$0\"");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());

    // When - the app watches it with two short waits
    let asked = starts_asked(&laid.resources, &engine);

    // Then - no start was asked, and it was started once
    assert_eq!(asked, 0);
    assert_eq!(starts(&count), 1);
}

// invariant: a program laid over the engine's path between the check and the start is ended at once, never held: the
// watch ends with it.
#[test]
fn a_program_laid_between_the_check_and_the_start_is_ended_never_held() {
    // Given - an engine that ends at once, and a start that lays a program that runs on over its path first
    let (laid, ending, count) = counted("raced", "");
    let engine = std::sync::Arc::new(Engine::default());
    engine.hold(start(&ending).unwrap());
    let held = std::sync::Arc::clone(&engine);
    let resources = laid.resources.clone();
    let watcher = thread::spawn(move || {
        watched(&resources, &held, &[Duration::from_millis(20)], LASTED, |placed: &Path| {
            let other = placed.with_extension("laid");
            program(&other, "#!/bin/sh\nwhile :; do sleep 1; done\n");
            std::fs::rename(&other, placed).unwrap();
            start(placed)
        });
    });

    // When - the watch has had time to start it and to look again
    started_pid(&count);
    let until = Instant::now() + Duration::from_secs(3);
    while !watcher.is_finished() && Instant::now() < until {
        thread::sleep(Duration::from_millis(50));
    }

    // Then - the watch ended on its own, holding none of what it started
    let ended_on_its_own = watcher.is_finished();
    engine.end();
    watcher.join().unwrap();
    assert!(ended_on_its_own);
}

// value: what the engine is said to have refused in, once `whole` finds every word there, or as it stands at the limit:
// value: the thread that reads the words may still hold some when the engine has already ended.
fn refused_within(engine: &Engine, limit: Duration, whole: impl Fn(&str) -> bool) -> Option<String> {
    let until = Instant::now() + limit;
    loop {
        let said = engine.refused();
        if said.as_deref().is_some_and(&whole) || Instant::now() >= until {
            return said;
        }
        thread::sleep(Duration::from_millis(20));
    }
}

// invariant: an engine that refuses its start is said in its own words: the last lines it wrote on its stream of
// errors, once it has ended on its own.
#[test]
fn an_engine_that_refuses_its_start_is_said_in_its_own_words() {
    // Given - an engine that refuses its memory's file, in two lines, then ends with status 2
    let (program, pid) = stand_in(
        "refuses",
        "echo 'Spwn needs a private database file at this path: memory.db' >&2\necho '  repair: check the owner and permissions of memory.db and keep a backup before moving anything aside' >&2\nexit 2",
    );
    let engine = Engine::default();

    // When - the app starts it and it ends on its own
    engine.hold(start(&program).unwrap());
    started_pid(&pid);

    // Then - the window is handed its two lines, as it wrote them
    let lines = "Spwn needs a private database file at this path: memory.db\n  repair: check the owner and permissions of memory.db and keep a backup before moving anything aside";
    let said = refused_within(&engine, Duration::from_secs(5), |said| said == lines);
    assert_eq!(said.as_deref(), Some(lines));
    engine.end();
}

// invariant: an engine that runs is never said refused, whatever it wrote; nor one the app ended.
#[test]
fn an_engine_that_runs_or_that_the_app_ended_is_never_said_refused() {
    // Given - an engine that writes a line of errors and keeps running
    let (program, pid) = stand_in("runs", "echo 'a warning' >&2\ncat > /dev/null");
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());
    started_pid(&pid);

    // When - it runs, then the app ends it
    let running = refused_within(&engine, Duration::from_millis(500), |_| true);
    engine.end();

    // Then - nothing is said refused, before or after
    assert_eq!((running, engine.refused()), (None, None));
}

// invariant: only the last lines are kept, each cut at a character's edge, so an engine that writes much holds no
// memory of the app.
#[test]
fn only_the_last_lines_of_the_engines_errors_are_kept_each_cut() {
    // Given - six lines, the last far longer than a line kept, its cut inside a character of two bytes
    let long = format!("{}é{}", "a".repeat(KEPT_LENGTH - 1), "b".repeat(KEPT_LENGTH));
    let text = format!("1\n2\n3\n4\n5\n{long}\n");
    let kept = std::sync::Mutex::new(Vec::new());

    // When - the stream is read to its end
    kept_from(text.as_bytes(), &kept);

    // Then - the last four lines, the long one cut before the character it would split
    let kept = kept.into_inner().unwrap();
    assert_eq!(kept.len(), KEPT_LINES);
    assert_eq!(&kept[..3], &["3", "4", "5"]);
    assert_eq!(kept[3], "a".repeat(KEPT_LENGTH - 1));
}

// invariant: bytes that are no text never stop the read: the lines after them are kept.
#[test]
fn a_line_that_is_no_text_is_kept_as_read_and_the_lines_after_it_too() {
    // Given - a byte that is no UTF-8, then two lines
    let kept = std::sync::Mutex::new(Vec::new());

    // When - the stream is read to its end
    kept_from(&b"\xff\nafter\nlast\n"[..], &kept);

    // Then - the odd line as read, then the two after it
    assert_eq!(kept.into_inner().unwrap(), ["\u{FFFD}", "after", "last"]);
}

// invariant: a line with no end is cut and passed over, and the lines after it are kept.
#[test]
fn a_line_far_longer_than_kept_is_cut_and_the_next_line_kept() {
    // Given - a line a thousand times longer than a line kept, then one line
    let text = format!("{}\nend\n", "x".repeat(KEPT_LENGTH * 1000));
    let kept = std::sync::Mutex::new(Vec::new());

    // When - the stream is read to its end
    kept_from(text.as_bytes(), &kept);

    // Then - the long line cut, then the next
    assert_eq!(kept.into_inner().unwrap(), ["x".repeat(KEPT_LENGTH), "end".to_owned()]);
}

// invariant: an engine that writes a byte that is no text keeps its stream of errors read, so what it writes after is
// still said when it refuses (a drain that stopped closed the pipe under the engine).
#[test]
fn an_engine_that_writes_bytes_that_are_no_text_is_still_said_in_its_own_words() {
    // Given - an engine that writes a byte that is no text, then, a moment later, its refusal, then ends
    let (program, pid) = stand_in(
        "odd-bytes",
        "printf '\\377\\n' >&2\nsleep 0.3\necho 'the home is not absolute' >&2\nexit 2",
    );
    let engine = Engine::default();

    // When - the app starts it and it ends on its own
    engine.hold(start(&program).unwrap());
    started_pid(&pid);

    // Then - its refusal is said, after the odd line
    let said = refused_within(&engine, Duration::from_secs(5), |said| said.ends_with("the home is not absolute")).unwrap_or_default();
    engine.end();
    assert!(said.ends_with("the home is not absolute"), "said: {said:?}");
}

// invariant: while an engine started again after a refusal runs, the refusal is still said.
#[test]
fn the_last_refusal_is_said_while_the_engine_started_again_runs() {
    // Given - an engine that refused its start, then one started again that runs
    let (refusing, refused_pid) = stand_in("refused-once", "echo 'Spwn needs a private database file at this path' >&2\nexit 2");
    let (running, running_pid) = stand_in("runs-again", "cat > /dev/null");
    let engine = Engine::default();
    engine.hold(start(&refusing).unwrap());
    started_pid(&refused_pid);
    let first = refused_within(&engine, Duration::from_secs(5), |_| true);

    // When - the app starts the engine again, and it runs
    engine.hold(start(&running).unwrap());
    started_pid(&running_pid);
    let again = engine.refused();
    engine.end();

    // Then - the same refusal, before and while the new start runs
    assert_eq!(first.as_deref(), Some("Spwn needs a private database file at this path"));
    assert_eq!(again, first);
}

fn ended_within(engine: &Engine, limit: Duration) -> bool {
    let until = Instant::now() + limit;
    while Instant::now() < until {
        if engine.ended_alone().is_some() {
            return true;
        }
        thread::sleep(Duration::from_millis(20));
    }
    false
}

// invariant: each start clears the refusal kept before it: only the engine it replaces may lend its own words, so an
// old refusal is never said for a later end.
#[test]
fn a_refusal_is_never_said_for_an_end_two_starts_later() {
    // Given - an engine that refused its start, then two started again that each end on their own, saying nothing
    let (refusing, refused_pid) = stand_in("refused-then", "echo 'Spwn needs a private database file at this path' >&2\nexit 2");
    let (silent, silent_pid) = stand_in("silent-once", "exit 0");
    let (later, later_pid) = stand_in("silent-later", "exit 0");
    let engine = Engine::default();
    engine.hold(start(&refusing).unwrap());
    started_pid(&refused_pid);
    let first = refused_within(&engine, Duration::from_secs(5), |_| true);

    // When - the app starts the second, which ends, then the third, which ends too
    engine.hold(start(&silent).unwrap());
    started_pid(&silent_pid);
    let second = ended_within(&engine, Duration::from_secs(5));
    engine.hold(start(&later).unwrap());
    started_pid(&later_pid);
    let third = ended_within(&engine, Duration::from_secs(5));
    let said = engine.refused();
    engine.end();

    // Then - the refusal was said, both ended, and the third end is said refused by nobody's words
    assert_eq!(first.as_deref(), Some("Spwn needs a private database file at this path"));
    assert_eq!((second, third, said), (true, true, None));
}

fn starts_within(file: &Path, at_least: usize, limit: Duration) -> usize {
    let until = Instant::now() + limit;
    while Instant::now() < until && starts(file) < at_least {
        thread::sleep(Duration::from_millis(20));
    }
    starts(file)
}

// invariant: the engine ended on its own is kept with its pid, whatever it said, and still while the one started after
// invariant: it runs for less than `LASTED`, so the refusal it left in its lock is matched to it.
#[test]
fn an_engine_that_ended_is_kept_with_its_pid_and_its_words() {
    // Given - an engine that says nothing, one that runs after it, and one that refuses in a line
    let (silent, silent_pid) = stand_in("kept-silent", "exit 2");
    let (running, running_pid) = stand_in("kept-running", "cat > /dev/null");
    let (refusing, refusing_pid) = stand_in("kept-refusing", "echo 'the memory holds another shape' >&2\nexit 2");
    let engine = Engine::default();

    // When - the silent one ends, the running one is started after it, then the refusing one ends
    engine.hold(start(&silent).unwrap());
    let first = started_pid(&silent_pid);
    let silent_ended = ended_within(&engine, Duration::from_secs(5));
    let silent_last = engine.ended_last();
    engine.hold(start(&running).unwrap());
    started_pid(&running_pid);
    let while_running = engine.ended_last();
    engine.hold(start(&refusing).unwrap());
    let second = started_pid(&refusing_pid);
    let refused = refused_within(&engine, Duration::from_secs(5), |_| true);
    let refusing_last = engine.ended_last();
    engine.end();

    // Then - the silent one kept by its pid with no words, still while the next runs; the other with its line
    let silent_kept = Some(Last { pid: u32::try_from(first).unwrap(), said: None });
    assert!(silent_ended);
    assert_eq!((&silent_last, &while_running), (&silent_kept, &silent_kept));
    assert_eq!(refused.as_deref(), Some("the memory holds another shape"));
    assert_eq!(
        refusing_last,
        Some(Last { pid: u32::try_from(second).unwrap(), said: Some(String::from("the memory holds another shape")) })
    );
}

// invariant: after the owner's gesture an engine that ended on its own is started again at once, and an engine that
// invariant: runs is left as it is.
#[test]
fn an_engine_that_ended_is_started_again_at_once_and_one_that_runs_is_left() {
    // Given - an engine that ends at once, and one that runs, each counting its starts
    let (ending, ending_program, ending_count) = counted("again-ended", "");
    let (running, running_program, running_count) = counted("again-runs", "cat > /dev/null");
    let ended = std::sync::Arc::new(Engine::default());
    let runs = std::sync::Arc::new(Engine::default());
    ended.hold(start(&ending_program).unwrap());
    runs.hold(start(&running_program).unwrap());
    let gone = ended_within(&ended, Duration::from_secs(5));
    let up = starts_within(&running_count, 1, Duration::from_secs(5));

    // When - each is asked to start again
    let again_ended = ended.again(&ending.resources);
    let started = starts_within(&ending_count, 2, Duration::from_secs(5));
    let again_runs = runs.again(&running.resources);
    thread::sleep(Duration::from_millis(200));
    let still = starts(&running_count);
    ended.end();
    runs.end();

    // Then - the ended one was started a second time, the running one never again
    assert!(gone);
    assert_eq!((again_ended, started), (Ok(()), 2));
    assert_eq!((up, again_runs, still), (1, Ok(()), 1));
}

// invariant: an engine started by the owner's gesture while the watch waits is left as it is when the wait ends: the
// invariant: watch starts no second one over it.
#[test]
fn an_engine_started_during_a_wait_of_the_watch_is_left_as_it_is() {
    // Given - an engine that ends at once the first time and runs every time after, watched with one wait
    let (laid, program, count) = counted(
        "during-wait",
        "[ $(( $(wc -l < \"$count\") )) -gt 1 ] && cat > /dev/null",
    );
    let engine = std::sync::Arc::new(Engine::default());
    engine.hold(start(&program).unwrap());
    let ended = ended_within(&engine, Duration::from_secs(5));
    let watching = std::sync::Arc::clone(&engine);
    let resources = laid.resources.clone();
    let watcher = thread::spawn(move || {
        watch(&resources, &watching, &[Duration::from_millis(600)], LASTED);
    });
    thread::sleep(Duration::from_millis(150));

    // When - the owner's gesture starts it again during the wait, and the wait ends
    let again = engine.again(&laid.resources);
    starts_within(&count, 2, Duration::from_secs(5));
    thread::sleep(Duration::from_millis(1200));
    let started = starts(&count);
    engine.end();
    watcher.join().unwrap();

    // Then - started twice: at first, and by the gesture; the watch started none over it
    assert!(ended);
    assert_eq!((again, started), (Ok(()), 2));
}

#[test]
fn a_killed_engine_is_seen_at_once_and_so_is_the_one_started_in_its_place() {
    // Given - an engine that runs until it is killed, watched with no wait before a start
    let (laid, _, file) = counted("seen-at-once", "exec sleep 30");
    let engine = std::sync::Arc::new(Engine::default());
    engine.hold(start(&bundled(Some(laid.resources.clone())).unwrap()).unwrap());
    let (watching, resources) = (std::sync::Arc::clone(&engine), laid.resources.clone());
    let watcher = thread::spawn(move || watch(&resources, &watching, &[Duration::ZERO; 3], LASTED));

    // When - it is killed, then the one started in its place is
    let seen: Vec<usize> = (1..=2)
        .map(|killed| {
            starts_within(&file, killed, Duration::from_secs(2));
            let pids = std::fs::read_to_string(&file).unwrap();
            let pid = pids.lines().last().unwrap().parse::<i32>().unwrap();
            unsafe { libc::kill(pid, libc::SIGKILL) };
            starts_within(&file, killed + 1, Duration::from_millis(500))
        })
        .collect();

    // Then - each end is answered by a start, and the end of the app ends the watch
    engine.end();
    watcher.join().unwrap();
    assert_eq!(seen, [2, 3]);
}

#[test]
fn the_app_that_ends_leaves_no_watch_even_during_a_wait() {
    // Given - an engine that ended at once, and a watch in its wait of 30 seconds
    let (laid, _, file) = counted("no-watch-left", "exit 0");
    let engine = std::sync::Arc::new(Engine::default());
    engine.hold(start(&bundled(Some(laid.resources.clone())).unwrap()).unwrap());
    let (watching, resources) = (std::sync::Arc::clone(&engine), laid.resources.clone());
    let watcher = thread::spawn(move || watch(&resources, &watching, &[Duration::from_secs(30)], LASTED));
    assert!(ended_within(&engine, Duration::from_secs(2)));
    thread::sleep(Duration::from_millis(100));

    // When - the app ends
    let asked = Instant::now();
    engine.end();
    watcher.join().unwrap();

    // Then - the watch ended with it and started nothing
    assert!(asked.elapsed() < Duration::from_secs(2), "{:?}", asked.elapsed());
    assert_eq!(starts(&file), 1);
}

#[test]
#[cfg_attr(not(target_os = "linux"), ignore = "reads the wakeups of a thread in Linux's /proc")]
fn the_watch_of_an_engine_that_runs_never_wakes() {
    // Given - an engine that runs, and the thread of its watch
    let (laid, _, _) = counted("never-wakes", "exec sleep 30");
    let engine = std::sync::Arc::new(Engine::default());
    engine.hold(start(&bundled(Some(laid.resources.clone())).unwrap()).unwrap());
    let (watching, resources) = (std::sync::Arc::clone(&engine), laid.resources.clone());
    let (told, thread_of) = std::sync::mpsc::channel();
    let watcher = thread::spawn(move || {
        told.send(std::fs::read_link("/proc/thread-self").unwrap()).unwrap();
        watch(&resources, &watching, &AGAIN, LASTED);
    });
    let status = Path::new("/proc").join(thread_of.recv().unwrap()).join("status");
    let woken = || {
        let text = std::fs::read_to_string(&status).unwrap();
        let line = text.lines().find(|line| line.starts_with("voluntary_ctxt_switches")).unwrap().to_owned();
        line.split_whitespace().last().unwrap().parse::<u32>().unwrap()
    };
    thread::sleep(Duration::from_millis(200));

    // When - a second passes
    let before = woken();
    thread::sleep(Duration::from_secs(1));
    let after = woken();

    // Then - it slept through it
    engine.end();
    watcher.join().unwrap();
    assert_eq!(after - before, 0);
}
