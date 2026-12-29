use std::cell::RefCell;
use std::io::{BufRead, BufReader, Write};
use std::os::unix::net::UnixListener;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};

use super::quit::{quitting, quitting_within, unended, Quitted, QUIT_PATIENCE, UNSAID};
use super::{
    ask, plan, refusal, settled, unplanned, Heard, Word, ACTS, ASKED, FLEET_ACTS, HOLDS, LIFE, OPERATIONS, OWN, PLANNED, REACHED,
    STANDING, TERMS, TOLD, WINDOW_ACTS,
};
use crate::scratch::folder;

#[path = "marks.generated.rs"]
mod marks;
use marks::MARKS;

// value: what one call told, in order.
fn told(path: &std::path::Path, call: &str) -> (Vec<Heard>, String) {
    let heard = RefCell::new(Vec::new());
    ask(path, call, &json!({ "page": "machine/load" }), &Word::default(), &|line| {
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

// invariant: only the thirty reads of the gateway, the gestures of a machine and the acts the pages of the program
// declare are asked, each with an object for its input; a read carries no word, and a call no page offers never leaves.
#[test]
fn only_the_reads_of_the_gateway_and_the_acts_of_its_pages_are_asked() {
    let none = Word::default();
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };
    assert_eq!(refusal("navigation.read", &json!({}), &none), None);
    assert_eq!(refusal("engine.judge", &json!({ "mark": "sha256:9f2c" }), &none), None);
    assert_eq!(refusal("machines.stop", &json!({}), &yes), None);
    assert_eq!(refusal("machinefile.apply", &json!({ "seen": "6f5f" }), &yes), None);
    for act in WINDOW_ACTS {
        let bare = Word { confirmed: true, target: None, typed: None, seen: None };
        let mac = Word { target: Some(String::from("This Mac")), ..yes.clone() };
        let named = Word { confirmed: false, target: Some(String::from("x")), typed: Some(String::from("x")), seen: None };
        let shown = |word: &Word| Word { seen: mark(), ..word.clone() };
        let word = match act {
            "accounts.sign-out" => &shown(&mac),
            "storage.free" => &Word { typed: Some(String::from(".cache")), ..shown(&mac) },
            "machines.create" => &bare,
            "automations.remove" | "plugins.update" | "storage.move" => &shown(&named),
            _ => &mac,
        };
        assert_eq!(refusal(act, &fitting(act), word), None, "{act}");
    }
    assert_eq!(refusal("permissions.ask", &json!({}), &yes), Some(String::from("permissions.ask is no call this desktop asks the engine")));
    assert_eq!(refusal("navigation.read", &json!({}), &yes), Some(String::from("navigation.read is a read, and a read carries no word")));
    assert_eq!(refusal("extensions.get", &json!({}), &none), Some(String::from("extensions.get is no call this desktop asks the engine")));
    assert_eq!(refusal("machines.cleanup", &json!({}), &yes), Some(String::from("machines.cleanup is no call this desktop asks the engine")));
    assert_eq!(refusal("engine.status", &json!("all"), &none), Some(String::from("the input of engine.status is not an object")));
}

// invariant: what the process lets through is this list and nothing else: the thirty reads some code of the window
// asks, the three gestures of a machine, the three acts of the desktop's own, the operations' list, watch and cancel,
// invariant: the tell of the permissions, the twenty acts of the window, and the eleven acts the pages of the program
// declare that the window forms. A call added to any of the lists turns this red until it is named.
#[test]
fn the_process_lets_through_exactly_the_calls_it_names() {
    let mut through: Vec<&str> = ASKED
        .iter()
        .chain(LIFE.iter())
        .chain(OWN.iter())
        .chain(OPERATIONS.iter())
        .chain(TOLD.iter())
        .chain(FLEET_ACTS.iter())
        .chain(WINDOW_ACTS.iter())
        .copied()
        .collect();
    through.sort_unstable();
    assert_eq!(
        through,
        vec![
            "accounts.list",
            "accounts.sign-in",
            "accounts.sign-out",
            "activity.cause",
            "activity.show",
            "automations.list",
            "automations.remove",
            "awake.keep",
            "awake.off",
            "awake.show",
            "checks.list",
            "checks.run",
            "devices.forget",
            "devices.link",
            "devices.list",
            "devices.reach",
            "devices.show",
            "engine.judge",
            "engine.status",
            "extensions.list",
            "extensions.off",
            "extensions.on",
            "extensions.state",
            "extensions.unset",
            "facts.watch",
            "hypervisor.show",
            "images.delete",
            "images.list",
            "images.update",
            "journal.show",
            "library.list",
            "library.show",
            "machinefile.apply",
            "machinefile.covered",
            "machinefile.explain",
            "machinefile.follow",
            "machinefile.list",
            "machinefile.plan",
            "machinefile.preview",
            "machines.create",
            "machines.delete",
        "machines.edit",
            "machines.keep",
            "machines.list",
            "machines.restart",
            "machines.show",
            "machines.start",
            "machines.stop",
            "navigation.read",
            "needs.fix",
            "needs.list",
            "operations.cancel",
            "operations.list",
            "operations.watch",
            "permissions.list",
            "permissions.tell",
            "plugins.update",
            "ports.list",
            "ports.unshare",
            "rules.choose",
            "rules.disable",
            "rules.enable",
            "rules.list",
            "servers.disable",
            "servers.enable",
            "servers.list",
            "settings.levels",
            "settings.refresh",
            "settings.set",
            "settings.unset",
            "setup.init",
            "sources.update",
            "storage.free",
            "storage.move",
            "storage.show",
            "upkeep.set",
            "upkeep.show",
            "vault.list",
        ]
    );
}

// invariant: a plan is read of the acts named alone, whole and with no word; and the acts themselves leave only with the
// word of their own question: a yes on one machine, or the name of the job or of the plugin typed again.
#[test]
fn a_plan_is_read_with_no_word_and_its_act_leaves_with_its_own() {
    let none = Word::default();
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: mark() };
    let bare = Word { target: None, ..yes.clone() };
    let mac = Word { target: Some(String::from("This Mac")), ..yes.clone() };
    let cache = Word { typed: Some(String::from(".cache")), ..mac.clone() };
    let named = |name: &str| Word { confirmed: false, target: Some(String::from(name)), typed: Some(String::from(name)), seen: mark() };
    let planned = [
        ("accounts.sign-out", json!({ "machine": "dev", "service": "gh" })),
        ("automations.remove", json!({ "machine": "dev", "label": "com.example.sync" })),
        ("devices.forget", json!({ "device": "mini" })),
        ("devices.link", json!({ "name": "mini" })),
        ("extensions.off", json!({ "machine": "dev", "extension": "storage" })),
        ("extensions.on", json!({ "machine": "dev", "extension": "storage" })),
        ("extensions.unset", json!({ "machine": "dev", "extension": "storage" })),
        ("plugins.update", json!({ "machine": "dev", "plugin": "@spwn/node @spwn/git" })),
        ("ports.unshare", json!({ "machine": "dev", "port": "3000" })),
        ("servers.enable", json!({ "machine": "dev" })),
        ("storage.free", json!({ "machine": "dev" })),
        ("storage.move", json!({ "machine": "dev", "plugin": "npm" })),
    ];
    assert_eq!(planned.len(), PLANNED.len());
    for (call, input) in &planned {
        assert_eq!(unplanned(call, input, &none), None, "{call}");
        assert!(unplanned(call, input, &yes).is_some(), "{call}");
        assert!(unplanned(call, &json!({}), &none).is_some(), "{call}");
        assert!(refusal(call, input, &none).is_some(), "{call} with no word");
        let mut wide = input.clone();
        wide["all"] = json!("true");
        assert!(unplanned(call, &wide, &none).is_some(), "{call} for every machine");
        assert!(refusal(call, &wide, &bare).is_some(), "{call} for every machine");
    }
    for call in ["machines.delete", "storage.erase", "ports.share", "machinefile.apply"] {
        assert!(unplanned(call, &json!({ "machine": "dev" }), &none).is_some(), "{call}");
    }
    assert_eq!(refusal("accounts.sign-out", &json!({ "service": "gh" }), &yes), None);
    assert!(refusal("accounts.sign-out", &json!({ "service": "gh" }), &bare).is_some());
    assert_eq!(refusal("ports.unshare", &json!({ "port": "3000" }), &yes), None);
    assert_eq!(refusal("extensions.off", &json!({ "machine": "dev", "extension": "storage" }), &bare), None);
    assert!(refusal("extensions.off", &json!({ "extension": "storage" }), &bare).is_some());
    assert_eq!(refusal("automations.remove", &json!({ "machine": "dev" }), &named("com.example.sync")), None);
    assert!(refusal("automations.remove", &json!({ "machine": "dev" }), &yes).is_some());
    assert!(refusal("automations.remove", &json!({}), &named("com.example.sync")).is_some());
    assert_eq!(refusal("storage.move", &json!({ "machine": "dev" }), &named("npm")), None);
    assert!(refusal("storage.move", &json!({ "machine": "dev" }), &yes).is_some());
    assert_eq!(refusal("plugins.update", &json!({ "machine": "dev" }), &named("@spwn/node")), None);
    assert_eq!(refusal("plugins.update", &json!({ "machine": "This Mac" }), &named("@spwn/node")), None);
    assert!(refusal("plugins.update", &json!({ "machine": "dev" }), &yes).is_some(), "a plain yes names no app");
    assert!(refusal("plugins.update", &json!({}), &named("@spwn/node")).is_some(), "on no machine");
    assert!(refusal("plugins.update", &json!({ "machine": "dev", "plugin": "@spwn/git" }), &named("@spwn/node")).is_some(), "another app beside the one named");
    assert_eq!(refusal("storage.free", &json!({}), &yes), None);
    assert_eq!(refusal("storage.free", &json!({ "folder": ".cache" }), &cache), None);
    for (input, word) in [
        (json!({}), &mac),
        (json!({}), &cache),
        (json!({ "folder": ".cache" }), &yes),
        (json!({ "folder": ".cache" }), &mac),
        (json!({ "folder": ".cache" }), &Word { typed: Some(String::from("cache")), ..mac.clone() }),
        (json!({ "folder": "Documents" }), &Word { typed: Some(String::from("Documents")), ..mac.clone() }),
    ] {
        assert!(refusal("storage.free", &input, word).is_some(), "{input} {word:?}");
    }
    assert_eq!(unplanned("storage.free", &json!({ "machine": "This Mac", "folder": ".cache" }), &none), None);
    assert_eq!(unplanned("plugins.update", &json!({ "machine": "This Mac", "plugin": "@spwn/node" }), &none), None);
    assert!(unplanned("storage.free", &json!({ "machine": "This Mac" }), &none).is_some());
}

// invariant: what leaves for a plan says so on its line, and carries no word.
#[test]
fn a_plan_is_asked_on_its_line() {
    let path = folder("plan").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(stream).read_line(&mut line).unwrap();
        line
    });
    plan(&path, "storage.free", &json!({ "machine": "dev" }), &|_| true, &|_| ());
    let asked: Value = serde_json::from_str(&engine.join().unwrap()).unwrap();
    assert_eq!(asked, json!({ "call": "storage.free", "input": { "machine": "dev" }, "planned": true }));
}

