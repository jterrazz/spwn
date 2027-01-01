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
fn told(path: &std::path::Path, call: &str) -> Vec<Heard> {
    let heard = RefCell::new(Vec::new());
    ask(path, call, &json!({ "page": "machine/load" }), &Word::default(), &|line| {
        heard.borrow_mut().push(line);
        true
    }, &|_| ());
    heard.into_inner()
}

#[test]
fn a_call_tells_each_line_of_the_engine_then_its_end() {
    // Given - an engine socket that writes a progress line and an answer
    let path = folder("lines").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"each\":{\"n\":1}}\n{\"answer\":{\"n\":2}}\n").unwrap();
        asked
    });

    // When - the desktop asks for the load page
    let heard = told(&path, "pages.read");

    // Then - one request reaches the engine and the two lines precede a single end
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

#[test]
fn nobody_at_the_socket_is_absent() {
    // Given - an engine socket path with no listener
    let path = folder("absent").join("engine.sock");
    let missing = std::io::Error::from_raw_os_error(libc::ENOENT).to_string();

    // When - the window asks for the engine status
    let heard = told(&path, "engine.status");

    // Then - the only reply identifies the missing socket and the system error
    assert_eq!(heard, vec![Heard::Absent { at: path.display().to_string(), said: missing }]);
}

#[test]
fn a_line_cut_in_its_middle_is_the_call_lost() {
    // Given - an engine that closes the connection halfway through a reply
    let path = folder("cut").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut request = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut request).unwrap();
        stream.write_all(b"{\"each\":").unwrap();
    });

    // When - the window asks for navigation
    let heard = told(&path, "navigation.read");
    engine.join().unwrap();

    // Then - only a lost call reaches the window, without a partial line or a clean end
    assert!(matches!(&heard[..], [Heard::Lost { .. }]), "{heard:?}");
}

#[test]
fn only_the_reads_of_the_gateway_and_the_acts_of_its_pages_are_asked() {
    // Given - read requests and actions with different forms of confirmation
    let none = Word::default();
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };

    // Then - only known calls with object inputs and matching approvals can leave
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

#[test]
fn the_process_lets_through_exactly_the_calls_it_names() {
    // Given - the native lists of reads, actions, operations and notifications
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

    // Then - together they expose exactly the reviewed calls with no duplicates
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
            "library.change",
            "library.list",
            "library.new",
            "library.show",
            "machinefile.apply",
            "machinefile.covered",
            "machinefile.explain",
            "machinefile.follow",
            "machinefile.list",
            "machinefile.plan",
            "machinefile.preview",
            "machinefile.show",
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
            "sources.remove",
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

#[test]
fn a_plan_is_read_with_no_word_and_its_act_leaves_with_its_own() {
    // Given - previews for devices, plugins, storage and other changes on a machine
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

    // Then - a preview needs no approval and each change requires its own confirmation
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

#[test]
fn a_plan_is_asked_on_its_line() {
    // Given - an engine that records one request
    let path = folder("plan").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(stream).read_line(&mut line).unwrap();
        line
    });

    // When - the window previews free space on dev
    plan(&path, "storage.free", &json!({ "machine": "dev" }), &|_| true, &|_| ());
    let asked: Value = serde_json::from_str(&engine.join().unwrap()).unwrap();

    // Then - the request includes the plan flag and no confirmation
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

#[test]
fn an_act_held_by_its_plan_leaves_only_with_its_mark() {
    // Given - actions with a reviewed plan, its full reference and invalid references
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

    // Then - only a complete reference can approve the action and the preview carries none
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

#[test]
fn an_act_on_a_machine_leaves_with_the_mark_of_that_machine_alone() {
    // Given - a machine action with a reference from the displayed state
    let on = |target: Option<&str>, seen: Option<&str>| Word {
        confirmed: true,
        target: target.map(String::from),
        typed: None,
        seen: seen.map(String::from),
    };
    let whole = made("rules.choose").next().map(String::from);

    // Then - the reference applies only to its single machine and a confirmed action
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

#[test]
fn a_free_of_this_mac_tells_the_engine_its_yes_and_its_mark() {
    // Given - the owner typed the cache folder and confirmed a preview for This Mac
    let path = folder("free").join("engine.sock");
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(stream).read_line(&mut line).unwrap();
        line
    });
    let word = Word { confirmed: true, target: Some(String::from("This Mac")), typed: Some(String::from(".cache")), seen: mark() };

    // When - the window asks the engine to free it
    ask(&path, "storage.free", &json!({ "folder": ".cache" }), &word, &|_| true, &|_| ());
    let asked: Value = serde_json::from_str(&engine.join().unwrap()).unwrap();

    // Then - the request carries the approval and preview without repeating the typed folder
    assert_eq!(asked, json!({ "call": "storage.free", "input": { "folder": ".cache" }, "target": "This Mac", "confirmed": true, "seen": "0123456789abcdef" }));
}

#[test]
fn of_the_acts_the_program_declares_only_those_the_window_forms_leave() {
    // Given - actions declared by the engine and a confirmed selection
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: Some(String::from("dev")), seen: None };

    // Then - only actions the window can form are eligible to reach the engine
    for act in WINDOW_ACTS {
        assert!(ACTS.contains(&act), "{act} is no act the program declares");
    }
    for act in ACTS.iter().filter(|act| !WINDOW_ACTS.contains(act)) {
        assert_eq!(refusal(act, &json!({}), &yes), Some(format!("{act} is no call this desktop asks the engine")));
    }
}

