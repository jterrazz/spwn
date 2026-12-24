use std::os::fd::AsRawFd;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use super::{kept_of, marked, refusal, set_aside, stamped, told, Marked, Refusal, LOCK, MEMORY, OTHER_SHAPE, UNMIGRATED};
use crate::engine_child::{start, Engine};
use crate::scratch::{folder, program};

// value: the words of the memory's refusal of its shape, as the engine declares them (`core/engine/memory`).
const WHEN: &str =
    "the memory holds a shape this build does not bring forward, of a later release, a build of development or another program, so this build neither reads it nor writes over it";
const REPAIR: &str =
    "open the later release of Spwn that wrote it. If there is none, quit Spwn, make a folder of your own and move into it memory.db, with memory.db-wal and memory.db-shm when they stand beside it, from the folder of Spwn in ~/.local/state: nothing is deleted, and Spwn then starts with nothing remembered. Then open Spwn again";

// value: a time the proofs set the memory aside at: 2025-12-06 10:15:00 UTC.
const AT: u64 = 1_765_016_100;

// value: a stand-in for the engine in a folder of state of its own: a script that writes, as the engine does when it
// value: refuses its start once it holds its lock, one line of JSON with its own pid and the refusal of `code` in the
// value: lock, then the lines given on its stream of errors, then ends with status 2.
fn refusing(name: &str, code: &str, errors: &str) -> (PathBuf, PathBuf) {
    let state = folder(name);
    let engine = state.join("spwn-next");
    let mark = format!(
        "{{\"pid\":%d,\"refused\":{{\"code\":\"{code}\",\"repair\":\"{REPAIR}\",\"subject\":\"memory.db: shape 7, and this build reads 9\",\"when\":\"{}\"}}}}\\n",
        WHEN.replace('\'', "'\\''")
    );
    program(
        &engine,
        &format!(
            "#!/bin/sh\nprintf '{mark}' $$ > '{}'\n{errors}\nexit 2\n",
            state.join(LOCK).display()
        ),
    );
    (state, engine)
}

// value: the refusal of an engine once it has ended and its `words` are all read, none for one that wrote none, or as it
// value: stands after 5 s: the thread that reads the words may still hold some when the engine has already ended.
fn refused_within(engine: &Engine, state: &Path, words: Option<&str>) -> Option<Refusal> {
    let until = Instant::now() + Duration::from_secs(5);
    while Instant::now() < until && (engine.ended_alone().is_none() || engine.refused().as_deref() != words) {
        thread::sleep(Duration::from_millis(20));
    }
    refusal(engine, state)
}

// value: the words of the memory's refusal of its shape, as an engine that refuses says them in two lines.
fn shape_words() -> String {
    format!("{WHEN}: memory.db: shape 7, and this build reads 9\n  repair: {REPAIR}")
}

// invariant: a child that refuses its memory's shape is said in its own words, with the code it left in its lock, which
// invariant: the window offers its repair by (plan amendment 178).
#[test]
fn a_child_that_refuses_its_memory_shape_is_said_in_its_words_with_its_code() {
    // Given - an engine that leaves the memory's refusal in its lock and says it on its stream of errors
    let (state, program) = refusing(
        "shape",
        OTHER_SHAPE,
        &format!("echo \"{WHEN}: memory.db: shape 7, and this build reads 9\" >&2\necho '  repair: {REPAIR}' >&2"),
    );
    let engine = Engine::default();

    // When - the app starts it, and it ends on its own
    engine.hold(start(&program).unwrap());
    let said = refused_within(&engine, &state, Some(&shape_words()));
    engine.end();

    // Then - its two lines, and the code of its refusal
    assert_eq!(
        said,
        Some(Refusal {
            said: shape_words(),
            code: Some(String::from("memory.other-shape")),
            fresh: true,
        })
    );
}

// invariant: a child whose words never reached the app is said by the refusal it left in its lock, as it tells it.
#[test]
fn a_child_that_wrote_no_words_is_said_by_the_refusal_it_left() {
    // Given - an engine that leaves the memory's refusal in its lock and writes nothing on its stream of errors
    let (state, program) = refusing("silent", OTHER_SHAPE, "");
    let engine = Engine::default();

    // When - the app starts it, and it ends on its own
    engine.hold(start(&program).unwrap());
    let said = refused_within(&engine, &state, None);
    engine.end();

    // Then - the refusal as the engine tells one, and its code
    assert_eq!(
        said,
        Some(Refusal {
            said: shape_words(),
            code: Some(String::from(OTHER_SHAPE)),
            fresh: true,
        })
    );
}

