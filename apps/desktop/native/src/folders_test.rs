use std::cell::Cell;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::thread::JoinHandle;

use serde_json::{json, Value};

use super::{open, Up, OPEN};
use crate::next::{refusal, Word, ACTS, ASKED, FLEET_ACTS, LIFE, OPERATIONS, OWN, TOLD, WINDOW_ACTS};
use crate::scratch;

// value: an engine that takes one call and answers it with the lines handed; joined, it says what it was asked.
fn engine(lines: &'static [&'static str]) -> (PathBuf, JoinHandle<Value>) {
    let at = scratch::folder("folders").join("engine.sock");
    let listener = UnixListener::bind(&at).unwrap();
    let asked = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut line).unwrap();
        for said in lines {
            let _ = stream.write_all(format!("{said}\n").as_bytes());
        }
        serde_json::from_str(&line).unwrap()
    });
    (at, asked)
}

#[test]
fn the_folder_chosen_in_the_panel_is_the_one_the_engine_is_asked_to_open() {
    // Given - an engine that says how the call goes, then answers it
    let (at, asked) = engine(&[r#"{"operation":{"state":"running"}}"#, r#"{"answer":{"name":"fleet"}}"#]);

    // When - the owner chooses a folder
    let told = open(&Up::new(), &|| Some(String::from("/work/fleet")), &at);

    // Then - that path alone is asked, under any free name, with no word, and the window hears the line that ends the call
    assert_eq!(asked.join().unwrap(), json!({ "call": "sources.open", "input": { "path": "/work/fleet", "free": "true" } }));
    assert_eq!(told, Ok(Some(String::from(r#"{"answer":{"name":"fleet"}}"#))));
}

#[test]
fn a_refusal_of_the_engine_is_heard_as_it_wrote_it() {
    // Given - an engine that refuses the folder
    let (at, _asked) = engine(&[r#"{"failure":{"code":"library.folder-refused","when":"never opened"}}"#]);

    // When - the owner chooses it

    // Then - the window hears the refusal, for it to word
    assert_eq!(
        open(&Up::new(), &|| Some(String::from("/")), &at),
        Ok(Some(String::from(r#"{"failure":{"code":"library.folder-refused","when":"never opened"}}"#)))
    );
}

#[test]
fn a_panel_cancelled_asks_the_engine_nothing() {
    // Given - no engine at all, whose absence any call would say
    let nowhere = scratch::folder("folders").join("engine.sock");

    // When - the owner cancels, then chooses

    // Then - the cancel says nothing was chosen, and the choice alone reaches for the engine
    assert_eq!(open(&Up::new(), &|| None, &nowhere), Ok(None));
    assert!(open(&Up::new(), &|| Some(String::from("/work/fleet")), &nowhere).is_err());
}

#[test]
fn one_panel_is_up_at_a_time() {
    // Given - a panel up, during which the window asks for another
    let nowhere = scratch::folder("folders").join("engine.sock");
    let up = Up::new();
    let second = Cell::new(None);

    // When - the first is cancelled
    let first = open(&up, &|| {
        second.set(Some(open(&up, &|| panic!("a second panel"), &nowhere)));
        None
    }, &nowhere);

    // Then - the second did nothing, with no panel and no error, and the next one opens
    assert_eq!(first, Ok(None));
    assert_eq!(second.take(), Some(Ok(None)));
    assert_eq!(open(&up, &|| None, &nowhere), Ok(None));
}

#[test]
fn a_page_never_opens_a_folder_by_a_path_of_its_own() {
    // Given - every word a page can put on a call, and the calls it may ask
    let path = json!({ "path": "/work/fleet" });
    let words = [
        Word::default(),
        Word { confirmed: true, target: None, typed: None, seen: None },
        Word { confirmed: true, target: Some(String::from("This Mac")), typed: None, seen: None },
        Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::from("This Mac")), seen: None },
    ];
    let asked: Vec<&str> = [&ASKED[..], &LIFE, &OWN, &OPERATIONS, &TOLD, &FLEET_ACTS].concat();

    // Then - the call that opens one is refused to it whatever its word, in no list of the door, and the one command
    // that reaches it takes no argument a page could fill
    for word in &words {
        assert_eq!(refusal(OPEN, &path, word), Some(String::from("sources.open is no call this desktop asks the engine")));
    }
    assert!(!asked.contains(&OPEN) && !(WINDOW_ACTS.contains(&OPEN) && ACTS.contains(&OPEN)));
    let source = include_str!("folders.rs");
    assert!(source.contains("pub async fn folders_open() -> Result<Option<String>, String> {"));
    assert_eq!(source.matches("#[tauri::command").count(), 1);
}