// value: a mark as the engine writes one.
fn mark() -> Option<String> {
    Some(String::from("0123456789abcdef"))
}

// value: a mark with one byte more around it, or one of its own turned to a blank: none is a mark.
const PADDED: [&str; 6] = [
    " 0123456789abcdef",
    "0123456789abcdef ",
    "0123456789abcdef\n",
    "\n0123456789abcdef",
    "0123456789abcde\n",
    " 123456789abcdef",
];

// value: the marks the engine itself made for an act.
fn made(call: &str) -> impl Iterator<Item = &'static str> + '_ {
    MARKS.iter().filter(move |(act, _)| *act == call).map(|(_, mark)| *mark)
}

// invariant: an act whose question showed a plan leaves only with the mark of that plan, whole, and its plan with none.
#[test]
fn an_act_held_by_its_plan_leaves_only_with_its_mark() {
    let on = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: mark() };
    let bare = Word { target: None, ..on.clone() };
    let named = |name: &str| Word { confirmed: false, target: Some(String::from(name)), typed: Some(String::from(name)), seen: mark() };
    let acts = [
        ("accounts.sign-out", json!({ "service": "gh" }), on.clone()),
        ("automations.remove", json!({ "machine": "dev" }), named("com.example.sync")),
        ("devices.forget", json!({}), named("mini")),
        ("devices.link", json!({ "name": "mini" }), bare.clone()),
        ("extensions.off", json!({ "machine": "dev", "extension": "storage" }), bare.clone()),
        ("extensions.on", json!({ "machine": "dev", "extension": "storage" }), bare.clone()),
        ("extensions.unset", json!({ "machine": "dev", "extension": "storage" }), bare),
        ("plugins.update", json!({ "machine": "dev" }), named("@spwn/node @spwn/git")),
        ("ports.unshare", json!({ "port": "3000" }), on.clone()),
        ("servers.enable", json!({}), named("dev")),
        ("storage.free", json!({}), on),
        ("storage.move", json!({ "machine": "dev" }), named("npm")),
    ];
    assert_eq!(acts.len(), PLANNED.len());
    for (call, input, word) in &acts {
        assert_eq!(made(call).count(), 1, "{call}");
        for seen in made(call) {
            let shown = Word { seen: Some(String::from(seen)), ..word.clone() };
            assert_eq!(refusal(call, input, &shown), None, "{call} {seen}");
        }
        for seen in [None, Some(""), Some("0123"), Some("doubt:0123456789abcdef"), Some("0123456789ABCDEF")].into_iter().chain(PADDED.map(Some)) {
            let other = Word { seen: seen.map(String::from), ..word.clone() };
            assert!(refusal(call, input, &other).is_some(), "{call} {seen:?}");
        }
        assert_eq!(unplanned(call, input, &Word { seen: mark(), ..Word::default() }), Some(format!("the plan of {call} carries no word")), "{call}");
    }
}