// invariant: a release that could not bring its memory forward offers the same fresh memory, the memory kept as it was
// invariant: and its copy beside it (MEM-MIGRATE, the coordinator's ruling 2).
#[test]
fn a_child_that_could_not_bring_its_memory_forward_offers_a_fresh_memory() {
    // Given - an engine that leaves the memory's refusal of a failed migration in its lock, and its line
    let (state, program) = refusing("unmigrated", UNMIGRATED, "echo 'the memory could not be brought forward' >&2");
    let engine = Engine::default();

    // When - the app starts it, and it ends on its own
    engine.hold(start(&program).unwrap());
    let said = refused_within(&engine, &state, Some("the memory could not be brought forward"));
    engine.end();

    // Then - its words, its code, and the fresh memory offered
    assert_eq!(
        said,
        Some(Refusal {
            said: String::from("the memory could not be brought forward"),
            code: Some(String::from("memory.unmigrated")),
            fresh: true,
        })
    );
}

// invariant: another refusal is said in its words with its own code, which offers no repair of the memory.
#[test]
fn a_child_that_refuses_otherwise_is_said_with_its_own_code() {
    // Given - an engine that leaves another refusal in its lock, and its line
    let (state, program) = refusing("foreign", "engine.foreign", "echo 'a folder the engine works in is not its own' >&2");
    let engine = Engine::default();

    // When - the app starts it, and it ends on its own
    engine.hold(start(&program).unwrap());
    let said = refused_within(&engine, &state, Some("a folder the engine works in is not its own"));
    engine.end();

    // Then - its words, and a code that is not the memory's
    assert_eq!(
        said,
        Some(Refusal {
            said: String::from("a folder the engine works in is not its own"),
            code: Some(String::from("engine.foreign")),
            fresh: false,
        })
    );
}

// invariant: the window is handed the words and whether a fresh memory repairs them, never the refusal's code.
#[test]
fn the_window_is_handed_no_code() {
    // Given - the memory's refusal as the shell reads it
    let refused = Refusal { said: String::from("w"), code: Some(String::from(OTHER_SHAPE)), fresh: true };

    // When - it is handed to the window
    let handed = serde_json::to_value(&refused).unwrap();

    // Then - its words and `fresh`, and no code
    assert_eq!(handed, serde_json::json!({ "fresh": true, "said": "w" }));
}

// invariant: a lock that holds a pid, or the refusal of another pid, or no JSON, is read as no refusal.
#[test]
fn a_lock_of_a_pid_or_of_another_engine_holds_no_refusal() {
    // Given - a lock marked with a pid, one with another engine's refusal, one with a refusal of 41 padded by the mark
    let state = folder("marks");
    let lock = state.join(LOCK);
    let refusal_of = |pid: u32| {
        format!("{{\"pid\":{pid},\"refused\":{{\"code\":\"memory.other-shape\",\"repair\":\"r\",\"subject\":\"\",\"when\":\"w\"}}}}\n\n\n")
    };

    // When - each is read for the engine of pid 41
    std::fs::write(&lock, "41\n").unwrap();
    let pid = marked(&state, 41);
    std::fs::write(&lock, refusal_of(40)).unwrap();
    let other = marked(&state, 41);
    std::fs::write(&lock, refusal_of(41)).unwrap();
    let own = marked(&state, 41);

    // Then - only the refusal of 41 is read, told with no subject as the engine tells it
    let expected = Marked {
        code: String::from("memory.other-shape"),
        when: String::from("w"),
        subject: String::new(),
        repair: String::from("r"),
    };
    assert_eq!((pid, other), (None, None));
    assert_eq!(own.as_ref(), Some(&expected));
    assert_eq!(told(&expected), "w\n  repair: r");
}

// value: the refusal `code` an engine of `pid` leaves in its lock, in the words `refusing` writes.
fn left_by(pid: u32, code: &str) -> String {
    format!(
        "{{\"pid\":{pid},\"refused\":{{\"code\":\"{code}\",\"repair\":\"{REPAIR}\",\"subject\":\"memory.db: shape 7, and this build reads 9\",\"when\":\"{WHEN}\"}}}}\n"
    )
}

