use std::io::{BufRead, BufReader, Write};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::UnixListener;
use std::path::PathBuf;
use std::time::Duration;

use super::{
    asked, command_line, exec_words, here_words, named, open_words, opener, page_words, run, signable, signer, signs,
    COMMAND_LINE, OPENERS, PAGES, PROGRAM, RUNS, THIS_MAC,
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

#[test]
fn a_machine_is_reached_by_a_name_a_machine_holds() {
    // Given - two guest names, a name at the length limit and invalid spellings
    let longest = "a".repeat(63);
    let too_long = "a".repeat(64);

    // Then - only lowercase machine names up to 63 bytes are usable
    assert!(named(&longest));
    assert!(named("qa3-linux"));
    assert!(named("0dev"));
    for refused in ["", "-rf", "Dev", "dev name", "dev;rm", "../dev", "dev\n", "$(dev)", &too_long] {
        assert!(!named(refused), "{refused:?}");
    }
}

// value: the sample of a job, the one command of the window.
const SAMPLE: [&str; 3] = ["sh", "-c", "PATH=\"$HOME/.local/bin:$PATH\" exec job-sample"];

#[test]
fn a_session_and_a_command_are_the_words_of_the_command_line() {
    // Given - a job sample for dev and a name that looks like an option
    let sample = words(&SAMPLE);

    // Then - SSH and exec keep their argument boundaries and the option is refused
    assert_eq!(ssh_words("dev"), words(&["machines", "ssh", "dev"]));
    assert_eq!(
        exec_words("dev", &sample),
        Ok(words(&["machines", "exec", "dev", "--", "sh", "-c", "PATH=\"$HOME/.local/bin:$PATH\" exec job-sample"]))
    );
    assert_eq!(exec_words("-o", &sample), Err(String::from("-o is no name of a machine of this Mac")));
}

#[test]
fn a_machine_runs_the_sample_and_no_other_command_of_the_window() {
    // Given - a job sample with changes to the interpreter, words or command line
    let refused = Err(format!("{} runs no such command in a machine", env!("SPWN_APP")));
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

    // Then - the sample is the sole allowed command and every variation is refused
    assert_eq!(RUNS, [SAMPLE.as_slice()]);
    for other in others {
        assert_eq!(exec_words("dev", &words(other)), refused, "{other:?}");
    }
}

#[test]
fn a_refusal_of_the_reach_names_the_app_of_the_build() {
    // Given - a Spwn Next build asked to run an unsupported command
    let refused = exec_words("dev", &words(&["uname"]));

    // Then - both the refusal and the quit timeout identify this channel
    assert_eq!(env!("SPWN_APP"), "Spwn Next");
    assert_eq!(refused, Err(String::from("Spwn Next runs no such command in a machine")));
    assert_eq!(crate::next::quit::UNSAID, "what Spwn Next runs now: the engine did not say in time");
}

#[test]
fn a_machine_is_reached_by_the_command_line_of_the_bundle_never_its_engine() {
    // Given - a bundle with the CLI and the engine installed side by side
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

    // When - the window looks for the CLI before and after its removal
    let placed = command_line(Some(resources.clone()));
    std::fs::remove_file(resources.join(COMMAND_LINE)).unwrap();
    let engine_alone = command_line(Some(resources.clone()));
    let _ = std::fs::remove_dir_all(&root);

    // Then - only the original absolute path works, even if the engine remains
    assert_eq!(COMMAND_LINE, "bin/spwn");
    assert_ne!(COMMAND_LINE, UNDER_RESOURCES);
    assert_eq!(placed, Some(resources.join("bin/spwn")));
    assert_eq!(engine_alone, None);
    assert_eq!(command_line(Some(PathBuf::from("Resources"))), None);
}

#[test]
fn the_window_reaches_a_machine_by_a_session_and_a_command() {
    // Given - a terminal session and a job sample on dev
    let terminal = ssh_words("dev");
    let sample = exec_words("dev", &words(&SAMPLE)).unwrap();

    // Then - only machines.exec and machines.ssh are reachable through the window
    assert_eq!(REACHED, ["machines.exec", "machines.ssh"]);
    assert_eq!(format!("machines.{}", terminal[1]), REACHED[1]);
    assert_eq!(format!("machines.{}", sample[1]), REACHED[0]);
}

#[test]
fn the_opener_of_a_terminal_holds_no_value_the_window_gave() {
    // Given - a private folder for two terminal sessions
    let under = folder("opener");

    // When - two machines with different programs and homes get openers
    let one = opener(&under, &PathBuf::from("/Applications/Spwn Next.app/Contents/Resources/bin/spwn"), "/Users/me", "qa3-linux").unwrap();
    let other = opener(&under, &PathBuf::from("/x/spwn"), "/h", "dev").unwrap();
    let script = std::fs::read_to_string(&one).unwrap();

    // Then - each private opener uses the same script and Terminal receives just its path
    assert_eq!(one, under.join(OPENERS).join("qa3-linux.command"));
    assert_eq!(std::fs::read_to_string(&other).unwrap(), script);
    assert!(!script.contains("qa3") && !script.contains("/Users") && !script.contains("dev"));
    assert_eq!(std::fs::read_to_string(under.join(OPENERS).join(PROGRAM)).unwrap(), "/x/spwn\n/h\n");
    assert_eq!(std::fs::metadata(&one).unwrap().permissions().mode() & 0o777, 0o700);
    assert_eq!(std::fs::metadata(under.join(OPENERS)).unwrap().permissions().mode() & 0o777, 0o700);
    assert_eq!(open_words(&one), words(&["-b", "com.apple.Terminal", &one.display().to_string()]));
}

#[test]
fn an_opener_is_refused_before_anything_is_written() {
    // Given - an empty folder for openers and an absolute CLI path
    let under = folder("refused");
    let program = PathBuf::from("/x/spwn-next");

    // Then - invalid names, paths, home directories and shared folders leave no opener
    assert_eq!(
        opener(&under, &program, "/h", "dev;open -a Calculator"),
        Err(String::from("dev;open -a Calculator is no name of a machine of this Mac"))
    );
    let invalid = Err(String::from("the bundle's command line or the HOME cannot be handed to a terminal"));
    assert_eq!(opener(&under, &PathBuf::from("spwn-next"), "/h", "dev"), invalid);
    assert_eq!(opener(&under, &program, "/h\nexport X=1", "dev"), invalid);
    assert!(!under.join(OPENERS).exists());
    std::fs::create_dir(under.join(OPENERS)).unwrap();
    std::fs::set_permissions(under.join(OPENERS), std::fs::Permissions::from_mode(0o777)).unwrap();
    assert_eq!(
        opener(&under, &program, "/h", "dev"),
        Err(String::from("the folder of the terminal's opener is not the app's own"))
    );
    assert_eq!(std::fs::read_dir(under.join(OPENERS)).unwrap().count(), 0);
}

#[test]
fn a_terminal_on_this_mac_opens_terminal_on_the_home() {
    // Given - the local Mac selected in the window
    let local = here_words("/Users/me");

    // Then - Terminal opens an absolute home directly and the Mac cannot run a guest command
    assert_eq!(THIS_MAC, "This Mac");
    assert_eq!(local, Ok(words(&["-b", "com.apple.Terminal", "/Users/me"])));
    for refused in ["", "Users/me", "-a", "/Users/me\nexport X=1", "/Users/me\0"] {
        assert_eq!(
            here_words(refused),
            Err(String::from("the HOME of the app cannot be handed to a terminal")),
            "{refused:?}"
        );
    }
    assert!(!named(THIS_MAC));
    assert_eq!(
        exec_words(THIS_MAC, &words(&SAMPLE)),
        Err(String::from("This Mac is no name of a machine of this Mac"))
    );
}

#[test]
fn the_opener_runs_the_program_on_the_machine_of_its_name() {
    // Given - a stand-in CLI that prints its home and arguments
    let under = folder("ran");
    let program = under.join("said.sh");
    scratch::program(&program, "#!/bin/sh\nprintf '%s|' \"$HOME\" \"$@\"\n");

    // When - Terminal runs the opener for qa3-linux
    let path = opener(&under, &program, "/home of me", "qa3-linux").unwrap();
    let ran = scratch::output(&path);

    // Then - the CLI receives the entire home and just the SSH arguments for that guest
    assert!(ran.status.success());
    assert!(ran.stderr.is_empty());
    assert_eq!(String::from_utf8_lossy(&ran.stdout), "/home of me|machines|ssh|qa3-linux|");
}

#[test]
fn a_command_runs_as_its_words_and_is_ended_past_its_time() {
    // Given - a program that reports its arguments, writes to stderr and can stall
    let under = folder("run");
    let program = under.join("program.sh");
    scratch::program(&program, "#!/bin/sh\nprintf '%s|' \"$@\"\necho said >&2\n[ \"$1\" = slow ] && sleep 5\nexit 3\n");

    // When - the window runs it normally and with a short deadline
    let ran = run(&program, &words(&["a b", "$HOME", ";ls"]), Duration::from_secs(5)).unwrap();
    let slow = run(&program, &words(&["slow"]), Duration::from_millis(300)).unwrap();

    // Then - the streams and exit code stay separate and the stalled run times out
    assert_eq!(ran.exit, Some(3));
    assert_eq!(ran.output, "a b|$HOME|;ls|");
    assert_eq!(ran.said, "said\n");
    assert!(!ran.ended && !ran.cut);
    assert_eq!((slow.exit, slow.ended), (None, true));
}

#[test]
fn a_sign_in_is_two_names_and_never_a_command() {
    // Given - a valid guest and service plus inputs that cannot name either
    let under = folder("signs");
    let program = PathBuf::from("/x/spwn-next");

    // Then - all three entry points give the same precise refusal before any opener is written
    assert_eq!(signs("dev", "claude"), Ok(()));
    for (machine, service, message) in [
        ("dev;open -a Calculator", "claude", "dev;open -a Calculator is no name of a machine of this Mac"),
        ("-o", "claude", "-o is no name of a machine of this Mac"),
        (THIS_MAC, "claude", "This Mac is no name of a machine of this Mac"),
        ("dev", "claude auth login", "claude auth login is no name of a service"),
        ("dev", "--yes", "--yes is no name of a service"),
        ("dev", "../dev", "../dev is no name of a service"),
        ("dev", "a.b", "a.b is no name of a service"),
        ("dev", "", " is no name of a service"),
    ] {
        let expected = String::from(message);
        assert_eq!(signs(machine, service), Err(expected.clone()));
        assert_eq!(signer(&under, &program, "/h", machine, service), Err(expected.clone()));
        assert_eq!(
            asked(&under.join("nobody.sock"), machine, service, Duration::from_secs(1)),
            Err(expected)
        );
    }
    assert!(!under.join(OPENERS).exists());
}

#[test]
fn the_opener_of_a_sign_in_names_the_machine_in_full() {
    // Given - a stand-in CLI that prints its home and arguments
    let under = folder("signed");
    let program = under.join("said.sh");
    scratch::program(&program, "#!/bin/sh\nprintf '%s|' \"$HOME\" \"$@\"\n");

    // When - the window creates and runs the sign-in opener for Claude on qa3-linux
    let path = signer(&under, &program, "/home of me", "qa3-linux", "claude").unwrap();
    let script = std::fs::read_to_string(&path).unwrap();
    let ran = scratch::output(&path);

    // Then - the private script stays generic and the CLI receives the full guest name
    assert_eq!(path, under.join(OPENERS).join("qa3-linux.claude.command"));
    let other = signer(&under, &program, "/home of me", "dev", "gh").unwrap();
    assert_eq!(std::fs::read_to_string(other).unwrap(), script);
    assert!(!script.contains("claude") && !script.contains("qa3"));
    assert!(ran.status.success());
    assert!(ran.stderr.is_empty());
    assert_eq!(String::from_utf8_lossy(&ran.stdout), "/home of me|accounts|sign-in|claude|--on|qa3-linux|");
}

fn row(state: &str, more: &str) -> String {
    format!(r#"{{"answer":{{"machine":"dev","signins":[{{"provider":"claude","label":"Claude","state":"{state}","who":""{more}}}]}}}}"#)
}

#[test]
fn a_sign_in_opens_only_where_the_engine_reads_one_missing() {
    // Given - account replies covering signed-out, expired, signed-in, unread and failure states
    let sign_in = |state| signable(&row(state, ""), "dev", "claude");

    // Then - only signed-out and expired allow sign-in and every refusal explains why
    assert_eq!(sign_in("signed-out"), Ok(()));
    assert_eq!(sign_in("expired"), Ok(()));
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

#[test]
fn a_sign_in_is_asked_of_the_engine_before_terminal_opens() {
    // Given - an absent engine, an engine that answers and one that stays silent
    let at = folder("asked").join("e.sock");
    let absent = asked(&at, "dev", "claude", Duration::from_secs(1));

    let listener = UnixListener::bind(&at).unwrap();
    let engine = std::thread::spawn(move || {
        let (mut answering, _) = listener.accept().unwrap();
        let mut line = String::new();
        BufReader::new(answering.try_clone().unwrap()).read_line(&mut line).unwrap();
        answering.write_all(format!("{}\n", row("signed-out", "")).as_bytes()).unwrap();
        let (silent, _) = listener.accept().unwrap();
        (line, silent)
    });

    // When - the window requests the sign-in state of Claude on dev
    let opens = asked(&at, "dev", "claude", Duration::from_secs(5));
    let late = asked(&at, "dev", "claude", Duration::from_millis(200));
    let (line, _silent) = engine.join().unwrap();

    // Then - only the signed-out answer allows opening and the request names both targets
    assert_eq!(absent, Err(String::from("the engine is not there to ask")));
    assert_eq!(opens, Ok(()));
    assert_eq!(late, Err(String::from("the engine did not say in time who is signed in on dev")));
    let read: serde_json::Value = serde_json::from_str(&line).unwrap();
    assert_eq!(
        read,
        serde_json::json!({ "call": "accounts.list", "input": { "machine": "dev", "service": "claude" } })
    );
}

#[test]
fn the_pages_opened_are_the_ones_the_store_names_for_a_sign_in() {
    // Given - the GitHub and npm entries shipped in the sign-in store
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

    // Then - the window allows exactly the pages in those entries
    assert_eq!(named, PAGES);
}

#[test]
fn a_page_of_a_sign_in_is_opened_and_no_other_address() {
    // Given - the GitHub device page and npm paths with a query or a suffix
    let device = "https://github.com/login/device";
    let at_limit = format!("{device}?{}", "a".repeat(2048 - device.len() - 1));
    let long = format!("{at_limit}a");

    // Then - the intended URLs open unchanged and lookalikes, options and oversize inputs fail
    for page in [
        device,
        "https://www.npmjs.com/auth/cli/0f-1a",
        "https://www.npmjs.com/login?next=/login/cli/0f",
        &at_limit,
    ] {
        assert_eq!(page_words(page), Ok(words(&[page])));
    }
    let refused = Err(format!("{} does not open this page", env!("SPWN_APP")));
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