#[test]
fn the_calls_the_window_never_asks_never_leave() {
    // Given - a selection that names and confirms dev
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: Some(String::from("dev")), seen: None };

    // Then - unsupported calls are refused with or without the selection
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

#[test]
fn the_images_are_read_and_fetched_and_this_mac_named_as_acts() {
    // Given - an image list, an image choice and a name for This Mac
    let none = Word::default();
    let deleted = Word { confirmed: false, target: Some(String::from("ubuntu-24.04")), typed: Some(String::from("ubuntu-24.04")), seen: None };

    // Then - listing needs no approval, deletion needs the exact name and a build is unavailable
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

#[test]
fn no_account_is_set_up_and_the_machines_are_read_with_no_word() {
    // Given - an owner who has confirmed an action
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };

    // Then - the window cannot create an account and listing machines takes no confirmation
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

#[test]
fn a_terminal_and_a_command_never_go_through_the_socket() {
    // Given - a confirmed machine selection
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };

    // Then - terminal and sample commands belong to the CLI and cannot use the socket
    assert_eq!(REACHED, ["machines.exec", "machines.ssh"]);
    for call in REACHED {
        assert_eq!(refusal(call, &json!({ "machine": "dev" }), &Word::default()), Some(format!("{call} is no call this desktop asks the engine")));
        assert_eq!(refusal(call, &json!({ "machine": "dev" }), &yes), Some(format!("{call} is no call this desktop asks the engine")));
    }
}

#[test]
fn creation_refuses_a_typed_name_alone() {
    // Given - only the name of the proposed machine was typed
    let typed = Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None };

    // Then - creating it still requires confirmation
    assert_eq!(refusal("machines.create", &json!({ "name": "dev" }), &typed), Some(String::from("machines.create requires confirmation")));
}

#[test]
fn creation_refuses_even_a_confirmed_target() {
    // Given - a confirmed action targets an existing machine
    let aimed = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };

    // Then - creation refuses the target even when it matches the new name
    assert_eq!(refusal("machines.create", &json!({ "name": "dev" }), &aimed), Some(String::from("machines.create takes no target")));
}

