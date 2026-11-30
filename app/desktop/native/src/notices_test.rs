use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::thread;

use serde_json::{json, Value};

use super::{listen, notice, tried, Notice, KINDS, WATCHED};

fn socket_path() -> PathBuf {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let n = NEXT.fetch_add(1, Ordering::SeqCst);
    std::env::temp_dir().join(format!("notices-{}-{n}.sock", std::process::id()))
}

// value: an engine that reads one asked line, hands it back, writes `lines`, then closes.
fn engine(lines: &'static str) -> (PathBuf, thread::JoinHandle<Value>) {
    let path = socket_path();
    let _ = std::fs::remove_file(&path);
    let listener = UnixListener::bind(&path).expect("a test socket binds");
    let serving = thread::spawn(move || {
        let (mut stream, _) = listener.accept().expect("the app connects");
        let mut asked = String::new();
        BufReader::new(stream.try_clone().expect("the stream clones"))
            .read_line(&mut asked)
            .expect("the asked line arrives");
        let _ = stream.write_all(lines.as_bytes());
        serde_json::from_str(&asked).expect("the asked line is JSON")
    });
    (path, serving)
}

#[test]
fn the_app_asks_the_watch_and_posts_each_notice_in_the_engines_words() {
    // Given - an engine that tells a long act ended, then a new need, then ends the watch
    let (path, serving) = engine(concat!(
        "{\"each\":{\"kind\":\"act-ended\",\"title\":\"A long act ended\",\"body\":\"machines.create is done, after 4 min\"}}\n",
        "{\"each\":{\"kind\":\"need\",\"title\":\"Spwn needs you\",\"body\":\"This Mac: the disk is full\"}}\n",
    ));
    let posted = Mutex::new(Vec::new());

    // When - the app listens
    let ended = listen(&path, &|told: Notice| {
        posted.lock().expect("the list holds").push(told)
    });

    // Then - it asked the watch alone, posted both as the engine wrote them, and says the watch ended
    assert_eq!(
        serving.join().expect("the engine served"),
        json!({ "call": WATCHED, "input": {} })
    );
    assert_eq!(
        posted.into_inner().expect("the list holds"),
        [
            Notice {
                title: String::from("A long act ended"),
                body: String::from("machines.create is done, after 4 min")
            },
            Notice {
                title: String::from("Spwn needs you"),
                body: String::from("This Mac: the disk is full")
            },
        ]
    );
    assert_eq!(ended, "the engine ended the watch");
}

#[test]
fn a_line_that_is_no_notice_of_a_known_kind_is_never_posted() {
    // Given - lines the engine could write that tell nothing the app may post
    let lines = [
        "{\"answer\":{}}",
        "{\"failure\":{\"code\":\"call.unknown\"}}",
        "{\"each\":{\"kind\":\"alarm\",\"title\":\"Wake up\",\"body\":\"now\"}}",
        "{\"each\":{\"kind\":\"need\",\"title\":\"\",\"body\":\"no title\"}}",
        "{\"each\":{\"kind\":\"need\",\"body\":\"no title\"}}",
        "not json",
    ];

    // When - each is read
    let read: Vec<Option<Notice>> = lines.iter().map(|line| notice(line)).collect();

    // Then - none is a notice, and the kinds are the engine's two
    assert!(read.iter().all(Option::is_none), "{read:?}");
    assert_eq!(KINDS, ["act-ended", "need"]);
}

#[test]
fn a_launch_posts_its_own_notice_only_when_its_words_name_one() {
    // Given - the words of three launches
    let words = |said: &[&str]| {
        said.iter()
            .map(|word| (*word).to_owned())
            .collect::<Vec<_>>()
    };

    // When - each is read for a notice of its own
    let named = tried(&words(&["--menubar-open", "--notice", "a test notice"]));
    let bare = tried(&words(&["--notice"]));
    let none = tried(&words(&[]));

    // Then - only the one that names its words posts them, under the name of the app
    assert_eq!(
        named,
        Some(Notice {
            title: String::from("Spwn Next"),
            body: String::from("a test notice")
        })
    );
    assert_eq!((bare, none), (None, None));
}

#[test]
fn no_engine_at_the_socket_posts_nothing_and_says_why() {
    // Given - a socket where nobody answers
    let path = socket_path();

    // When - the app listens
    let posted = Mutex::new(0);
    let ended = listen(&path, &|_| *posted.lock().expect("the count holds") += 1);

    // Then - nothing is posted, and the reason names the place
    assert_eq!(posted.into_inner().expect("the count holds"), 0);
    assert!(ended.starts_with("no engine answers at "), "{ended}");
}
