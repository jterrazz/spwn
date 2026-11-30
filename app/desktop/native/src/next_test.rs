use std::cell::RefCell;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::thread;

use serde_json::json;

use super::{ask, line, refusal, Answered, Form, Heard, ACTS};

fn folder(name: &str) -> PathBuf {
    let folder = std::env::temp_dir().join(format!("next-{}-{}", name, std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder).unwrap();
    folder
}

// value: what one call told, in order.
fn told(path: &std::path::Path, call: &str) -> (Vec<Heard>, String) {
    let heard = RefCell::new(Vec::new());
    ask(path, call, &json!({ "page": "machine/load" }), &Form::default(), &|line| {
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

fn named(name: &str) -> Form {
    Form { answered: Answered::Name { name: String::from(name) }, target: None }
}

// invariant: only the five reads of the gateway and the acts of its pages are asked, each with an object for its
// input; a read carries no word and no thing, and a name typed is never empty.
#[test]
fn only_the_reads_of_the_gateway_and_the_acts_of_its_pages_are_asked() {
    let none = Form::default();
    assert_eq!(refusal("pages.read", &json!({}), &none), None);
    assert_eq!(refusal("engine.judge", &json!({ "api": "19" }), &none), None);
    for act in ACTS {
        assert_eq!(refusal(act, &json!({ "machine": "dev" }), &named("npm")), None);
    }
    assert_eq!(refusal("ports.declare", &json!({ "machine": "dev" }), &named("npm")), Some(String::from("ports.declare is no call this desktop asks the engine")));
    assert_eq!(refusal("extensions.list", &json!({}), &none), Some(String::from("extensions.list is no call this desktop asks the engine")));
    assert_eq!(refusal("machines.destroy", &json!({}), &none), Some(String::from("machines.destroy is no call this desktop asks the engine")));
    assert_eq!(refusal("pages.list", &json!("all"), &none), Some(String::from("the input of pages.list is not an object")));
    assert_eq!(
        refusal("pages.read", &json!({}), &Form { answered: Answered::Yes, target: None }),
        Some(String::from("pages.read is a read, asked with no word and on no thing"))
    );
    assert_eq!(
        refusal("pages.read", &json!({}), &Form { answered: Answered::None, target: Some(String::from("dev")) }),
        Some(String::from("pages.read is a read, asked with no word and on no thing"))
    );
    assert_eq!(refusal("ports.share", &json!({}), &named("")), Some(String::from("no name was typed for ports.share")));
}

// invariant: the line of an act carries the thing it was made on, a yes as `confirmed` and a name as `typed`, for the
// engine to match; it never says the name matched.
#[test]
fn an_act_carries_the_word_given_and_never_says_it_matched() {
    let input = json!({ "machine": "dev" });
    assert_eq!(line("storage.free", &input, &Form::default()), "{\"call\":\"storage.free\",\"input\":{\"machine\":\"dev\"}}\n");
    let yes = Form { answered: Answered::Yes, target: Some(String::from("dev")) };
    assert_eq!(line("storage.free", &json!({}), &yes), "{\"call\":\"storage.free\",\"confirmed\":true,\"input\":{},\"target\":\"dev\"}\n");
    let typed = line("storage.move", &input, &Form { answered: Answered::Name { name: String::from("npm") }, target: Some(String::from("npm")) });
    assert_eq!(typed, "{\"call\":\"storage.move\",\"input\":{\"machine\":\"dev\"},\"target\":\"npm\",\"typed\":\"npm\"}\n");
    assert!(!typed.contains("named") && !typed.contains("confirmed"), "{typed}");
}

// invariant: the word of the sheet is read as the window writes it, a closed list.
#[test]
fn the_word_of_the_sheet_is_read_as_the_window_writes_it() {
    let read = |value: serde_json::Value| serde_json::from_value::<Answered>(value).ok();
    assert_eq!(read(json!({ "kind": "none" })), Some(Answered::None));
    assert_eq!(read(json!({ "kind": "yes" })), Some(Answered::Yes));
    assert_eq!(read(json!({ "kind": "name", "name": "npm" })), Some(Answered::Name { name: String::from("npm") }));
    assert_eq!(read(json!({ "kind": "named" })), None);
}