#[test]
fn creation_needs_a_word_and_pairing_never_leaves() {
    // Given - a creation sheet for dev and a local confirmation
    let input = json!({ "name": "dev", "image": "ubuntu-24.04" });
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };

    // Then - the confirmation permits creation alone and pairing remains unavailable
    assert_eq!(refusal("machines.create", &input, &yes), None);
    assert!(refusal("machines.create", &input, &Word { typed: Some("dev".into()), ..yes.clone() }).is_some());
    assert_eq!(refusal("machines.create", &input, &Word::default()), Some(String::from("machines.create requires confirmation")));
    let typed = Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None };
    assert_eq!(refusal("devices.pair", &json!({ "name": "dev" }), &typed), Some(String::from("devices.pair is no call this desktop asks the engine")));
}

#[test]
fn a_creation_carries_only_what_its_sheet_showed() {
    // Given - a confirmed creation request built from the fields on the sheet
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };
    let press = "0123456789abcdef0123456789abcdef";
    let leaves = |input: Value| refusal("machines.create", &input, &yes).is_none();

    // Then - any additional or invalid field blocks the request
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

#[test]
fn a_comparison_names_one_press_alone() {
    // Given - one machine, one preview and a specific button press
    let ask = |input: Value| refusal("machinefile.covered", &input, &Word::default()).is_none();
    let press = "0123456789abcdef0123456789abcdef";

    // Then - only a complete comparison for that press is accepted
    assert!(ask(json!({ "machine": "dev", "preview": "sha256:1", "press": press })));
    assert!(!ask(json!({ "machine": "dev", "preview": "sha256:1" })));
    assert!(!ask(json!({ "machine": "dev", "preview": "sha256:1", "press": press, "device": "mini" })));
}

#[test]
fn the_hypervisor_is_asked_as_a_read() {
    // Given - the hypervisor information shown in Settings and Guide
    let none = Word::default();
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };

    // Then - reading it cannot carry confirmation
    assert_eq!(refusal("hypervisor.show", &json!({}), &none), None);
    assert_eq!(refusal("hypervisor.show", &json!({}), &yes), Some(String::from("hypervisor.show is a read, and a read carries no word")));
}

#[test]
fn the_window_tells_the_engine_its_permissions_and_a_tell_carries_no_word() {
    // Given - the permissions macOS reports to the window
    let none = Word::default();
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };
    let input = json!({ "login": "granted", "notifications": "not-asked", "touch-id": "missing" });

    // Then - the native bridge forwards them as a notification without approval
    assert_eq!(TOLD, ["permissions.tell"]);
    assert_eq!(refusal("permissions.tell", &input, &none), None);
    assert_eq!(refusal("permissions.tell", &input, &yes), Some(String::from("permissions.tell carries no word")));
}