// invariant: an act on one machine may leave with the mark that machine had, whole, and with no other; on This Mac or on
// invariant: every machine it leaves with none.
#[test]
fn an_act_on_a_machine_leaves_with_the_mark_of_that_machine_alone() {
    let on = |target: Option<&str>, seen: Option<&str>| Word {
        confirmed: true,
        target: target.map(String::from),
        typed: None,
        seen: seen.map(String::from),
    };
    let whole = made("rules.choose").next().map(String::from);
    for call in STANDING {
        assert_eq!(made(call).count(), 1, "{call}");
        let mut input = fitting(call);
        let chosen = call == "rules.choose";
        if chosen {
            input["machine"] = json!("dev");
        }
        let place = (!chosen).then_some("dev");
        assert_eq!(refusal(call, &input, &on(place, None)), None, "{call}");
        for seen in made(call) {
            assert_eq!(refusal(call, &input, &on(place, Some(seen))), None, "{call} {seen}");
        }
        for seen in ["", "0123", "doubt:0123456789abcdef", "0123456789ABCDEF"].into_iter().chain(PADDED) {
            assert!(refusal(call, &input, &on(place, Some(seen))).is_some(), "{call} {seen:?}");
        }
        if chosen {
            input["machine"] = json!("This Mac");
        }
        assert!(refusal(call, &input, &on((!chosen).then_some("This Mac"), whole.as_deref())).is_some(), "{call} on This Mac");
        assert!(refusal(call, &input, &Word { confirmed: false, ..on(place, whole.as_deref()) }).is_some(), "{call} with no yes");
    }
    assert!(refusal("machines.stop", &json!({}), &on(Some("dev"), whole.as_deref())).is_some());
}

// invariant: the folder typed to empty the cache of This Mac is held here, and the engine is told the yes and the mark.
#[test]
fn a_free_of_this_mac_tells_the_engine_its_yes_and_its_mark() {
    let path = folder("free").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(stream).read_line(&mut line).unwrap();
        line
    });
    let word = Word { confirmed: true, target: Some(String::from("This Mac")), typed: Some(String::from(".cache")), seen: mark() };
    ask(&path, "storage.free", &json!({ "folder": ".cache" }), &word, &|_| true, &|_| ());
    let asked: Value = serde_json::from_str(&engine.join().unwrap()).unwrap();
    assert_eq!(asked, json!({ "call": "storage.free", "input": { "folder": ".cache" }, "target": "This Mac", "confirmed": true, "seen": "0123456789abcdef" }));
}

// invariant: the acts the pages of the program declare leave only where the window forms them, and only while the
// program still declares them: every other generated act is refused, whatever word it carries.
#[test]
fn of_the_acts_the_program_declares_only_those_the_window_forms_leave() {
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: Some(String::from("dev")), seen: None };
    for act in WINDOW_ACTS {
        assert!(ACTS.contains(&act), "{act} is no act the program declares");
    }
    for act in ACTS.iter().filter(|act| !WINDOW_ACTS.contains(act)) {
        assert_eq!(refusal(act, &json!({}), &yes), Some(format!("{act} is no call this desktop asks the engine")));
    }
}

// invariant: a call of the engine the window never asks is refused, whatever word it carries: the machines alone, one
// operation, the pages, a plan of an install and the settings.
#[test]
fn the_calls_the_window_never_asks_never_leave() {
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: Some(String::from("dev")), seen: None };
    for call in [
        "machines.watch",
        "operations.follow",
        "pages.list",
        "pages.read",
        "plugins.plan",
        "settings.show",
    ] {
        assert_eq!(refusal(call, &json!({}), &Word::default()), Some(format!("{call} is no call this desktop asks the engine")));
        assert_eq!(refusal(call, &json!({}), &yes), Some(format!("{call} is no call this desktop asks the engine")));
    }
}

// invariant: the images are listed as a read, with no word; an image fetched and this Mac named are acts, each carrying
// the word the owner gave, for the engine to judge.
#[test]
fn the_images_are_read_and_fetched_and_this_mac_named_as_acts() {
    let none = Word::default();
    let deleted = Word { confirmed: false, target: Some(String::from("ubuntu-24.04")), typed: Some(String::from("ubuntu-24.04")), seen: None };
    assert_eq!(refusal("images.list", &json!({}), &none), None);
    assert_eq!(
        refusal("images.list", &json!({}), &deleted),
        Some(String::from("images.list is a read, and a read carries no word"))
    );
    assert_eq!(refusal("images.update", &json!({ "image": "ubuntu-24.04" }), &none), None);
    assert_eq!(refusal("images.delete", &json!({}), &deleted), None);
    assert_eq!(refusal("images.delete", &json!({ "image": "ubuntu-24.04" }), &deleted), None);
    let yes = Word { confirmed: true, target: Some(String::from("ubuntu-24.04")), typed: None, seen: None };
    for (input, word) in [(json!({}), &none), (json!({}), &yes), (json!({ "image": "macos" }), &deleted)] {
        assert_eq!(refusal("images.delete", &input, word), Some(String::from("images.delete requires the matching approval")));
    }
    assert_eq!(refusal("setup.init", &json!({ "name": "mac-mini" }), &none), None);
    assert_eq!(refusal("images.build", &json!({}), &none), Some(String::from("images.build is no call this desktop asks the engine")));
}

// invariant: there is no act that sets an account up for machines: `setup.own`
// is refused as no call; the machines are read, never with a word, and the acts that wake, unlock or read the logs of
// one stay refused.
#[test]
fn no_account_is_set_up_and_the_machines_are_read_with_no_word() {
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };
    assert_eq!(
        refusal("setup.own", &json!({}), &yes),
        Some(String::from("setup.own is no call this desktop asks the engine"))
    );
    assert_eq!(refusal("machines.list", &json!({}), &Word::default()), None);
    assert_eq!(
        refusal("machines.wake", &json!({}), &Word::default()),
        Some(String::from("machines.wake is no call this desktop asks the engine"))
    );
}

// invariant: a terminal and a command on a machine are reached through the bundle's command line alone: neither is
// ever asked through the socket, whatever word it carries.
#[test]
fn a_terminal_and_a_command_never_go_through_the_socket() {
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };
    assert_eq!(REACHED, ["machines.exec", "machines.ssh"]);
    for call in REACHED {
        assert_eq!(refusal(call, &json!({ "machine": "dev" }), &Word::default()), Some(format!("{call} is no call this desktop asks the engine")));
        assert_eq!(refusal(call, &json!({ "machine": "dev" }), &yes), Some(format!("{call} is no call this desktop asks the engine")));
    }
}