// value: the app's engine refused its memory's shape in its words and ended; then the lock is left as a later engine
// value: left it, by `left`, while `held` says whether one holds it now.
fn after_a_later_engine(name: &str, left: &str, held: bool) -> Option<Refusal> {
    let (state, program) = refusing(
        name,
        OTHER_SHAPE,
        &format!("echo \"{WHEN}: memory.db: shape 7, and this build reads 9\" >&2\necho '  repair: {REPAIR}' >&2"),
    );
    let engine = Engine::default();
    engine.hold(start(&program).unwrap());
    let _ = refused_within(&engine, &state, Some(&shape_words()));
    std::fs::write(state.join(LOCK), left).unwrap();
    let holder = std::fs::File::open(state.join(LOCK)).unwrap();
    if held {
        assert_eq!(unsafe { libc::flock(holder.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) }, 0);
    }
    let said = refusal(&engine, &state);
    drop(holder);
    engine.end();
    said
}

// invariant: the refusal left in a lock nobody holds is the refusal of the last engine that took it, so it is read for
// invariant: the engine the app saw end when that one said the very words it tells, whatever pid it names: a refused
// invariant: engine started again leaves its own pid there, and the fresh memory is still offered (PREVIEW-FIX,
// invariant: the preview of 2026-12-06's finding 1).
#[test]
fn a_refusal_left_in_a_lock_nobody_holds_is_read_for_the_same_words_of_another_pid() {
    // Given - the app's engine that refused its memory's shape, and the same refusal left by another pid, unheld
    let said = after_a_later_engine("later", &left_by(1, OTHER_SHAPE), false);

    // Then - its words, and the code the lock holds
    assert_eq!(
        said,
        Some(Refusal {
            said: shape_words(),
            code: Some(String::from(OTHER_SHAPE)),
            fresh: true,
        })
    );
}

// invariant: a memory that could not be brought forward is refused with its cause, a line the app cuts when it is long;
// invariant: started again, that refusal is known by the mark of another pid all the same, and the fresh memory stays
// invariant: offered.
#[test]
fn a_refusal_with_a_cause_left_by_another_pid_still_offers_a_fresh_memory() {
    for (name, cause) in [("later-cause", String::from("no such column: at")), ("later-long", "e".repeat(900))] {
        // Given - the app's engine that refused with a cause, and the same refusal left by another pid, unheld
        let subject = format!("memory.db: {cause}");
        let (state, program) =
            refusing(name, UNMIGRATED, &format!("echo \"{WHEN}: {subject}\" >&2\necho '  repair: {REPAIR}' >&2"));
        let engine = Engine::default();
        engine.hold(start(&program).unwrap());
        let words = kept_of(&format!("{WHEN}: {subject}\n  repair: {REPAIR}"));
        let _ = refused_within(&engine, &state, Some(&words));
        let left = serde_json::json!({
            "pid": 1,
            "refused": { "code": UNMIGRATED, "repair": REPAIR, "subject": subject, "when": WHEN },
        });
        std::fs::write(state.join(LOCK), format!("{left}\n")).unwrap();

        // When - the refusal is read again
        let said = refusal(&engine, &state);
        engine.end();

        // Then - the words the app read, its code, and the fresh memory offered
        assert_eq!(said, Some(Refusal { said: words, code: Some(String::from(UNMIGRATED)), fresh: true }));
    }
}

// invariant: a lock an engine holds now is of a running engine, and its other words are another refusal: neither is
// invariant: read for an engine of another pid.
#[test]
fn a_refusal_of_another_pid_is_not_read_while_held_nor_for_other_words() {
    // Given - the same refusal of another pid while one holds the lock, and another refusal of another pid, unheld
    let held = after_a_later_engine("later-held", &left_by(1, OTHER_SHAPE), true);
    let other = after_a_later_engine("later-other", &left_by(1, "engine.foreign").replace(WHEN, "w"), false);

    // Then - the words, never the code
    let words = shape_words();
    assert_eq!(held, Some(Refusal { said: words.clone(), code: None, fresh: false }));
    assert_eq!(other, Some(Refusal { said: words, code: None, fresh: false }));
}

// value: a folder of state with the engine's lock, a memory stamped `stamp` by SQLite's header, and the log SQLite
// value: keeps beside it.
fn memory(name: &str, stamp: u32) -> (PathBuf, Vec<u8>) {
    let state = folder(name);
    std::fs::write(state.join(LOCK), "").unwrap();
    let mut header = vec![0_u8; 100];
    header[..16].copy_from_slice(b"SQLite format 3\0");
    header[60..64].copy_from_slice(&stamp.to_be_bytes());
    header.extend_from_slice(b"rows the owner keeps");
    std::fs::write(state.join(MEMORY), &header).unwrap();
    std::fs::write(state.join("memory.db-wal"), b"written ahead").unwrap();
    (state, header)
}

