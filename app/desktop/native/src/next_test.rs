use std::cell::RefCell;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::thread;

use serde_json::json;

use super::{ask, refusal, Heard};

fn folder(name: &str) -> PathBuf {
    let folder = std::env::temp_dir().join(format!("next-{}-{}", name, std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder).unwrap();
    folder
}

// value: what one call told, in order.
fn told(path: &std::path::Path, call: &str) -> (Vec<Heard>, String) {
    let heard = RefCell::new(Vec::new());
    ask(path, call, &json!({ "page": "machine/load" }), false, &|line| {
        heard.borrow_mut().push(line);
        true
    }, &|_| ());
    (heard.into_inner(), String::new())
}

// invariant: a call writes its one line, then tells every line of the engine as it came, and that the call ended.
#[test]
fn a_call_tells_each_line_of_the_engine_then_its_end() {
    let path = folder("lines").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"each\":{\"n\":1}}\n{\"answer\":{\"n\":2}}\n").unwrap();
        asked
    });
    let (heard, _) = told(&path, "pages.read");
    assert_eq!(engine.join().unwrap(), "{\"call\":\"pages.read\",\"input\":{\"page\":\"machine/load\"}}\n");
    assert_eq!(
        heard,
        vec![
            Heard::Line { line: String::from("{\"each\":{\"n\":1}}") },
            Heard::Line { line: String::from("{\"answer\":{\"n\":2}}") },
            Heard::Ended,
        ]
    );
}

// invariant: nobody at the socket is said absent, with the place asked and what the system said.
#[test]
fn nobody_at_the_socket_is_absent() {
    let path = folder("absent").join("engine.sock");
    let (heard, _) = told(&path, "engine.status");
    assert!(matches!(&heard[..], [Heard::Absent { at, .. }] if *at == path.display().to_string()), "{heard:?}");
}

// invariant: an engine that ends the connection in the middle of a line has lost the call.
#[test]
fn a_line_cut_in_its_middle_is_the_call_lost() {
    let path = folder("cut").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        stream.write_all(b"{\"each\":").unwrap();
    });
    let (heard, _) = told(&path, "navigation.read");
    engine.join().unwrap();
    assert!(matches!(&heard[..], [Heard::Lost { .. }]), "{heard:?}");
}

// invariant: only the five reads of the gateway are asked, each with an object for its input.
#[test]
fn only_the_reads_of_the_gateway_are_asked() {
    assert_eq!(refusal("pages.read", &json!({})), None);
    assert_eq!(refusal("engine.judge", &json!({ "api": "19" })), None);
    assert_eq!(refusal("extensions.list", &json!({})), Some(String::from("extensions.list is no call this desktop asks the engine")));
    assert_eq!(refusal("machines.destroy", &json!({})), Some(String::from("machines.destroy is no call this desktop asks the engine")));
    assert_eq!(refusal("pages.list", &json!("all")), Some(String::from("the input of pages.list is not an object")));
}