#[test]
fn creation_refuses_a_typed_name_alone() {
    let typed = Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None };
    assert_eq!(refusal("machines.create", &json!({ "name": "dev" }), &typed), Some(String::from("machines.create requires confirmation")));
}

#[test]
fn creation_refuses_even_a_confirmed_target() {
    let aimed = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };
    assert_eq!(refusal("machines.create", &json!({ "name": "dev" }), &aimed), Some(String::from("machines.create takes no target")));
}

// invariant: creation needs explicit local confirmation. Pairing stays closed.
#[test]
fn creation_needs_a_word_and_pairing_never_leaves() {
    let input = json!({ "name": "dev", "image": "ubuntu-24.04" });
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };
    assert_eq!(refusal("machines.create", &input, &yes), None);
    assert!(refusal("machines.create", &input, &Word { typed: Some("dev".into()), ..yes.clone() }).is_some());
    assert_eq!(refusal("machines.create", &input, &Word::default()), Some(String::from("machines.create requires confirmation")));
    let typed = Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None };
    assert_eq!(refusal("devices.pair", &json!({ "name": "dev" }), &typed), Some(String::from("devices.pair is no call this desktop asks the engine")));
}

// invariant: a creation leaves with what its sheet showed and nothing more.
#[test]
fn a_creation_carries_only_what_its_sheet_showed() {
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };
    let press = "0123456789abcdef0123456789abcdef";
    let leaves = |input: Value| refusal("machines.create", &input, &yes).is_none();
    assert!(leaves(json!({ "name": "dev", "from": "@spwn/web", "image": "ubuntu", "cpus": "2", "memory": "4G", "disk": "64G" })));
    assert!(leaves(json!({ "name": "dev", "from": "@spwn/web", "memory": "8G", "preview": "sha256:1", "press": press })));
    for input in [
        json!({ "name": "dev" }),
        json!({ "image": "ubuntu" }),
        json!({ "name": "dev", "from": "/etc/web.yaml" }),
        json!({ "name": "dev", "image": "ubuntu", "mount": "/Users" }),
        json!({ "name": "dev", "image": "ubuntu", "network": "host" }),
        json!({ "name": "dev", "image": "ubuntu", "cpus": 2 }),
        json!({ "name": "dev", "from": "@spwn/web", "preview": "sha256:1" }),
        json!({ "name": "dev", "from": "@spwn/web", "press": press }),
        json!({ "name": "dev", "from": "@spwn/web", "preview": "sha256:1", "press": "again" }),
        json!({ "name": "dev", "from": "@spwn/web", "image": "ubuntu", "preview": "sha256:1", "press": press }),
    ] {
        assert!(!leaves(input.clone()), "{input}");
    }
}

// invariant: a comparison names one machine, one preview and the word of one press.
#[test]
fn a_comparison_names_one_press_alone() {
    let ask = |input: Value| refusal("machinefile.covered", &input, &Word::default()).is_none();
    let press = "0123456789abcdef0123456789abcdef";
    assert!(ask(json!({ "machine": "dev", "preview": "sha256:1", "press": press })));
    assert!(!ask(json!({ "machine": "dev", "preview": "sha256:1" })));
    assert!(!ask(json!({ "machine": "dev", "preview": "sha256:1", "press": press, "device": "mini" })));
}

// invariant: the hypervisor the window's Settings and Guide draw is asked as a read: with no word, never with one.
#[test]
fn the_hypervisor_is_asked_as_a_read() {
    let none = Word::default();
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };
    assert_eq!(refusal("hypervisor.show", &json!({}), &none), None);
    assert_eq!(refusal("hypervisor.show", &json!({}), &yes), Some(String::from("hypervisor.show is a read, and a read carries no word")));
}

// invariant: the window tells the engine what it read of the permissions macOS says only to it, by
// `permissions.tell`, which carries no word: a tell with one never leaves.
#[test]
fn the_window_tells_the_engine_its_permissions_and_a_tell_carries_no_word() {
    let none = Word::default();
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };
    let input = json!({ "login": "granted", "notifications": "not-asked", "touch-id": "missing" });
    assert_eq!(TOLD, ["permissions.tell"]);
    assert_eq!(refusal("permissions.tell", &input, &none), None);
    assert_eq!(refusal("permissions.tell", &input, &yes), Some(String::from("permissions.tell carries no word")));
}

// invariant: the window follows the operations by three calls and no other: the list and the
// watch are reads, which carry no word; the cancel is an act, which carries the owner's yes.
#[test]
fn the_operations_are_followed_by_reads_and_cancelled_by_a_yes() {
    let none = Word::default();
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };
    assert_eq!(OPERATIONS, ["operations.list", "operations.watch", "operations.cancel"]);
    for read in ["operations.list", "operations.watch"] {
        assert_eq!(refusal(read, &json!({}), &none), None);
        assert_eq!(refusal(read, &json!({}), &yes), Some(format!("{read} is a read, and a read carries no word")));
    }
    assert_eq!(refusal("operations.cancel", &json!({ "id": "0f" }), &yes), None);
    assert_eq!(
        refusal("operations.purge", &json!({}), &yes),
        Some(String::from("operations.purge is no call this desktop asks the engine"))
    );
}

// invariant: a quit names, from the engine's own list, every operation that has not ended, and none of a line that is
// no list of them.
#[test]
fn a_quit_names_the_operations_that_run_from_the_engines_list() {
    let line = r#"{"answer":{"operations":[{"label":"Fetching ubuntu","state":"running"},{"label":"Making web","state":"queued"},{"label":"Making dev","state":"done"},{"label":"Cancelling lab","state":"cancelling"}]}}"#;
    assert_eq!(unended(line), vec!["Fetching ubuntu", "Making web", "Cancelling lab"]);
    assert_eq!(unended(r#"{"failure":{"code":"engine.closing","when":"closing"}}"#), Vec::<String>::new());
    assert_eq!(unended("not json"), Vec::<String>::new());
}

// invariant: what runs is asked of the engine on its socket as the window asks it: an engine that is not there is
// quit, one that names what runs asks the owner, naming it.
#[test]
fn what_runs_is_asked_of_the_engine_and_none_when_it_is_absent() {
    let path = folder("running").join("engine.sock");
    assert_eq!(quitting(&path), Quitted::Quit);
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"answer\":{\"operations\":[{\"label\":\"Making web\",\"state\":\"running\"}]}}\n").unwrap();
        asked
    });
    assert_eq!(quitting(&path), Quitted::Ask(vec![String::from("Making web")]));
    assert_eq!(engine.join().unwrap(), "{\"call\":\"operations.list\",\"input\":{}}\n");
}