fn listed(state: &Path) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(state)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

fn at() -> SystemTime {
    UNIX_EPOCH + Duration::from_secs(AT)
}

// invariant: the memory is moved aside, never deleted: its bytes and its log's under a name that says its shape and the
// invariant: time, and nothing at `memory.db`.
#[test]
fn the_memory_is_set_aside_with_its_log_and_kept_whole() {
    // Given - a folder of state with a memory stamped 1481566552 and its log
    let (state, bytes) = memory("aside", 1_481_566_552);

    // When - it is set aside
    let aside = set_aside(&state, at());

    // Then - both kept, byte for byte, under the new name, and nothing left at the old one
    let name = "memory.db.shape-1481566552.20251206T101500Z.bak";
    assert_eq!(aside.as_deref(), Ok(name));
    assert_eq!(listed(&state), [LOCK, name, format!("{name}-wal").as_str()]);
    assert_eq!(std::fs::read(state.join(name)).unwrap(), bytes);
    assert_eq!(std::fs::read(state.join(format!("{name}-wal"))).unwrap(), b"written ahead");
}

// invariant: a memory the engine holds is not moved: its lock taken, nothing moves.
#[test]
fn a_memory_whose_lock_is_held_is_not_moved() {
    // Given - a memory whose lock another holds, as a running engine does
    let (state, _) = memory("held", 7);
    let holder = std::fs::File::open(state.join(LOCK)).unwrap();
    assert_eq!(unsafe { libc::flock(holder.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) }, 0);

    // When - it is set aside
    let aside = set_aside(&state, at());

    // Then - refused, and every file where it was
    assert_eq!(aside, Err(String::from("the engine holds its memory now, so nothing was moved")));
    assert_eq!(listed(&state), [LOCK, MEMORY, "memory.db-wal"]);
}

// invariant: a name already taken is never written over: nothing moves, and no second name made before it is left.
#[test]
fn a_memory_is_never_set_aside_over_a_name_taken() {
    // Given - a memory, and a file already at the name its log would take
    let (state, bytes) = memory("taken", 7);
    let taken = "memory.db.shape-7.20251206T101500Z.bak-wal";
    std::fs::write(state.join(taken), b"the owner's").unwrap();

    // When - it is set aside
    let aside = set_aside(&state, at());

    // Then - refused, the memory and the file taken as they were, and no second name of the memory left
    assert!(aside.is_err(), "{aside:?}");
    assert_eq!(listed(&state), [LOCK, MEMORY, "memory.db-wal", taken]);
    assert_eq!(std::fs::read(state.join(MEMORY)).unwrap(), bytes);
    assert_eq!(std::fs::read(state.join(taken)).unwrap(), b"the owner's");
}

// invariant: a memory that is a link is not followed and not moved.
#[test]
fn a_memory_that_is_a_link_is_not_moved() {
    // Given - a link at the memory's name, to a file beside the folder
    let state = folder("link");
    std::fs::write(state.join(LOCK), "").unwrap();
    let elsewhere = folder("elsewhere").join("kept.db");
    std::fs::write(&elsewhere, b"elsewhere").unwrap();
    std::os::unix::fs::symlink(&elsewhere, state.join(MEMORY)).unwrap();

    // When - it is set aside
    let aside = set_aside(&state, at());

    // Then - refused, the link and its file as they were
    assert!(aside.is_err(), "{aside:?}");
    assert_eq!(listed(&state), [LOCK, MEMORY]);
    assert_eq!(std::fs::read(&elsewhere).unwrap(), b"elsewhere");
}

// value: the time in a name is UTC, to the second, through a leap day.
#[test]
fn a_time_is_named_in_utc_to_the_second() {
    // Given - three times
    let times = [AT, 1_709_164_800, 0];

    // When - each is named
    let named: Vec<String> = times.iter().map(|at| stamped(UNIX_EPOCH + Duration::from_secs(*at))).collect();

    // Then - as a calendar reads them
    assert_eq!(named, ["20251206T101500Z", "20240229T000000Z", "19700101T000000Z"]);
}
