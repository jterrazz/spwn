use std::ffi::OsString;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};

use super::{answer, ask, launch, refusal, socket, story, told, Heard, Source, ASKED, STORIES};

const PATIENT: Duration = Duration::from_secs(5);

fn socket_path() -> PathBuf {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    let n = NEXT.fetch_add(1, Ordering::SeqCst);
    std::env::temp_dir().join(format!("menubar-{}-{n}.sock", std::process::id()))
}

// value: an engine that reads one asked line, hands it back, writes `lines`, then holds the connection `held` long.
fn engine(lines: &'static str, held: Duration) -> (PathBuf, thread::JoinHandle<Value>) {
    let path = socket_path();
    let _ = std::fs::remove_file(&path);
    let listener = UnixListener::bind(&path).expect("a test socket binds");
    let serving = thread::spawn(move || {
        let (mut stream, _) = listener.accept().expect("the menu bar connects");
        let mut asked = String::new();
        BufReader::new(stream.try_clone().expect("the stream clones"))
            .read_line(&mut asked)
            .expect("the asked line arrives");
        let _ = stream.write_all(lines.as_bytes());
        thread::sleep(held);
        serde_json::from_str(&asked).expect("the asked line is JSON")
    });
    (path, serving)
}

#[test]
fn a_call_is_one_line_and_ends_on_the_answer_past_the_documents_of_a_watch() {
    // Given - an engine that answers a document of a watch, then its answer
    let (path, serving) = engine(
        "{\"each\":{\"needs\":[]}}\n{\"answer\":{\"needs\":null,\"counts\":[]}}\n",
        Duration::ZERO,
    );

    // When - the panel asks what needs the owner
    let heard = ask(&path, "needs.list", &json!({}), PATIENT);

    // Then - it asked the call and its input alone, and hears the answer's line as the engine wrote it
    assert_eq!(
        serving.join().expect("the engine served"),
        json!({ "call": "needs.list", "input": {} })
    );
    assert_eq!(
        heard,
        Heard::Line(String::from("{\"answer\":{\"needs\":null,\"counts\":[]}}"))
    );
}

#[test]
fn a_failure_ends_the_call_as_the_engine_wrote_it() {
    // Given - an engine that refuses the fix of a need another Mac read
    let (path, serving) = engine(
        "{\"failure\":{\"code\":\"findings.far\",\"type\":\"refused\",\"when\":\"w\",\"repair\":\"r\"}}\n",
        Duration::ZERO,
    );

    // When - the panel asks the fix by the need's id
    let heard = ask(&path, "needs.fix", &json!({ "id": "77b0d4aa" }), PATIENT);

    // Then - the id is all it sent, and the failure is handed on whole
    assert_eq!(
        serving.join().expect("the engine served"),
        json!({ "call": "needs.fix", "input": { "id": "77b0d4aa" } })
    );
    assert_eq!(heard.kind(), 0);
    assert!(heard.text().contains("findings.far"));
}

#[test]
fn nobody_at_the_socket_is_absent_never_lost() {
    // Given - a socket path nothing listens on
    let path = socket_path();

    // When - the panel asks the status
    let heard = ask(&path, "engine.status", &json!({}), PATIENT);

    // Then - nobody answers, and the panel is told so by its kind
    assert_eq!(heard.kind(), 1);
    assert!(heard.text().starts_with("no engine answers at "));
}

#[test]
fn a_call_closed_before_its_answer_is_lost() {
    // Given - an engine that writes a document of a watch and closes
    let (path, serving) = engine("{\"each\":{}}\n", Duration::ZERO);

    // When - the panel asks
    let heard = ask(&path, "needs.list", &json!({}), PATIENT);

    // Then - the call is lost, not answered
    serving.join().expect("the engine served");
    assert_eq!(
        heard,
        Heard::Lost(String::from(
            "the engine closed the call before it answered"
        ))
    );
}

#[test]
fn a_line_that_is_no_answer_is_lost() {
    // Given - an engine that answers in a frame of another wire
    let (path, serving) = engine("{\"v\":2,\"id\":\"x\",\"out\":{}}\n", Duration::ZERO);

    // When - the panel asks
    let heard = ask(&path, "engine.status", &json!({}), PATIENT);

    // Then - the line is never handed on as an answer
    serving.join().expect("the engine served");
    assert_eq!(heard.kind(), 2);
}

#[test]
fn an_engine_silent_past_the_patience_is_lost() {
    // Given - an engine that reads the call and says nothing
    let (path, serving) = engine("", Duration::from_millis(600));

    // When - the panel asks with a short patience
    let heard = ask(
        &path,
        "engine.status",
        &json!({}),
        Duration::from_millis(100),
    );

    // Then - the call is lost, and the menu bar is never left waiting
    serving.join().expect("the engine served");
    assert_eq!(heard.kind(), 2);
}