// value: an engine at `path` that takes each call in turn: it reads its one line, then answers it what `answers` holds
// for it, in order, or, for `None`, says nothing until the asker hangs up. It hands back the lines it was asked.
fn engine_answering(path: &std::path::Path, answers: Vec<Option<&'static str>>) -> thread::JoinHandle<Vec<String>> {
    let listener = UnixListener::bind(path).unwrap();
    thread::spawn(move || {
        let mut asked = Vec::new();
        for answer in answers {
            let (mut stream, _) = listener.accept().unwrap();
            let mut line = String::new();
            BufReader::new(stream.try_clone().unwrap()).read_line(&mut line).unwrap();
            asked.push(line);
            match answer {
                Some(said) => stream.write_all(said.as_bytes()).unwrap(),
                None => {
                    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
                    let _ = BufReader::new(stream).read_line(&mut String::new());
                }
            }
        }
        asked
    })
}

// value: what a quit decides within `patience`, heard within 3 s, or `None` when it held longer.
fn quit_within(path: &std::path::Path, patience: Duration) -> Option<Quitted> {
    let (said, heard) = mpsc::channel();
    let asking = path.to_path_buf();
    thread::spawn(move || {
        let _ = said.send(quitting_within(&asking, patience));
    });
    heard.recv_timeout(Duration::from_secs(3)).ok()
}

// value: the engine's word that a quit is not confirmed, naming the operations it would cancel, as asksFirst says it.
const NEEDED_NAMING: &str = "{\"failure\":{\"code\":\"confirmation.needed\",\"says\":\"Spwn closes; cancel the operations that run now, each told it was interrupted: Making web, images.update of macos\"}}\n";

// value: the same word when nothing runs.
const NEEDED: &str = "{\"failure\":{\"code\":\"confirmation.needed\",\"says\":\"Spwn closes, and what it shares from this Mac ends with it\"}}\n";

// invariant: an engine that takes the quit's question and never answers holds the quit no longer than
// its patience; past it, the quit is never confirmed against what the engine runs unnamed: the
// engine is asked `engine.quit` with no word, and an engine silent to both asks the owner in the window.
#[test]
fn an_engine_that_never_answers_holds_a_quit_no_longer_than_its_patience() {
    let path = folder("silent").join("engine.sock");
    let engine = engine_answering(&path, vec![None, None]);
    let decided = quit_within(&path, Duration::from_millis(200));
    assert_eq!(decided, Some(Quitted::Ask(vec![String::from(UNSAID)])));
    assert_eq!(QUIT_PATIENCE, Duration::from_secs(2));
    assert_eq!(
        engine.join().unwrap(),
        vec!["{\"call\":\"operations.list\",\"input\":{}}\n", "{\"call\":\"engine.quit\",\"input\":{}}\n"]
    );
}

// invariant: an engine slow to list what runs, which then refuses the unconfirmed quit naming
// what it would cancel, asks the owner in the window, naming each operation; one that names none is quit.
#[test]
fn a_slow_engine_is_asked_to_quit_unconfirmed_and_what_it_names_is_asked_in_the_window() {
    let naming = folder("slow-naming").join("engine.sock");
    let engine = engine_answering(&naming, vec![None, Some(NEEDED_NAMING)]);
    assert_eq!(
        quit_within(&naming, Duration::from_millis(200)),
        Some(Quitted::Ask(vec![String::from("Making web"), String::from("images.update of macos")]))
    );
    assert_eq!(engine.join().unwrap()[1], "{\"call\":\"engine.quit\",\"input\":{}}\n");
    let idle = folder("slow-idle").join("engine.sock");
    let engine = engine_answering(&idle, vec![None, Some(NEEDED)]);
    assert_eq!(quit_within(&idle, Duration::from_millis(200)), Some(Quitted::Quit));
    engine.join().unwrap();
}

// invariant: a call that acts writes its target, its yes and the name typed on its one line, for the engine to judge.
#[test]
fn an_act_carries_its_word_to_the_engine() {
    let path = folder("word").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"failure\":{\"code\":\"machine.refused\",\"when\":\"this machine cannot be acted on\"}}\n").unwrap();
        asked
    });
    let word = Word { confirmed: false, target: Some(String::from("lab")), typed: Some(String::from("lab")), seen: None };
    let word = Word { seen: Some(String::from("doubt:0123456789abcdef")), ..word };
    ask(&path, "machines.delete", &json!({}), &word, &|_| true, &|_| ());
    assert_eq!(engine.join().unwrap(), "{\"call\":\"machines.delete\",\"input\":{},\"seen\":\"doubt:0123456789abcdef\",\"target\":\"lab\",\"typed\":\"lab\"}\n");
}

// value: the reads of the fleet the window asks, each of which carries no word.
const FLEET_READS: [&str; 18] = [
    "checks.list",
    "checks.run",
    "devices.reach",
    "journal.show",
    "rules.list",
    "settings.levels",
    "upkeep.show",

    "machines.show",
    "machines.list",
    "facts.watch",
    "needs.list",
    "devices.list",
    "devices.show",
    "library.list",
    "library.show",
    "machinefile.list",
    "extensions.list",
    "permissions.list",
];

// invariant: each read of the fleet the window asks is let through with no word and an object for its input.
#[test]
fn each_read_of_the_fleet_is_asked_with_no_word() {
    for call in FLEET_READS {
        assert!(ASKED.contains(&call), "{call} is not asked");
        assert_eq!(refusal(call, &json!({}), &Word::default()), None, "{call}");
    }
}

// invariant: a read of the fleet never leaves with a word, whichever of the three the word carries, and never with an
// input that is not an object; none of them is an act of the process.
#[test]
fn a_read_of_the_fleet_with_a_word_is_refused_and_none_is_an_act() {
    let words = [
        Word { confirmed: true, target: None, typed: None, seen: None },
        Word { confirmed: false, target: Some(String::from("dev")), typed: None, seen: None },
        Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None },
    ];
    for call in FLEET_READS {
        for word in &words {
            assert_eq!(refusal(call, &json!({}), word), Some(format!("{call} is a read, and a read carries no word")), "{call}");
        }
        assert_eq!(refusal(call, &json!("all"), &Word::default()), Some(format!("the input of {call} is not an object")), "{call}");
        assert!(!ACTS.contains(&call) && !LIFE.contains(&call) && !OWN.contains(&call), "{call}");
    }
}

// invariant: the acts of the window the process lets through beside its older lists are these twenty and no
// other, each one a call of the engine a confirmation of that window ends with.
#[test]
fn the_acts_of_the_window_are_explicit() {
    assert_eq!(
        FLEET_ACTS.as_slice(),
        ["extensions.off", "extensions.on", "extensions.unset", "ports.unshare", "devices.link", "rules.choose", "rules.disable", "rules.enable", "settings.refresh", "upkeep.set", "devices.forget", "machinefile.follow", "machines.edit", "machines.keep", "machines.restart", "servers.disable", "servers.enable", "settings.set", "settings.unset", "sources.update"]
    );
}

