use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::sync::{mpsc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde_json::{json, Value};

use super::watch::{follow, listen, notice, pause, tried, Notice, Said, AGAIN, SOON, SOONS, WATCHED};
use super::{Clicked, Opened, KINDS};
use crate::scratch::folder;

fn socket_path() -> PathBuf {
    folder("notices").join("engine.sock")
}

// value: an engine that reads one asked line, hands it back, writes `lines`, then closes.
fn engine(lines: &'static str) -> (PathBuf, thread::JoinHandle<Value>) {
    let path = socket_path();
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
        "{\"each\":{\"kind\":\"need\",\"title\":\"Spwn needs you\",\"body\":\"lab: the disk is full\",\"machine\":\"lab\"}}\n",
    ));
    let posted = Mutex::new(Vec::new());

    // When - the app listens
    let ended = listen(&path, &|said: Said| {
        if let Said::Notice(told) = said {
            posted.lock().expect("the list holds").push(told);
        }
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
                kind: String::from("act-ended"),
                title: String::from("A long act ended"),
                body: String::from("machines.create is done, after 4 min"),
                machine: String::new()
            },
            Notice {
                kind: String::from("need"),
                title: String::from("Spwn needs you"),
                body: String::from("lab: the disk is full"),
                machine: String::from("lab")
            },
        ]
    );
    assert_eq!(ended, Ok(String::from("the engine ended the watch")));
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
            kind: String::new(),
            title: String::from("Spwn Next"),
            body: String::from("a test notice"),
            machine: String::new()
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
    let ended = listen(&path, &|_: Said| *posted.lock().expect("the count holds") += 1);

    // Then - nothing is posted, and the reason names the place
    assert_eq!(posted.into_inner().expect("the count holds"), 0);
    assert!(ended.is_err_and(|why| why.starts_with("no engine answers at ")));
}

#[test]
fn the_mark_is_read_again_once_a_starting_engine_answers_as_a_need_leaves_and_as_the_engine_goes() {
    // Given - the app listening before any engine binds its socket, as at an ordinary launch
    let path = socket_path();
    let (hear, heard) = mpsc::channel();
    follow(path.clone(), move |said| {
        let _ = hear.send(said);
    });
    assert!(heard.recv_timeout(Duration::from_millis(400)).is_err());

    // When - the engine binds, tells a need left, then goes, and another one binds in its place
    let listener = UnixListener::bind(&path).expect("a test socket binds");
    let bound = Instant::now();
    let (mut stream, _) = listener.accept().expect("the app connects");
    let up = heard.recv_timeout(Duration::from_secs(1));
    let took = bound.elapsed();
    stream
        .write_all(b"{\"each\":{\"kind\":\"needs-left\",\"title\":\"Less needs you\",\"body\":\"\"}}\n")
        .expect("the engine tells");
    let left = heard.recv_timeout(Duration::from_secs(1));
    drop(stream);
    let gone = heard.recv_timeout(Duration::from_secs(1));

    // Then - each has the mark read again, the first within two seconds of the bind, and nothing is posted
    assert_eq!((up, left, gone), (Ok(Said::Changed), Ok(Said::Changed), Ok(Said::Changed)));
    assert!(took < Duration::from_secs(2), "{took:?}");
}

#[test]
fn a_missing_engine_is_looked_for_quickly_for_fifteen_seconds_then_every_five() {
    // Given - the waits after each connection that found nobody
    let quick: Duration = (1..SOONS).map(pause).sum();

    // Then - the quick ones end, and the slow one follows
    assert_eq!((pause(1), pause(SOONS)), (SOON, AGAIN));
    assert!(quick <= Duration::from_secs(15), "{quick:?}");
}

#[test]
fn an_engine_that_refuses_the_watch_is_not_asked_in_a_tight_loop() {
    // Given - an engine that closes each watch at once
    let path = socket_path();
    let listener = UnixListener::bind(&path).expect("a test socket binds");
    follow(path, |_| ());
    drop(listener.accept().expect("the app connects"));

    // Then - it is not asked again within a second
    listener.set_nonblocking(true).expect("the listener polls");
    thread::sleep(Duration::from_secs(1));
    assert!(listener.accept().is_err());
}

#[test]
fn a_clicked_notice_waits_for_the_window_and_is_handed_once() {
    // Given - two notices clicked before the window asked, as when a click opens the app again
    let clicked = Clicked::default();
    let of = |machine: &str| Opened { kind: String::from("need"), machine: String::from(machine) };
    assert_eq!(clicked.take(), None);
    clicked.keep(of("web"));
    clicked.keep(of("lab"));

    // When - the window asks, then asks again as its page is drawn again
    let handed = (clicked.take(), clicked.take());

    // Then - it is handed the last one, once
    assert_eq!(handed, (Some(of("lab")), None));
}