#[test]
fn only_the_calls_of_the_panel_are_asked() {
    // Given - the calls of the panel, a call that acts on a machine, and an input that is no object

    // When - each is judged before it leaves
    let listed: Vec<Option<String>> = ASKED.iter().map(|call| refusal(call, &json!({}))).collect();

    // Then - the listed ones pass, the others are refused unsent, even toward an engine that answers
    assert!(listed.iter().all(Option::is_none));
    assert!(refusal("machines.delete", &json!({ "name": "dev" })).is_some());
    assert!(refusal("needs.list", &json!("all")).is_some());
    let refused = answer(
        &Source::Engine(socket_path()),
        "machines.delete",
        &json!({}),
    );
    assert_eq!(
        refused,
        Heard::Lost(String::from(
            "machines.delete is no call the menu bar asks the engine"
        ))
    );
}

#[test]
fn the_socket_is_placed_by_an_absolute_home_alone() {
    // Given - an absolute home, a relative one, and none

    // When - the socket is placed under each
    let placed = socket(Some(OsString::from("/Users/owner")));

    // Then - only the absolute home places it, at the engine's own place
    assert_eq!(
        placed,
        Some(PathBuf::from(
            "/Users/owner/.local/state/spwn-next/engine.sock"
        ))
    );
    assert_eq!(socket(Some(OsString::from("owner"))), None);
    assert_eq!(socket(None), None);
}

#[test]
fn a_story_answers_by_the_call_and_its_machine_and_makes_nothing_up() {
    // Given - a story with a machine unfolded and one whose overview failed
    let raw = story("needs.unfolded").expect("the story is built in");

    // When - the panel asks it a machine's overview, another's, and a call it holds nothing for
    let dev = told(raw, "overview.read", &json!({ "machine": "dev" }));
    let web = told(raw, "overview.read", &json!({ "machine": "web" }));

    // Then - each answer is the story's own line, and a missing one is lost
    assert!(matches!(&dev, Heard::Line(line) if line.contains("Activity")));
    assert_eq!(
        web,
        Heard::Lost(String::from(
            "the story holds no answer to overview.read web"
        ))
    );
}

#[test]
fn a_story_tells_nobody_as_absent() {
    // Given - the story of an engine that is not open
    let raw = story("engine.absent").expect("the story is built in");

    // When - the panel asks it the status
    let heard = told(raw, "engine.status", &json!({}));

    // Then - nobody answers, as the engine's absence is told
    assert_eq!(heard.kind(), 1);
}

#[test]
fn every_story_of_the_suite_is_built_in() {
    // Given - the stories of the panel's suite, on disk
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/macos/menubar/stories");
    let on_disk = std::fs::read_dir(folder)
        .expect("the stories are on disk")
        .filter_map(Result::ok)
        .filter(|entry| entry.file_name().to_string_lossy().ends_with(".json"))
        .count();

    // When - the process's table of stories is read

    // Then - it holds each of them, and each holds what the engine answered
    assert_eq!(STORIES.len(), on_disk);
    assert!(STORIES
        .iter()
        .all(|(_, raw)| serde_json::from_str::<Value>(raw)
            .is_ok_and(|story| story.get("heard").is_some_and(Value::is_object))));
}

#[test]
fn a_launch_draws_a_story_by_its_words_and_the_engine_otherwise() {
    // Given - the words of a launch that names a story and opens the panel, one that names none, and one that names
    // a story the suite does not hold
    let words = |said: &[&str]| {
        said.iter()
            .map(|word| (*word).to_owned())
            .collect::<Vec<_>>()
    };
    let home = || Some(OsString::from("/Users/owner"));

    // When - each launch is read
    let storied = launch(
        &words(&["--menubar", "needs.unfolded", "--menubar-open"]),
        home(),
    );
    let plain = launch(&[], home());
    let unknown = launch(&words(&["--menubar", "nope"]), home());

    // Then - the story is drawn with its machines unfolded and the panel open; else the engine at its socket
    assert!(matches!(storied.source, Source::Story(_)));
    assert_eq!(storied.unfolded, vec!["dev", "build"]);
    assert!(storied.open);
    assert!(
        matches!(plain.source, Source::Engine(ref path) if path.ends_with(".local/state/spwn-next/engine.sock"))
    );
    assert!(!plain.open);
    assert!(matches!(unknown.source, Source::Nowhere(_)));
}