#[test]
fn the_operations_are_followed_by_reads_and_cancelled_by_a_yes() {
    // Given - operation tracking with and without confirmation
    let none = Word::default();
    let yes = Word { confirmed: true, target: None, typed: None, seen: None };

    // Then - list and watch are reads and only cancellation takes a yes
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

#[test]
fn a_quit_names_the_operations_that_run_from_the_engines_list() {
    // Given - an engine reply with running, cancelling and completed operations
    let line = r#"{"answer":{"operations":[{"label":"Fetching ubuntu","state":"running"},{"label":"Making web","state":"queued"},{"label":"Making dev","state":"done"},{"label":"Cancelling lab","state":"cancelling"}]}}"#;

    // Then - quit lists only unfinished work in order and invents no work from invalid replies
    assert_eq!(unended(line), vec!["Fetching ubuntu", "Making web", "Cancelling lab"]);
    assert_eq!(unended(r#"{"failure":{"code":"engine.closing","when":"closing"}}"#), Vec::<String>::new());
    assert_eq!(unended("not json"), Vec::<String>::new());
}

#[test]
fn what_runs_is_asked_of_the_engine_and_none_when_it_is_absent() {
    // Given - the same socket before and after an engine starts a job
    let path = folder("running").join("engine.sock");
    let absent = quitting(&path);
    let listener = UnixListener::bind(&path).unwrap();
    let engine = thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let mut asked = String::new();
        BufReader::new(stream.try_clone().unwrap()).read_line(&mut asked).unwrap();
        stream.write_all(b"{\"answer\":{\"operations\":[{\"label\":\"Making web\",\"state\":\"running\"}]}}\n").unwrap();
        asked
    });

    // When - the desktop requests a second quit with the job running
    let running = quitting(&path);

    // Then - the owner is asked about Making web only while the engine reports it
    assert_eq!(absent, Quitted::Quit);
    assert_eq!(running, Quitted::Ask(vec![String::from("Making web")]));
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

#[test]
fn an_engine_that_never_answers_holds_a_quit_no_longer_than_its_patience() {
    // Given - an engine that accepts both requests but answers neither
    let path = folder("silent").join("engine.sock");
    let engine = engine_answering(&path, vec![None, None]);

    // When - the quit deadline passes
    let decided = quit_within(&path, Duration::from_millis(200));

    // Then - the owner sees the timeout after the list request and one unconfirmed quit
    assert_eq!(decided, Some(Quitted::Ask(vec![String::from(UNSAID)])));
    assert_eq!(QUIT_PATIENCE, Duration::from_secs(2));
    assert_eq!(
        engine.join().unwrap(),
        vec!["{\"call\":\"operations.list\",\"input\":{}}\n", "{\"call\":\"engine.quit\",\"input\":{}}\n"]
    );
}

#[test]
fn a_slow_engine_is_asked_to_quit_unconfirmed_and_what_it_names_is_asked_in_the_window() {
    // Given - an engine too slow to list its operations before the deadline
    let naming = folder("slow-naming").join("engine.sock");
    let engine = engine_answering(&naming, vec![None, Some(NEEDED_NAMING)]);

    // Then - the fallback quit sends no confirmation and asks only about work the engine names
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

#[test]
fn an_act_carries_its_word_to_the_engine() {
    // Given - an engine listening for the typed name that approves deleting lab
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

    // When - the desktop submits the typed name and the displayed reference
    ask(&path, "machines.delete", &json!({}), &word, &|_| true, &|_| ());

    // Then - the one request preserves the exact machine and reference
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

#[test]
fn each_read_of_the_fleet_is_asked_with_no_word() {
    // Given - the fleet reads with an empty input object and no approval
    let none = Word::default();

    // Then - every listed read can be requested directly
    for call in FLEET_READS {
        assert!(ASKED.contains(&call), "{call} is not asked");
        assert_eq!(refusal(call, &json!({}), &none), None, "{call}");
    }
}

#[test]
fn a_read_of_the_fleet_with_a_word_is_refused_and_none_is_an_act() {
    // Given - a confirmation, a target and a typed name supplied to fleet reads
    let words = [
        Word { confirmed: true, target: None, typed: None, seen: None },
        Word { confirmed: false, target: Some(String::from("dev")), typed: None, seen: None },
        Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None },
    ];

    // Then - all are refused, as is a non-object input, and no read doubles as an action
    for call in FLEET_READS {
        for word in &words {
            assert_eq!(refusal(call, &json!({}), word), Some(format!("{call} is a read, and a read carries no word")), "{call}");
        }
        assert_eq!(refusal(call, &json!("all"), &Word::default()), Some(format!("the input of {call} is not an object")), "{call}");
        assert!(!ACTS.contains(&call) && !LIFE.contains(&call) && !OWN.contains(&call), "{call}");
    }
}

#[test]
fn the_acts_of_the_window_are_explicit() {
    // Given - the fleet actions supported by the window
    let actions = [
        "extensions.off",
        "extensions.on",
        "extensions.unset",
        "ports.unshare",
        "devices.link",
        "rules.choose",
        "rules.disable",
        "rules.enable",
        "settings.refresh",
        "upkeep.set",
        "devices.forget",
        "library.change",
        "library.new",
        "machinefile.follow",
        "machines.edit",
        "machines.keep",
        "machines.restart",
        "servers.disable",
        "servers.enable",
        "settings.set",
        "settings.unset",
        "sources.remove",
        "sources.update",
    ];

    // Then - the native registry exposes exactly this list
    assert_eq!(FLEET_ACTS.as_slice(), actions);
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
        "devices.link" | "machines.edit" | "sources.remove" | "sources.update" => json!({ "name": "dev" }),
        "library.change" => json!({ "name": "webdev", "add": ["git"], "seen": "6f5f" }),
        "library.new" => json!({ "kind": "machinefile", "name": "webdev", "text": "kind: machinefile\n", "seen": "6f5f" }),
        "machines.create" => json!({ "name": "dev", "image": "ubuntu" }),
        "servers.disable" => json!({ "by-file": "true" }),
        _ => json!({}),
    }
}

#[test]
fn a_doubtful_image_is_answered_by_its_name_and_its_mark() {
    // Given - an image name typed in response to a warning
    let typed = Word { confirmed: false, target: Some(String::from("macos")), typed: Some(String::from("macos")), seen: Some(String::from("doubt:0123456789abcdef")) };

    // Then - update and deletion accept only a complete reference for that question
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

#[test]
fn each_act_takes_the_arguments_of_its_question_alone() {
    // Given - requests with missing, malformed or additional arguments
    let yes = Word { confirmed: true, target: Some(String::from("This Mac")), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::from("This Mac")), seen: None };
    let words = [Word::default(), Word { target: None, ..yes.clone() }, yes.clone(), typed.clone()];

    // Then - approval cannot extend the set of fields the question allows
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

#[test]
fn the_name_shown_typed_exactly_stands_for_the_id() {
    // Given - a Mac shown as Mac Mini whose identifier is This Mac
    let text = |said: &str| Some(String::from(said));
    let mismatch = Err(String::from("the name typed is not the name shown"));

    // Then - only the exact displayed name resolves to the identifier
    assert_eq!(settled(text("Mac Mini"), Some("Mac Mini"), Some("This Mac")), Ok(text("This Mac")));
    for typed in [text("mac mini"), text("This Mac"), text(" Mac Mini"), text(""), None] {
        assert_eq!(settled(typed.clone(), Some("Mac Mini"), Some("This Mac")), mismatch, "{typed:?}");
    }
    assert_eq!(settled(text("Mac Mini"), Some("Mac Mini"), None), mismatch);
    assert_eq!(settled(text(" "), Some(" "), Some("This Mac")), mismatch);
    assert_eq!(settled(text("dev"), None, Some("dev")), Ok(text("dev")));
    assert_eq!(settled(None, None, Some("dev")), Ok(None));
    let word = |typed| Word { confirmed: false, target: Some(String::from("This Mac")), typed, seen: mark() };
    let sent = settled(text("Mac Mini"), Some("Mac Mini"), Some("This Mac")).unwrap();
    assert_eq!(refusal("servers.enable", &json!({}), &word(sent)), None);
    assert!(refusal("servers.enable", &json!({}), &word(text("Mac Mini"))).is_some());
}

#[test]
fn window_acts_enforce_their_word() {
    // Given - the window can send a yes, a typed name, a target or no answer
    let yes = Word { confirmed: true, target: Some(String::from("This Mac")), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::from("This Mac")), seen: None };
    let aimed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: None, seen: None };
    let unnamed = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::new()), seen: None };
    let blank = Word { confirmed: false, target: Some(String::from("This Mac")), typed: Some(String::from(" \t")), seen: None };
    let mixed = Word { confirmed: true, ..typed.clone() };
    let wrong = Word { typed: Some(String::from("other")), ..typed.clone() };
    let missing = Word { target: None, ..typed.clone() };
    let none = Word::default();

    // Then - each action accepts only the form of approval displayed to the owner
    for act in FLEET_ACTS.into_iter().chain(WINDOW_ACTS).chain(["machines.delete", "machines.stop", "operations.cancel"]) {
        let input = fitting(act);
        let shown = |word: &Word| Word { seen: mark().filter(|_| PLANNED.iter().any(|(name, _)| *name == act)), ..word.clone() };
        let cache = (act == "storage.free").then(|| String::from(".cache"));
        let wordless = matches!(act, "rules.enable" | "upkeep.set");
        let named = matches!(act, "automations.remove" | "devices.forget" | "machines.delete" | "plugins.update" | "servers.enable" | "storage.move");
        let untargeted = matches!(act, "extensions.off" | "extensions.on" | "extensions.unset" | "library.change" | "library.new" | "machines.create");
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

#[test]
fn a_link_leaves_as_its_plan_or_with_its_yes() {
    // Given - a device named mini and a request without approval
    let none = Word::default();
    let approved = Word { confirmed: true, seen: mark(), ..Word::default() };
    let device = json!({ "name": "mini" });

    // Then - the complete name permits a preview and linking needs a reviewed confirmation
    assert_eq!(unplanned("devices.link", &device, &none), None);
    assert_eq!(refusal("devices.link", &device, &approved), None);
    for input in [json!({}), json!({ "name": " " }), json!({ "name": "mini" })] {
        assert!(refusal("devices.link", &input, &none).is_some(), "{input}");
    }
    for input in [json!({}), json!({ "name": " " }), json!({ "name": "mini", "host": "other.example" })] {
        assert_eq!(
            unplanned("devices.link", &input, &none).as_deref(),
            Some("the plan of devices.link takes only what its question names"),
            "{input}"
        );
    }
}

#[test]
fn automatic_deletion_requires_only_an_explicit_local_yes() {
    // Given - a local confirmation and rules that can delete old images or benches
    let act = "rules.enable";
    let yes = Word { confirmed: true, ..Word::default() };

    // Then - automatic deletion takes only a local yes and other rules take none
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
    // Given - a confirmation targeting dev and a typed name for comparison
    let yes = Word { confirmed: true, target: Some("dev".into()), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };
    let act = "machines.keep";

    // Then - keeping a machine requires a confirmed nonblank target matching that machine
    assert!(FLEET_ACTS.contains(&act));
    assert_eq!(refusal(act, &json!({}), &yes), None);
    assert!(refusal(act, &json!({}), &typed).is_some());
    assert!(refusal(act, &json!({"machine":"other"}), &yes).is_some());
    assert!(refusal(act, &json!({}), &Word { target: None, ..yes.clone() }).is_some());
    assert!(refusal(act, &json!({}), &Word { target: Some(" ".into()), ..yes.clone() }).is_some());
}

#[test]
fn an_edit_carries_a_name_alone() {
    // Given - a rename to Kitchen on dev
    let yes = Word { confirmed: true, target: Some("dev".into()), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };
    let act = "machines.edit";
    let named = json!({"name":"Kitchen"});

    // Then - only the name may change and the confirmation must name dev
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
    // Given - attempts to rebuild dev with no answer, confirmation or its typed name
    let act = "machines.rebuild";
    let yes = Word { confirmed: true, target: Some("dev".into()), typed: None, seen: None };
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };

    // Then - every form reports that rebuild is unavailable
    for word in [&Word::default(), &yes, &typed] {
        for input in [json!({}), json!({"machine":"dev"}), json!({"name":"dev"})] {
            assert_eq!(refusal(act, &input, word).as_deref(), Some("Not available yet."));
        }
    }
    assert!(!FLEET_ACTS.contains(&act));
}

