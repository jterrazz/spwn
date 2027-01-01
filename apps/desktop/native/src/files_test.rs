use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::time::Duration;

use serde_json::{json, Value};

use super::{path_of, placed, text_words, EDIT};
use crate::next::{ASKED, FLEET_ACTS, LIFE, OPERATIONS, OWN, TOLD};
use crate::scratch;

#[test]
fn the_engine_alone_says_where_a_file_is() {
    // Given - an engine that answers where webdev is
    let at = scratch::folder("files").join("engine.sock");
    let listener = UnixListener::bind(&at).unwrap();
    let asked = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut line).unwrap();
        let _ = stream.write_all(b"{\"answer\":{\"name\":\"webdev\",\"path\":\"/yours/webdev.yaml\"}}\n");
        serde_json::from_str::<Value>(&line).unwrap()
    });

    // When - the window names the file
    let path = placed(&at, "webdev", Duration::from_secs(5));

    // Then - its name alone is asked, with no word, and the path is the engine's
    assert_eq!(asked.join().unwrap(), json!({ "call": "library.edit", "input": { "name": "webdev" } }));
    assert_eq!(path, Ok(String::from("/yours/webdev.yaml")));
}

#[test]
fn a_path_named_by_the_window_asks_nothing() {
    // Given - no engine at all, whose absence any call would say
    let nowhere = scratch::folder("files").join("engine.sock");

    // Then - a path is refused before the engine, and a name reaches for it
    for name in ["/etc/hosts", "../webdev", "", ".hidden", "@acme", "a/b"] {
        let refused = placed(&nowhere, name, Duration::from_secs(1));
        assert_eq!(refused, Err(format!("{name} is no name of a file of the Library")));
    }
    assert_eq!(placed(&nowhere, "webdev", Duration::from_secs(1)), Err(String::from("the engine is not there to ask")));
}

#[test]
fn a_file_opens_as_text_by_its_whole_path_alone() {
    // Given - the paths an answer could hold

    // Then - a file of the Library goes to the editor of text, and nothing else is handed to macOS
    assert_eq!(text_words("/yours/webdev.yaml"), Ok(vec![String::from("-t"), String::from("/yours/webdev.yaml")]));
    for path in ["webdev.yaml", "-a.yaml", "/yours/run.command", "/yours/a\n.yaml", ""] {
        assert!(text_words(path).is_err(), "{path:?}");
    }
}

#[test]
fn a_refusal_of_the_engine_is_said_with_what_it_is_about() {
    // Given - a refusal, and a line that is none

    // Then - the window hears the engine's sentence, or that nothing was said
    assert_eq!(
        path_of(r#"{"failure":{"code":"library.not-yours","when":"the file is not yours","subject":"@spwn/git"}}"#),
        Err(String::from("the file is not yours: @spwn/git"))
    );
    assert_eq!(path_of("{}"), Err(String::from("the engine did not say where this file is")));
}

#[test]
fn no_page_reads_the_path_by_a_call_of_its_own() {
    // Given - the calls a page may ask
    let asked: Vec<&str> = [&ASKED[..], &LIFE, &OWN, &OPERATIONS, &TOLD, &FLEET_ACTS].concat();

    // Then - the read of the path is none of them, and the one command that makes it takes a name
    assert!(!asked.contains(&EDIT));
    let source = include_str!("files.rs");
    assert!(source.contains("pub fn files_edit(name: String) -> Result<(), String> {"));
    assert_eq!(source.matches("#[tauri::command").count(), 1);
}