// value: the input the window sends with each act.
fn fitting(act: &str) -> Value {
    match act {
        "accounts.sign-in" | "accounts.sign-out" => json!({ "service": "github" }),
        "automations.remove" | "plugins.update" | "storage.move" => json!({ "machine": "dev" }),
        "extensions.off" | "extensions.on" | "extensions.unset" => json!({ "extension": "storage", "machine": "dev" }),
        "ports.unshare" => json!({ "port": "3000" }),
        "storage.free" => json!({ "folder": ".cache" }),
        "awake.keep" => json!({ "for": "4h" }),
        "machinefile.apply" => json!({ "seen": "6f5f" }),
        "machinefile.follow" => json!({ "machinefile": "webdev" }),
        "needs.fix" | "operations.cancel" => json!({ "id": "0f" }),
        "rules.choose" => json!({ "rule": "security", "machine": "This Mac", "choice": "on" }),
        "rules.disable" | "rules.enable" => json!({ "rule": "disk" }),
        "settings.refresh" | "settings.unset" => json!({ "name": "timezone" }),
        "settings.set" => json!({ "name": "timezone", "value": "off" }),
        "upkeep.set" => json!({ "at": "03:00" }),
        "devices.link" | "machines.edit" | "sources.update" => json!({ "name": "dev" }),
        "machines.create" => json!({ "name": "dev", "image": "ubuntu" }),
        "servers.disable" => json!({ "by-file": "true" }),
        _ => json!({}),
    }
}

// invariant: the update of an image nothing proves leaves with its name typed and the mark of its doubt, the deletion of one
// as well, and neither takes another argument.
#[test]
fn a_doubtful_image_is_answered_by_its_name_and_its_mark() {
    let typed = Word { confirmed: false, target: Some(String::from("macos")), typed: Some(String::from("macos")), seen: Some(String::from("doubt:0123456789abcdef")) };
    for call in ["images.update", "images.delete"] {
        assert_eq!(made(call).count(), 1, "{call}");
        for seen in made(call) {
            assert_eq!(refusal(call, &json!({ "image": "macos" }), &Word { seen: Some(String::from(seen)), ..typed.clone() }), None, "{call} {seen}");
        }
        assert_eq!(refusal(call, &json!({ "image": "macos" }), &typed), None, "{call}");
        assert!(refusal(call, &json!({ "image": "dev" }), &typed).is_some(), "{call}");
        assert!(refusal(call, &json!({ "image": "macos", "unproved": "macos" }), &typed).is_some(), "{call}");
        assert!(refusal(call, &json!({ "image": "macos" }), &Word { typed: None, ..typed.clone() }).is_some(), "{call}");
    }
    assert!(refusal("images.update", &json!({ "image": "macos" }), &Word { seen: None, ..typed }).is_some());
}

// invariant: every act has its row, and no act takes a key outside it, whatever word comes with it: a keep-awake never
// asks for the lid or the battery, and a server never brings a check the question did not say.
#[test]
fn each_act_takes_the_arguments_of_its_question_alone() {
    let yes = Word { confirmed: true, target: Some(String::from("This Mac")), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::from("This Mac")), seen: None };
    let words = [Word::default(), Word { target: None, ..yes.clone() }, yes.clone(), typed.clone()];
    for act in LIFE.into_iter().chain(OWN).chain(FLEET_ACTS).chain(WINDOW_ACTS).chain(["checks.run", "devices.reach", "operations.cancel"]) {
        assert!(HOLDS.iter().any(|(name, _)| *name == act), "{act} has no row");
        for (key, value) in [("lid", json!("true")), ("battery", json!("true")), ("check", json!("http://a.example")), ("other", json!("x"))] {
            let mut input = fitting(act);
            input[key] = value;
            for word in &words {
                assert!(refusal(act, &input, word).is_some(), "{act} {key} {word:?}");
            }
        }
    }
    for term in TERMS {
        assert_eq!(refusal("awake.keep", &json!({ "for": term }), &yes), None, "{term}");
    }
    for input in [json!({}), json!({ "for": "23h" }), json!({ "for": "until 7:00" }), json!({ "for": 4 }), json!({ "for": ["4h"] })] {
        assert!(refusal("awake.keep", &input, &yes).is_some(), "{input}");
    }
    let guest = Word { target: Some(String::from("dev")), ..yes.clone() };
    assert!(refusal("awake.keep", &json!({ "for": "4h" }), &guest).is_some());
    assert!(refusal("awake.off", &json!({}), &guest).is_some());
    assert_eq!(refusal("servers.enable", &json!({ "machine": "This Mac" }), &Word { seen: mark(), ..typed.clone() }), None);
    assert!(refusal("settings.set", &json!({ "name": "a", "value": "b", "machine": "dev" }), &yes).is_some());
    assert!(refusal("machinefile.apply", &json!({ "seen": "6f5f", "machine": "dev" }), &yes).is_some());
}

// invariant: the name shown, typed letter for letter, stands for the id the act is made on; any other text, and a name
// shown for no target, never leaves.
#[test]
fn the_name_shown_typed_exactly_stands_for_the_id() {
    let text = |said: &str| Some(String::from(said));
    assert_eq!(settled(text("Mac Mini"), Some("Mac Mini"), Some("This Mac")), Ok(text("This Mac")));
    for typed in [text("mac mini"), text("This Mac"), text(" Mac Mini"), text(""), None] {
        assert!(settled(typed.clone(), Some("Mac Mini"), Some("This Mac")).is_err(), "{typed:?}");
    }
    assert!(settled(text("Mac Mini"), Some("Mac Mini"), None).is_err());
    assert!(settled(text(" "), Some(" "), Some("This Mac")).is_err());
    assert_eq!(settled(text("dev"), None, Some("dev")), Ok(text("dev")));
    assert_eq!(settled(None, None, Some("dev")), Ok(None));
    let word = |typed| Word { confirmed: false, target: Some(String::from("This Mac")), typed, seen: mark() };
    let sent = settled(text("Mac Mini"), Some("Mac Mini"), Some("This Mac")).unwrap();
    assert_eq!(refusal("servers.enable", &json!({}), &word(sent)), None);
    assert!(refusal("servers.enable", &json!({}), &word(text("Mac Mini"))).is_some());
}

