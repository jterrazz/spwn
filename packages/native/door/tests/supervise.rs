use std::process::{Command, Output, Stdio};

const HELPER: &str = env!("CARGO_BIN_EXE_spwn-supervise");

fn supervised(words: &[&str]) -> Output {
    Command::new(HELPER)
        .args(words)
        .stdin(Stdio::null())
        .output()
        .expect("the helper starts")
}

#[test]
fn a_relative_program_is_refused_and_nothing_runs() {
    // Given - a file that would be created if the relative program ran
    let folder = std::env::temp_dir().join(format!("supervise-relative-{}", std::process::id()));

    // When - the helper receives a program without an absolute path
    let ran = supervised(&["--", "touch", folder.to_str().unwrap_or("")]);

    // Then - it leaves the file absent and exits 125 with the path diagnostic
    assert_eq!(ran.status.code(), Some(125));
    assert_eq!(ran.stdout, b"");
    assert_eq!(ran.stderr, b"spwn-supervise: refused: the program is named from the root\n");
    assert!(!folder.exists());
}

#[test]
fn any_other_form_of_words_is_refused_with_125() {
    // Given - an omitted separator, an unexpected option and no arguments
    let invalid = [vec!["/usr/bin/true"], vec!["-n", "--", "/usr/bin/true"], vec![]];

    // Then - the actual executable returns the usage diagnostic and exit 125 in every case
    for words in invalid {
        let ran = supervised(&words);
        assert_eq!(ran.status.code(), Some(125), "{words:?}");
        assert_eq!(ran.stdout, b"", "{words:?}");
        assert_eq!(ran.stderr, b"spwn-supervise: refused: the helper takes `-- <program> [words]` alone\n", "{words:?}");
    }
}

#[cfg(target_os = "macos")]
#[test]
fn a_helper_that_cannot_open_its_audit_session_starts_nothing_and_exits_125() {
    // Given - a marker that would be created by the launched program
    let marker = std::env::temp_dir().join(format!("supervise-unheld-{}", std::process::id()));

    // When - the Mac refuses the audit session
    let ran = supervised(&["--", "/usr/bin/touch", marker.to_str().unwrap_or("")]);

    // Then - the helper reports the reason, exits 125 and leaves the marker absent
    assert_eq!(ran.status.code(), Some(125));
    assert_eq!(String::from_utf8_lossy(&ran.stderr), "spwn-supervise: refused: setaudit_addr failed\n");
    assert!(!marker.exists());
}

#[cfg(target_os = "linux")]
#[test]
fn a_signal_sudo_does_not_relay_neither_ends_the_helper_nor_its_step() {
    // Given - a step that sends two signals that sudo would leave local
    let ran = supervised(&["--", "/bin/sh", "-c", "kill -VTALRM $PPID; kill -XCPU $PPID; sleep 0.2; echo alive"]);

    // Then - the step prints its final line and exits successfully
    assert_eq!((ran.status.code(), String::from_utf8_lossy(&ran.stdout).into_owned()), (Some(0), String::from("alive\n")));
}

// value: a step whose one thread is held in vfork by a child that never execs, so it never stands stopped: perl calls
// clone with CLONE_VM, CLONE_VFORK and SIGCHLD, as vfork does, and says the parent's pid then the child's.
#[cfg(target_os = "linux")]
const HELD_IN_VFORK: &str = r#"use POSIX; $| = 1; my ($clone, $getpid) = (POSIX::uname())[4] eq "aarch64" ? (220, 172) : (56, 39); print "$$\n"; if (syscall($clone, 0x4111, 0, 0, 0, 0) == 0) { print syscall($getpid), "\n"; sleep 600; POSIX::_exit(0); } sleep 600;"#;

#[cfg(target_os = "linux")]
#[test]
fn a_parent_held_in_vfork_that_never_stops_is_killed_with_its_child() {
    // Given - a running helper with a parent waiting for its child in vfork
    let mut helper = Command::new(HELPER)
        .args(["--", "/usr/bin/perl", "-e", HELD_IN_VFORK])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .spawn()
        .expect("the helper starts");
    let mut out = std::io::BufReader::new(helper.stdout.take().expect("its output"));
    let mut pids = Vec::new();
    while pids.len() < 2 {
        let mut line = String::new();
        if std::io::BufRead::read_line(&mut out, &mut line).unwrap_or(0) == 0 {
            break;
        }
        if let Ok(pid) = line.split_whitespace().last().unwrap_or("").parse::<i32>() {
            pids.push(pid);
        }
    }

    // When - the helper receives an interrupt
    unsafe {
        libc::kill(helper.id() as i32, libc::SIGUSR1);
    }
    let code = helper.wait().expect("the helper ends").code();

    // Then - both processes are gone and the helper reports the interrupt
    assert_eq!((code, pids.len(), pids.iter().all(|&pid| gone(pid))), (Some(128 + libc::SIGUSR1), 2, true));
}

#[cfg(target_os = "linux")]
fn gone(pid: i32) -> bool {
    unsafe { libc::kill(pid, 0) != 0 }
}

#[cfg(target_os = "linux")]
#[test]
fn the_helper_exits_with_the_steps_code_or_128_plus_its_signal() {
    // Given - one step that exits with code 3 and another ended by a signal
    let codes = [
        supervised(&["--", "/bin/sh", "-c", "exit 3"]).status.code(),
        supervised(&["--", "/bin/sh", "-c", "kill -USR1 $$"]).status.code(),
    ];

    // Then - the helper preserves the code and reports the signal as 128 plus its number
    assert_eq!(codes, [Some(3), Some(128 + libc::SIGUSR1)]);
}

#[cfg(target_os = "linux")]
#[test]
fn what_a_step_left_at_its_end_is_ended_and_counted() {
    // Given - a step that prints the identifier of its background child and exits
    let ran = supervised(&["--", "/bin/sh", "-c", "sleep 60 & echo $!"]);
    let left: i32 = String::from_utf8_lossy(&ran.stdout).trim().parse().unwrap_or(0);

    // Then - the helper counts one leftover process, removes it and preserves the successful exit
    assert_eq!(ran.status.code(), Some(0));
    assert_eq!(
        String::from_utf8_lossy(&ran.stderr),
        "spwn-supervise: ended 1 processes the step left\n"
    );
    assert!(left > 0 && gone(left));
}

#[cfg(target_os = "linux")]
#[test]
fn an_interrupt_ends_a_double_forked_descendant_that_ignores_sigterm() {
    // Given - a detached descendant that ignores ordinary termination
    let mut helper = Command::new(HELPER)
        .args([
            "--",
            "/bin/sh",
            "-c",
            "(setsid sh -c 'trap \"\" TERM; echo $$; exec sleep 60' &); trap '' TERM; sleep 60",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .spawn()
        .expect("the helper starts");
    let mut line = String::new();
    std::io::BufRead::read_line(
        &mut std::io::BufReader::new(helper.stdout.take().expect("its output")),
        &mut line,
    )
    .expect("the descendant says its pid");
    let descendant: i32 = line.trim().parse().unwrap_or(0);

    // When - the helper receives an interrupt
    unsafe {
        libc::kill(helper.id() as i32, libc::SIGUSR1);
    }
    let code = helper.wait().expect("the helper ends").code();

    // Then - the descendant is gone and the helper exits with the interrupt code
    assert_eq!(code, Some(128 + libc::SIGUSR1));
    assert!(descendant > 0 && gone(descendant));
}