#[test]
fn removal_is_previewed_without_a_word_and_approved_by_matching_name_only() {
    // Given - a removal preview and an application with a matching typed name
    let act = "machinefile.apply";
    let none = Word::default();
    let preview = json!({"remove":"true","machine":"dev"});
    let apply = json!({"remove":"true","seen":"1234567890abcdef"});
    let typed = Word { confirmed: false, target: Some("dev".into()), typed: Some("dev".into()), seen: None };

    // Then - the preview carries no approval and only the matching name permits removal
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

#[test]
fn the_plan_of_a_machinefile_is_asked_as_a_read() {
    // Given - a machinefile plan requested with a yes, a target or neither
    let none = Word::default();
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: None, seen: None };
    let aimed = Word { confirmed: false, target: Some(String::from("dev")), typed: None, seen: None };

    // Then - only the request without either addition is a read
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

#[test]
fn an_act_no_call_of_the_engine_carries_never_leaves() {
    // Given - an approved selection of dev
    let yes = Word { confirmed: true, target: Some(String::from("dev")), typed: Some(String::from("dev")), seen: None };

    // Then - unknown actions are refused by name before reaching the engine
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

#[test]
fn each_read_an_extension_tab_draws_is_asked_with_no_word() {
    // Given - a machine tab and the possible answers to a confirmation
    let words = [
        Word { confirmed: true, target: None, typed: None, seen: None },
        Word { confirmed: false, target: Some(String::from("dev")), typed: None, seen: None },
        Word { confirmed: false, target: None, typed: Some(String::from("dev")), seen: None },
    ];

    // Then - each tab read accepts only an unconfirmed request for the machine
    for call in EXPOSED_READS {
        assert!(ASKED.contains(&call), "{call} is not asked");
        assert_eq!(refusal(call, &json!({ "machine": "dev" }), &Word::default()), None, "{call}");
        for word in &words {
            assert_eq!(refusal(call, &json!({}), word), Some(format!("{call} is a read, and a read carries no word")), "{call}");
        }
        assert!(!ACTS.contains(&call) && !LIFE.contains(&call) && !OWN.contains(&call), "{call}");
    }
}

#[test]
fn no_act_of_an_exposed_noun_is_a_read_and_the_vault_is_only_listed() {
    // Given - the actions available to extension tabs
    let private = ["vault.add", "vault.grant", "vault.remove", "vault.revoke", "vault.show", "vault.get", "vault.read"];

    // Then - none is a read and the vault exposes only its list
    for call in EXPOSED_ACTS {
        assert!(!ASKED.contains(&call), "{call} is asked as a read");
    }
    for call in private {
        assert_eq!(
            refusal(call, &json!({}), &Word::default()),
            Some(format!("{call} is no call this desktop asks the engine")),
            "{call}"
        );
    }
}

#[test]
fn a_change_of_a_file_names_one_file_of_the_library_and_its_pieces() {
    // Given - the word of a plan read on the page
    let none = Word::default();
    let yes = Word { confirmed: true, ..Word::default() };

    // Then - one file, its pieces in lists and its sizes in words leave, with the text they were read from
    for input in [
        json!({ "name": "webdev", "add": ["git", "@spwn/node"], "seen": "6f5f" }),
        json!({ "name": "@acme/web", "drop": ["git"], "own": "true", "seen": "6f5f" }),
        json!({ "name": "webdev", "cpus": "4", "memory": "8GB", "disk": "60GB", "seen": "6f5f" }),
        json!({ "name": "webdev", "image": "ubuntu", "seen": "6f5f" }),
        json!({ "name": "webdev", "extends": "base", "seen": "6f5f" }),
    ] {
        assert_eq!(unplanned("library.change", &input, &none), None, "{input}");
        assert_eq!(refusal("library.change", &input, &yes), None, "{input}");
    }

    // Then - a path, a list where a word goes, an empty list nothing to change or no text read stays here
    for input in [
        json!({ "name": "/etc/hosts", "add": ["git"], "seen": "6f5f" }),
        json!({ "name": "../webdev", "add": ["git"], "seen": "6f5f" }),
        json!({ "name": ["webdev"], "add": ["git"], "seen": "6f5f" }),
        json!({ "name": "webdev", "add": "git", "seen": "6f5f" }),
        json!({ "name": "webdev", "add": [], "seen": "6f5f" }),
        json!({ "name": "webdev", "add": [""], "seen": "6f5f" }),
        json!({ "name": "webdev", "drop": [1], "seen": "6f5f" }),
        json!({ "name": "webdev", "image": ["ubuntu"], "seen": "6f5f" }),
        json!({ "name": "webdev", "own": "false", "add": ["git"], "seen": "6f5f" }),
        json!({ "name": "webdev", "seen": "6f5f" }),
        json!({ "name": "webdev", "add": ["git"] }),
        json!({ "name": "webdev", "add": ["git"], "seen": "" }),
    ] {
        assert!(unplanned("library.change", &input, &none).is_some(), "{input}");
        assert!(refusal("library.change", &input, &yes).is_some(), "{input}");
    }

    // Then - a change leaves with a yes alone, and its plan with no word
    let change = json!({ "name": "webdev", "add": ["git"], "seen": "6f5f" });
    for word in [&none, &Word { seen: mark(), ..yes.clone() }, &Word { target: Some(String::from("dev")), ..yes.clone() }] {
        assert!(refusal("library.change", &change, word).is_some(), "{word:?}");
    }
    assert!(unplanned("library.change", &change, &yes).is_some());
}

#[test]
fn a_new_file_is_one_whole_machinefile_in_a_folder_a_person_writes_in() {
    // Given - a draft named in one's own folder and in an opened one
    let none = Word::default();
    let yes = Word { confirmed: true, ..Word::default() };
    let file = |name: &str| json!({ "kind": "machinefile", "name": name, "text": "kind: machinefile\n", "seen": "6f5f" });

    // Then - its plan leaves with no word, and the file with a yes and the sum of that plan
    for name in ["webdev", "@acme/webdev"] {
        let mut asked = file(name);
        assert_eq!(refusal("library.new", &asked, &yes), None, "{name}");
        asked.as_object_mut().unwrap().remove("seen");
        assert_eq!(unplanned("library.new", &asked, &none), None, "{name}");
        assert!(refusal("library.new", &asked, &yes).is_some(), "{name}");
    }

    // Then - another kind, a path, what ships with Spwn, no text or a key nobody was shown stays here
    for (key, value) in [
        ("kind", json!("plugin")),
        ("name", json!("/etc/hosts")),
        ("name", json!("../webdev")),
        ("name", json!("@spwn/webdev")),
        ("text", json!("")),
        ("text", json!(["kind: machinefile"])),
        ("from", json!("/etc/hosts")),
    ] {
        let mut asked = file("webdev");
        asked[key] = value;
        assert!(unplanned("library.new", &asked, &none).is_some(), "{asked}");
        assert!(refusal("library.new", &asked, &yes).is_some(), "{asked}");
    }
    for word in [&none, &Word { seen: mark(), ..yes.clone() }, &Word { target: Some(String::from("dev")), ..yes.clone() }] {
        assert!(refusal("library.new", &file("webdev"), word).is_some(), "{word:?}");
    }
    assert!(unplanned("library.new", &file("webdev"), &yes).is_some());
}

#[test]
fn a_composition_is_read_of_a_file_of_the_library_alone() {
    // Given - the one read of what a file is made of
    let ask = |input: Value| refusal("machinefile.show", &input, &Word::default());

    // Then - a name of the Library leaves, a path and a word more do not
    assert_eq!(ask(json!({ "machinefile": "webdev" })), None);
    assert_eq!(ask(json!({ "machinefile": "@acme/web" })), None);
    for input in [json!({}), json!({ "machinefile": "/etc/hosts" }), json!({ "machinefile": "../web" }), json!({ "machinefile": "web", "machine": "dev" })] {
        assert!(ask(input.clone()).is_some(), "{input}");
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

#[test]
fn a_mark_goes_back_with_the_name_typed_for_a_deletion_alone() {
    // Given - the typed name of m2 and the references returned by its deletion preview
    let named = Word { target: Some("m2".into()), typed: Some("m2".into()), ..Word::default() };
    let marked = |seen: &str, word: &Word| Word { seen: Some(seen.into()), ..word.clone() };
    let whole: Vec<&str> = made("machines.delete").collect();

    // Then - only complete references accompany that name and only on deletion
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