// invariant: wordless acts refuse every word and the rest require a yes or a nonblank name.
#[test]
fn window_acts_enforce_their_word() {
    let yes = Word { confirmed: true, target: Some(String::from("This Mac")), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::from("This Mac")), seen: None };
    let aimed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: None, seen: None };
    let unnamed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::new()), seen: None };
    let blank = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::from(" \t")), seen: None };
    let mixed = Word { confirmed: true, ..typed.clone() };
    let wrong = Word { typed: Some(String::from("other")), ..typed.clone() };
    let missing = Word { target: None, ..typed.clone() };
    let none = Word::default();
    for act in FLEET_ACTS.into_iter().chain(WINDOW_ACTS).chain(["machines.delete", "machines.stop", "operations.cancel"]) {
        let input = fitting(act);
        let shown = |word: &Word| Word { seen: mark().filter(|_| PLANNED.iter().any(|(name, _)| *name == act)), ..word.clone() };
        let cache = (act == "storage.free").then(|| String::from(".cache"));
        let wordless = matches!(act, "rules.enable" | "upkeep.set");
        let named = matches!(act, "automations.remove" | "devices.forget" | "machines.delete" | "plugins.update" | "servers.enable" | "storage.move");
        let untargeted = matches!(act, "extensions.off" | "extensions.on" | "extensions.unset" | "machines.create");
        assert_eq!(refusal(act, &input, &none).is_none(), wordless, "{act}");
        assert_eq!(refusal(act, &input, &Word { typed: cache, ..shown(&yes) }).is_none(), !wordless && !named && !untargeted, "{act}");
        assert_eq!(refusal(act, &input, &shown(&typed)).is_none(), named, "{act}");
        for word in [&mixed, &aimed, &wrong, &missing, &unnamed, &blank] {
            assert!(refusal(act, &input, &shown(word)).is_some(), "{act} {word:?}");
        }
        assert_eq!(refusal(act, &json!("dev"), &yes), Some(format!("the input of {act} is not an object")));
    }
    assert!(refusal("devices.forget", &json!({"device":"other"}), &typed).is_some());
    assert!(refusal("servers.enable", &json!({"machine":"other"}), &Word { seen: mark(), ..typed }).is_some());
    let filed = json!({"by-file":"true"});
    assert_eq!(refusal("servers.disable", &filed, &yes), None);
    assert!(refusal("servers.disable", &filed, &Word { target: None, ..yes.clone() }).is_some());
    for input in [json!({}), json!({"by-file":"false"}), json!({"by-file":"true","machine":"other"})] {
        assert!(refusal("servers.disable", &input, &yes).is_some(), "{input}");
    }
}

// invariant: a link with no word is no act, and one that names no device has no plan.
#[test]
fn a_link_leaves_as_its_plan_or_with_its_yes() {
    let none = Word::default();
    for input in [json!({}), json!({ "name": " " }), json!({ "name": "mini" })] {
        assert!(refusal("devices.link", &input, &none).is_some(), "{input}");
    }
    for input in [json!({}), json!({ "name": " " }), json!({ "name": "mini", "host": "other.example" })] {
        assert!(unplanned("devices.link", &input, &none).is_some(), "{input}");
    }
}

#[test]
fn automatic_deletion_requires_only_an_explicit_local_yes() {
    let act = "rules.enable";
    let yes = Word { confirmed: true, ..Word::default() };
    for rule in ["images", "old-benches"] {
        let input = json!({ "rule": rule });
        assert_eq!(refusal(act, &input, &yes), None);
        for word in [
            Word::default(),
            Word { target: Some("dev".into()), ..yes.clone() },
            Word { typed: Some(rule.into()), ..yes.clone() },
            Word { typed: Some(rule.into()), ..Word::default() },
        ] {
            assert!(refusal(act, &input, &word).is_some(), "{rule} {word:?}");
        }
    }
    for rule in ["difference", "security", "disk", "accounts", "unknown"] {
        let input = json!({ "rule": rule });
        assert_eq!(refusal(act, &input, &Word::default()), None);
        assert!(refusal(act, &input, &yes).is_some(), "{rule}");
    }
}

#[test]
fn keep_requires_its_exact_word() {
    let yes = Word { confirmed: true, target: Some("dev".into()), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };
    let act = "machines.keep";
    assert!(FLEET_ACTS.contains(&act));
    assert_eq!(refusal(act, &json!({}), &yes), None);
    assert!(refusal(act, &json!({}), &typed).is_some());
    assert!(refusal(act, &json!({"machine":"other"}), &yes).is_some());
    assert!(refusal(act, &json!({}), &Word { target: None, ..yes.clone() }).is_some());
    assert!(refusal(act, &json!({}), &Word { target: Some(" ".into()), ..yes.clone() }).is_some());
}

// invariant: the window gives a machine a name and nothing else: no size leaves it, and no word but a yes on one machine.
#[test]
fn an_edit_carries_a_name_alone() {
    let yes = Word { confirmed: true, target: Some("dev".into()), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };
    let act = "machines.edit";
    let named = json!({"name":"Kitchen"});
    assert_eq!(refusal(act, &named, &yes), None);
    for input in [json!({}), json!({"name":" "}), json!({"name":"Kitchen","cpus":"4"}), json!({"name":"Kitchen","disk":"90G"}), json!({"name":"Kitchen","machine":"other"})] {
        assert!(refusal(act, &input, &yes).is_some(), "{input}");
    }
    for word in [Word::default(), typed, Word { target: None, ..yes.clone() }, Word { target: Some(" ".into()), ..yes.clone() }] {
        assert!(refusal(act, &named, &word).is_some(), "{word:?}");
    }
}

#[test]
fn rebuild_cannot_reach_the_engine_even_with_a_matching_typed_target() {
    let act = "machines.rebuild";
    let yes = Word { confirmed: true, target: Some("dev".into()), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };
    for word in [&Word::default(), &yes, &typed] {
        for input in [json!({}), json!({"machine":"dev"}), json!({"name":"dev"})] {
            assert_eq!(refusal(act, &input, word).as_deref(), Some("Not available yet."));
        }
    }
    assert!(!FLEET_ACTS.contains(&act));
}

#[test]
fn removal_is_previewed_without_a_word_and_approved_by_matching_name_only() {
    let act = "machinefile.apply";
    let none = Word::default();
    let preview = json!({"remove":"true","machine":"dev"});
    let apply = json!({"remove":"true","seen":"1234567890abcdef"});
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };
    assert_eq!(refusal(act, &preview, &none), None);
    assert_eq!(refusal(act, &apply, &typed), None);
    assert!(refusal(act, &preview, &typed).is_some());
    assert!(refusal(act, &json!({"remove":"true","seen":""}), &typed).is_some());
    assert!(refusal(act, &json!({"remove":"true","machine":"other","seen":"123"}), &typed).is_some());
    for word in [
        Word::default(),
        Word { confirmed: true, ..Word::default() },
        Word { confirmed: true, ..typed.clone() },
        Word { typed: Some("other".into()), ..typed.clone() },
        Word { typed: None, ..typed.clone() },
        Word { target: None, ..typed.clone() },
        Word { target: Some(" ".into()), typed: Some(" ".into()), ..Word::default() },
    ] {
        assert!(refusal(act, &apply, &word).is_some(), "{word:?}");
        if word != none {
            assert!(refusal(act, &preview, &word).is_some(), "{word:?}");
        }
    }
}

