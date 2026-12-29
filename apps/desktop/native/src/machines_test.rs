use std::io::{BufRead, BufReader, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::time::Duration;

use super::{
    asked, command_line, exec_words, here_words, named, open_words, opener, page_words, run, signable, signer, signs,
    COMMAND_LINE, OPENER, OPENERS, PAGES, PROGRAM, RUNS, SIGNER, THIS_MAC,
};
use crate::engine_child::UNDER_RESOURCES;
use crate::next::REACHED;
use crate::scratch;
use crate::scratch::folder;

// value: the arguments received by a stand-in for the bundled program when the real terminal opener runs.
fn ssh_words(machine: &str) -> Vec<String> {
    let under = folder("session");
    let program = under.join("said.sh");
    scratch::program(&program, "#!/bin/sh\nprintf '%s\\n' \"$@\"\n");
    let path = opener(&under, &program, "/home of me", machine).unwrap();
    let ran = scratch::output(&path);
    assert!(ran.status.success());
    String::from_utf8(ran.stdout).unwrap().lines().map(str::to_owned).collect()
}

fn words(said: &[&str]) -> Vec<String> {
    said.iter().map(|word| (*word).to_owned()).collect()
}

// invariant: a machine is reached by a name a machine holds and no other, so a name is never an option, a path or code.
#[test]
fn a_machine_is_reached_by_a_name_a_machine_holds() {
    assert!(named("qa3-linux"));
    assert!(named("0dev"));
    for refused in ["", "-rf", "Dev", "dev name", "dev;rm", "../dev", "dev\n", "$(dev)", &"a".repeat(64)] {
        assert!(!named(refused), "{refused:?}");
    }
}

// value: the sample of a job, the one command of the window.
const SAMPLE: [&str; 3] = ["sh", "-c", "PATH=\"$HOME/.local/bin:$PATH\" exec job-sample"];

// invariant: a terminal opens on the bundle's program as `machines ssh <machine>`, and the sample is its words after
// `--`; a name that is no machine's runs nothing.
#[test]
fn a_session_and_a_command_are_the_words_of_the_command_line() {
    assert_eq!(ssh_words("dev"), words(&["machines", "ssh", "dev"]));
    assert_eq!(
        exec_words("dev", &words(&SAMPLE)),
        Ok(words(&["machines", "exec", "dev", "--", "sh", "-c", "PATH=\"$HOME/.local/bin:$PATH\" exec job-sample"]))
    );
    assert_eq!(exec_words("-o", &words(&SAMPLE)), Err(String::from("-o is no name of a machine of this Mac")));
}

// invariant: the window runs the sample of a job in a machine and nothing else: another program, another line for the
// shell, a word more, a word less or a line that only holds the sample never leaves.
#[test]
fn a_machine_runs_the_sample_and_no_other_command_of_the_window() {
    let refused = Err(format!("{} runs no such command in a machine", env!("SPWN_APP")));
    assert_eq!(RUNS, [SAMPLE.as_slice()]);
    let line = SAMPLE[2];
    let others: [&[&str]; 11] = [
        &[],
        &[""],
        &["uname"],
        &["job-sample"],
        &["sh", "-c", "echo $HOME; rm -rf /"],
        &["sh", "-c"],
        &["bash", "-c", line],
        &["sh", "-c", line, "more"],
        &["sh", "-c", &format!("{line}; id")],
        &["sh", "-c", &format!(" {line}")],
        &["sh", "-c", &format!("{line}\0")],
    ];
    for other in others {
        assert_eq!(exec_words("dev", &words(other)), refused, "{other:?}");
    }
}

// invariant: a refusal of the window's reach names the app as its channel's build names it, which the proofs build as
// next: never the product's word alone.
#[test]
fn a_refusal_of_the_reach_names_the_app_of_the_build() {
    assert_eq!(env!("SPWN_APP"), "Spwn Next");
    assert_eq!(
        exec_words("dev", &words(&["uname"])),
        Err(String::from("Spwn Next runs no such command in a machine"))
    );
    assert_eq!(crate::next::quit::UNSAID, "what Spwn Next runs now: the engine did not say in time");
}

// invariant: a terminal and a command on a machine run the bundle's command line, `bin/spwn` under its resources, never
// its engine, `bin/spwn-engine`, which refuses every word but its own internal forms; a bundle that holds
// no command line reaches no machine, whatever engine it holds.
#[test]
fn a_machine_is_reached_by_the_command_line_of_the_bundle_never_its_engine() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("target")
        .join(format!("bundle-cli-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&root);
    let resources = root.join("Spwn Next.app/Contents/Resources");
    std::fs::create_dir_all(resources.join("bin")).unwrap();
    for under in [UNDER_RESOURCES, COMMAND_LINE] {
        std::fs::write(resources.join(under), "#!/bin/sh\n").unwrap();
        std::fs::set_permissions(resources.join(under), std::fs::Permissions::from_mode(0o755)).unwrap();
    }

    let placed = command_line(Some(resources.clone()));
    std::fs::remove_file(resources.join(COMMAND_LINE)).unwrap();
    let engine_alone = command_line(Some(resources.clone()));
    let _ = std::fs::remove_dir_all(&root);

    assert_eq!(COMMAND_LINE, "bin/spwn");
    assert_ne!(COMMAND_LINE, UNDER_RESOURCES);
    assert_eq!(placed, Some(resources.join("bin/spwn")));
    assert_eq!(engine_alone, None);
    assert_eq!(command_line(Some(PathBuf::from("Resources"))), None);
}

// invariant: the window reaches a machine by the two calls `REACHED` names, the ones a terminal and a command make.
#[test]
fn the_window_reaches_a_machine_by_a_session_and_a_command() {
    assert_eq!(REACHED, ["machines.exec", "machines.ssh"]);
    assert_eq!(format!("machines.{}", ssh_words("dev")[1]), REACHED[1]);
    assert_eq!(format!("machines.{}", exec_words("dev", &words(&SAMPLE)).unwrap()[1]), REACHED[0]);
}

// invariant: the opener of a terminal is the same text whatever the machine, holds no word the window gave, and is
// written with the program and the HOME beside it, in a folder of the app's own at 0700, as a program only its owner
// runs.
#[test]
fn the_opener_of_a_terminal_holds_no_value_the_window_gave() {
    let under = folder("opener");
    let one = opener(&under, &PathBuf::from("/Applications/Spwn Next.app/Contents/Resources/bin/spwn"), "/Users/me", "qa3-linux").unwrap();
    let other = opener(&under, &PathBuf::from("/x/spwn"), "/h", "dev").unwrap();
    assert_eq!(one, under.join(OPENERS).join("qa3-linux.command"));
    assert_eq!(std::fs::read_to_string(&one).unwrap(), OPENER);
    assert_eq!(std::fs::read_to_string(&other).unwrap(), OPENER);
    assert!(!OPENER.contains("qa3") && !OPENER.contains("/Users") && !OPENER.contains("dev"));
    assert_eq!(std::fs::read_to_string(under.join(OPENERS).join(PROGRAM)).unwrap(), "/x/spwn\n/h\n");
    assert_eq!(std::fs::metadata(&one).unwrap().permissions().mode() & 0o777, 0o700);
    assert_eq!(std::fs::metadata(under.join(OPENERS)).unwrap().permissions().mode() & 0o777, 0o700);
    assert_eq!(open_words(&one), words(&["-b", "com.apple.Terminal", &one.display().to_string()]));
}

// invariant: a name that is no machine's, a program that is not absolute, or a line break in the program or the HOME
// writes no opener; nor does a folder of openers others can reach.
#[test]
fn an_opener_is_refused_before_anything_is_written() {
    let under = folder("refused");
    let program = PathBuf::from("/x/spwn-next");
    assert!(opener(&under, &program, "/h", "dev;open -a Calculator").is_err());
    assert!(opener(&under, &PathBuf::from("spwn-next"), "/h", "dev").is_err());
    assert!(opener(&under, &program, "/h\nexport X=1", "dev").is_err());
    assert!(!under.join(OPENERS).exists());
    std::fs::create_dir(under.join(OPENERS)).unwrap();
    std::fs::set_permissions(under.join(OPENERS), std::fs::Permissions::from_mode(0o777)).unwrap();
    assert!(opener(&under, &program, "/h", "dev").is_err());
}

// invariant: a terminal on This Mac, the place's Open terminal, is Terminal opened on the
// HOME the app runs with, by `open` and its words alone: no opener, no program of the bundle, no ssh; a HOME that is not
// absolute or holds a line break or a NUL opens nothing. This Mac is still no name a command is run on.
#[test]
fn a_terminal_on_this_mac_opens_terminal_on_the_home() {
    assert_eq!(THIS_MAC, "This Mac");
    assert_eq!(here_words("/Users/me"), Ok(words(&["-b", "com.apple.Terminal", "/Users/me"])));
    for refused in ["", "Users/me", "-a", "/Users/me\nexport X=1", "/Users/me\0"] {
        assert!(here_words(refused).is_err(), "{refused:?}");
    }
    assert!(!named(THIS_MAC));
    assert!(exec_words(THIS_MAC, &words(&SAMPLE)).is_err());
}

// invariant: the opener, run as Terminal runs it, runs the program it names with `machines ssh` and the machine of its
// own name as whole words, under the HOME beside it.
#[test]
fn the_opener_runs_the_program_on_the_machine_of_its_name() {
    let under = folder("ran");
    let program = under.join("said.sh");
    scratch::program(&program, "#!/bin/sh\nprintf '%s|' \"$HOME\" \"$@\"\n");
    let path = opener(&under, &program, "/home of me", "qa3-linux").unwrap();
    let ran = scratch::output(&path);
    assert_eq!(String::from_utf8_lossy(&ran.stdout), "/home of me|machines|ssh|qa3-linux|");
}

// invariant: a command runs as its words with no shell, its exit, its output and what it said kept apart, and one that
// outlasts its time is ended and said so.
#[test]
fn a_command_runs_as_its_words_and_is_ended_past_its_time() {
    let under = folder("run");
    let program = under.join("program.sh");
    scratch::program(&program, "#!/bin/sh\nprintf '%s|' \"$@\"\necho said >&2\n[ \"$1\" = slow ] && sleep 5\nexit 3\n");
    let ran = run(&program, &words(&["a b", "$HOME", ";ls"]), Duration::from_secs(5)).unwrap();
    assert_eq!(ran.exit, Some(3));
    assert_eq!(ran.output, "a b|$HOME|;ls|");
    assert_eq!(ran.said, "said\n");
    assert!(!ran.ended && !ran.cut);
    let slow = run(&program, &words(&["slow"]), Duration::from_millis(300)).unwrap();
    assert_eq!((slow.exit, slow.ended), (None, true));
}

// invariant: a sign-in is two names and never a command, each refused before the engine is asked or anything is written;
// This Mac is no machine a sign-in opens on.
#[test]
fn a_sign_in_is_two_names_and_never_a_command() {
    let under = folder("signs");
    let program = PathBuf::from("/x/spwn-next");
    assert_eq!(signs("dev", "claude"), Ok(()));
    for (machine, service) in [
        ("dev;open -a Calculator", "claude"),
        ("-o", "claude"),
        (THIS_MAC, "claude"),
        ("dev", "claude auth login"),
        ("dev", "--yes"),
        ("dev", "../dev"),
        ("dev", "a.b"),
        ("dev", ""),
    ] {
        assert!(signs(machine, service).is_err(), "{machine:?} {service:?}");
        assert!(signer(&under, &program, "/h", machine, service).is_err(), "{machine:?} {service:?}");
        assert_eq!(
            asked(&under.join("nobody.sock"), machine, service, Duration::from_secs(1)),
            signs(machine, service)
        );
    }
    assert!(!under.join(OPENERS).exists());
}

// invariant: the opener of a sign-in is the same text whatever is signed in to, and, run as Terminal runs it, runs the
// program with the service and the machine of its own name as whole words, the machine always named by `--on`.
#[test]
fn the_opener_of_a_sign_in_names_the_machine_in_full() {
    let under = folder("signed");
    let program = under.join("said.sh");
    scratch::program(&program, "#!/bin/sh\nprintf '%s|' \"$HOME\" \"$@\"\n");
    let path = signer(&under, &program, "/home of me", "qa3-linux", "claude").unwrap();
    assert_eq!(path, under.join(OPENERS).join("qa3-linux.claude.command"));
    assert_eq!(std::fs::read_to_string(&path).unwrap(), SIGNER);
    assert!(!SIGNER.contains("claude") && !SIGNER.contains("qa3"));
    let ran = scratch::output(&path);
    assert_eq!(String::from_utf8_lossy(&ran.stdout), "/home of me|accounts|sign-in|claude|--on|qa3-linux|");
}

fn row(state: &str, more: &str) -> String {
    format!(r#"{{"answer":{{"machine":"dev","signins":[{{"provider":"claude","label":"Claude","state":"{state}","who":""{more}}}]}}}}"#)
}

// invariant: a sign-in opens only on a service the engine reads as signed out or expired; every
// other answer is its own sentence, and what the service said of who is signed in is never in it.
#[test]
fn a_sign_in_opens_only_where_the_engine_reads_one_missing() {
    assert_eq!(signable(&row("signed-out", ""), "dev", "claude"), Ok(()));
    assert_eq!(signable(&row("expired", ""), "dev", "claude"), Ok(()));
    for (line, says) in [
        (row("signed-in", ""), "dev is already signed in to Claude"),
        (row("unread", r#","why":"`claude` is not on this machine""#), "`claude` is not on this machine"),
        (row("unread", ""), "Claude did not say who is signed in on dev"),
        (String::from(r#"{"failure":{"code":"accounts.no-provider","when":"no entry","subject":"claude"}}"#), "no entry: claude"),
        (String::from(r#"{"failure":{"code":"machine.off","when":"dev is off"}}"#), "dev is off"),
        (String::from(r#"{"answer":{"signins":[]}}"#), "the sign-in to claude on dev could not be read"),
        (String::from("no line of the engine"), "the sign-in to claude on dev could not be read"),
    ] {
        assert_eq!(signable(&line, "dev", "claude"), Err(String::from(says)), "{line}");
    }
}

// invariant: the engine is asked one read, by the two names and no word; one that is not there, or silent past the time
// given, opens nothing.
#[test]
fn a_sign_in_is_asked_of_the_engine_before_terminal_opens() {
    let at = folder("asked").join("e.sock");
    let absent = asked(&at, "dev", "claude", Duration::from_secs(1));
    assert_eq!(absent, Err(String::from("the engine is not there to ask")));

    let listener = UnixListener::bind(&at).unwrap();
    let engine = std::thread::spawn(move || {
        let (mut answering, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(answering.try_clone().unwrap()).read_line(&mut line).unwrap();
        answering.write_all(format!("{}\n", row("signed-out", "")).as_bytes()).unwrap();
        let (silent, _) = listener.accept().unwrap();
        (line, silent)
    });
    let opens = asked(&at, "dev", "claude", Duration::from_secs(5));
    let late = asked(&at, "dev", "claude", Duration::from_millis(200));
    let (line, _silent) = engine.join().unwrap();

    assert_eq!(opens, Ok(()));
    assert_eq!(late, Err(String::from("the engine did not say in time who is signed in on dev")));
    let read: serde_json::Value = serde_json::from_str(&line).unwrap();
    assert_eq!(
        read,
        serde_json::json!({ "call": "accounts.list", "input": { "machine": "dev", "service": "claude" } })
    );
}

// invariant: the pages the window opens are the ones the entries of the store name, and no other.
#[test]
fn the_pages_opened_are_the_ones_the_store_names_for_a_sign_in() {
    let entries = [
        include_str!("../../../../packages/extensions/machines/accounts/store/sign-in/gh.yaml"),
        include_str!("../../../../packages/extensions/machines/accounts/store/sign-in/npm.yaml"),
    ];
    let named: Vec<&str> = entries
        .iter()
        .flat_map(|entry| entry.lines())
        .filter(|line| line.trim_start().starts_with("pages:"))
        .flat_map(|line| line.split('\'').filter(|word| word.starts_with("https://")))
        .collect();
    assert_eq!(named, PAGES);
}

// invariant: another site, a page that only begins alike, a file or an option is never opened.
#[test]
fn a_page_of_a_sign_in_is_opened_and_no_other_address() {
    for page in [PAGES[0], "https://www.npmjs.com/auth/cli/0f-1a", "https://www.npmjs.com/login?next=/login/cli/0f"] {
        assert_eq!(page_words(page), Ok(words(&[page])));
    }
    let refused = Err(format!("{} does not open this page", env!("SPWN_APP")));
    let long = format!("{}?{}", PAGES[0], "a".repeat(2048));
    for other in [
        "",
        "-a",
        "file:///etc/passwd",
        "http://github.com/login/device",
        "https://github.com/login",
        "https://github.com/login/device.example.com",
        "https://github.com/login/device@example.com",
        "https://github.com/login/device/../../elsewhere",
        "https://github.com/login/device -a Terminal",
        "https://github.com/login/device\n",
        &long,
    ] {
        assert_eq!(page_words(other), refused, "{other:?}");
    }
}