// invariant: the plan an apply would run is asked as a read, before the owner's word: with no word, never with one.
#[test]
fn the_plan_of_a_machinefile_is_asked_as_a_read() {
    let none = Word::default();
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };
    let aimed = Word { confirmed: false, target: Some(String::from("dev")), typed: None, seen: None };
    assert_eq!(refusal("machinefile.plan", &json!({}), &none), None);
    assert_eq!(
        refusal("machinefile.plan", &json!({}), &yes),
        Some(String::from("machinefile.plan is a read, and a read carries no word"))
    );
    assert_eq!(
        refusal("machinefile.plan", &json!({}), &aimed),
        Some(String::from("machinefile.plan is a read, and a read carries no word"))
    );
}

// invariant: an act the window draws that no call of the engine carries never leaves, whatever word it is
// given, nor does an act of a machinefile no page of that window forms.
#[test]
fn an_act_no_call_of_the_engine_carries_never_leaves() {
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: Some(String::from("dev")), seen: None };
    for call in [
        "machinefile.unfollow",
        "machinefile.update",
        "machines.cleanup",
    ] {
        assert_eq!(refusal(call, &json!({}), &yes), Some(format!("{call} is no call this desktop asks the engine")));
    }
}

// value: the reads of what an extension exposes on a place, which the window draws its extension tabs from.
const EXPOSED_READS: [&str; 9] =
    ["accounts.list", "activity.cause", "activity.show", "automations.list", "awake.show", "ports.list", "servers.list", "storage.show", "vault.list"];

// value: every act of the nouns those reads belong to, none of which the reads let through.
const EXPOSED_ACTS: [&str; 17] = [
    "accounts.sign-in",
    "accounts.sign-out",
    "automations.remove",
    "awake.keep",
    "awake.off",
    "ports.https",
    "ports.share",
    "ports.unshare",
    "servers.disable",
    "servers.enable",
    "storage.erase",
    "storage.free",
    "storage.move",
    "vault.add",
    "vault.grant",
    "vault.remove",
    "vault.revoke",
];

// invariant: each read of what an extension exposes is let through with no word, and refused with any of the three: a
// read never confirms, never types a name, and names its machine in its input alone.
#[test]
fn each_read_an_extension_tab_draws_is_asked_with_no_word() {
    let words = [
        Word { confirmed: true, target: None, typed: None, seen: None },
        Word { confirmed: false, target: Some(String::from("dev")), typed: None, seen: None },
        Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None },
    ];
    for call in EXPOSED_READS {
        assert!(ASKED.contains(&call), "{call} is not asked");
        assert_eq!(refusal(call, &json!({ "machine": "dev" }), &Word::default()), None, "{call}");
        for word in &words {
            assert_eq!(refusal(call, &json!({}), word), Some(format!("{call} is a read, and a read carries no word")), "{call}");
        }
        assert!(!ACTS.contains(&call) && !LIFE.contains(&call) && !OWN.contains(&call), "{call}");
    }
}

// invariant: the reads added no act: no act of their nouns is among the reads, and the vault's four acts, which keep,
// give and take a secret, are let through by no list at all.
#[test]
fn no_act_of_an_exposed_noun_is_a_read_and_the_vault_is_only_listed() {
    for call in EXPOSED_ACTS {
        assert!(!ASKED.contains(&call), "{call} is asked as a read");
    }
    for call in ["vault.add", "vault.grant", "vault.remove", "vault.revoke", "vault.show", "vault.get", "vault.read"] {
        assert_eq!(
            refusal(call, &json!({}), &Word::default()),
            Some(format!("{call} is no call this desktop asks the engine")),
            "{call}"
        );
    }
}

#[test]
fn a_preview_is_read_of_a_file_of_the_library_alone() {
    // Given - the sheet of a job
    let ask = |file: &str| refusal("machinefile.preview", &json!({ "machinefile": file, "system": "ubuntu" }), &Word::default());

    // Then - a path of this Mac stays outside this read
    assert_eq!(ask("@spwn/developer"), None);
    for file in ["", "/tmp/file", "../web", "@spwn/..", "@spwn/web/more", ".hidden", "machines/dev.yaml"] {
        assert!(ask(file).is_some(), "{file}");
    }
}

#[test]
fn the_spawn_preview_limits_tool_names_to_built_in_jobs() {
    // Given - the creation page on this Mac
    let ask = |file: &str, key: &str, machine: &str| {
        refusal("machinefile.explain", &json!({ "file": file, "key": key, "machine": machine }), &Word::default())
    };

    // Then - paths and unrelated settings stay outside this read
    for key in ["image", "size"] {
        assert_eq!(ask("@spwn/web", key, "This Mac"), None);
        assert_eq!(ask("web", key, "This Mac"), None);
        for file in ["", "/tmp/file", "../web", "@spwn/..", "@spwn/web/more", ".hidden"] {
            assert!(ask(file, key, "This Mac").is_some());
        }
    }
    for key in ["plugins", "packs"] {
        assert_eq!(ask("@spwn/developer", key, "This Mac"), None);
        for file in ["web", "@team/web", "@spwn/../web", "@spwn/.hidden"] {
            assert!(ask(file, key, "This Mac").is_some());
        }
        assert!(ask("@spwn/developer", key, "guest").is_some());
    }
    assert!(ask("@spwn/developer", "accounts", "This Mac").is_some());
    assert!(ask("web", "accounts", "This Mac").is_some());
    assert!(ask("web", "size", "guest").is_some());
}

// invariant: the mark of what a question showed leaves only for the acts it is of, beside the name typed for them.
#[test]
fn a_mark_goes_back_with_the_name_typed_for_a_deletion_alone() {
    let named = Word { target: Some("m2".into()), typed: Some("m2".into()), ..Word::default() };
    let marked = |seen: &str, word: &Word| Word { seen: Some(seen.into()), ..word.clone() };
    let whole: Vec<&str> = made("machines.delete").collect();
    assert_eq!(whole.iter().map(|seen| seen.starts_with("doubt:")).collect::<Vec<_>>(), [false, true]);
    for seen in whole {
        assert_eq!(refusal("machines.delete", &json!({}), &marked(seen, &named)), None, "{seen}");
        assert_eq!(refusal("servers.enable", &json!({}), &marked(seen, &named)).is_none(), !seen.starts_with("doubt:"));
        assert!(refusal("machines.show", &json!({}), &marked(seen, &Word::default())).is_some());
        assert!(refusal("machines.delete", &json!({}), &marked(seen, &Word { typed: None, ..named.clone() })).is_some());
    }
    for seen in ["", " ", "doubt:", "0123456789ABCDEF", "doubt:doubt:0123456789abcdef", "0123456789abcdef0"] {
        assert!(refusal("machines.delete", &json!({}), &marked(seen, &named)).is_some(), "{seen}");
    }
}
