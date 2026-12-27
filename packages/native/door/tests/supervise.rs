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
    let folder = std::env::temp_dir().join(format!("supervise-relative-{}", std::process::id()));

    let ran = supervised(&["--", "touch", folder.to_str().unwrap_or("")]);

    assert_eq!(ran.status.code(), Some(125));
    assert!(String::from_utf8_lossy(&ran.stderr).starts_with("spwn-supervise: refused: "));
    assert!(!folder.exists());
}

#[test]
fn any_other_form_of_words_is_refused_with_125() {
    let codes: Vec<Option<i32>> = [vec!["/usr/bin/true"], vec!["-n", "--", "/usr/bin/true"], vec![]]
        .iter()
        .map(|words| supervised(words).status.code())
        .collect();

    assert_eq!(codes, [Some(125); 3]);
}

#[cfg(target_os = "macos")]
#[test]
fn a_helper_that_cannot_open_its_audit_session_starts_nothing_and_exits_125() {
    let marker = std::env::temp_dir().join(format!("supervise-unheld-{}", std::process::id()));

    let ran = supervised(&["--", "/usr/bin/touch", marker.to_str().unwrap_or("")]);

    assert_eq!(ran.status.code(), Some(125));
    assert_eq!(String::from_utf8_lossy(&ran.stderr), "spwn-supervise: refused: setaudit_addr failed\n");
    assert!(!marker.exists());
}

#[cfg(target_os = "linux")]
#[test]
fn a_signal_sudo_does_not_relay_neither_ends_the_helper_nor_its_step() {
    let ran = supervised(&["--", "/bin/sh", "-c", "kill -VTALRM $PPID; kill -XCPU $PPID; sleep 0.2; echo alive"]);

    assert_eq!((ran.status.code(), String::from_utf8_lossy(&ran.stdout).into_owned()), (Some(0), String::from("alive\n")));
}

// value: a step whose one thread is held in vfork by a child that never execs, so it never stands stopped: perl calls
// clone with CLONE_VM, CLONE_VFORK and SIGCHLD, as vfork does, and says the parent's pid then the child's.
#[cfg(target_os = "linux")]
const HELD_IN_VFORK: &str = r#"use POSIX; $| = 1; my ($clone, $getpid) = (POSIX::uname())[4] eq "aarch64" ? (220, 172) : (56, 39); print "$$\n"; if (syscall($clone, 0x4111, 0, 0, 0, 0) == 0) { print syscall($getpid), "\n"; sleep 600; POSIX::_exit(0); } sleep 600;"#;

#[cfg(target_os = "linux")]
#[test]
fn a_parent_held_in_vfork_that_never_stops_is_killed_with_its_child() {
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

    unsafe {
        libc::kill(helper.id() as i32, libc::SIGUSR1);
    }
    let code = helper.wait().expect("the helper ends").code();

    assert_eq!((code, pids.len(), pids.iter().all(|&pid| gone(pid))), (Some(128 + libc::SIGUSR1), 2, true));
}

#[cfg(target_os = "linux")]
fn gone(pid: i32) -> bool {
    unsafe { libc::kill(pid, 0) != 0 }
}

#[cfg(target_os = "linux")]
#[test]
fn the_helper_exits_with_the_steps_code_or_128_plus_its_signal() {
    let codes = [
        supervised(&["--", "/bin/sh", "-c", "exit 3"]).status.code(),
        supervised(&["--", "/bin/sh", "-c", "kill -USR1 $$"]).status.code(),
    ];

    assert_eq!(codes, [Some(3), Some(128 + libc::SIGUSR1)]);
}

#[cfg(target_os = "linux")]
#[test]
fn what_a_step_left_at_its_end_is_ended_and_counted() {
    let ran = supervised(&["--", "/bin/sh", "-c", "sleep 60 & echo $!"]);
    let left: i32 = String::from_utf8_lossy(&ran.stdout).trim().parse().unwrap_or(0);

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

    unsafe {
        libc::kill(helper.id() as i32, libc::SIGUSR1);
    }
    let code = helper.wait().expect("the helper ends").code();

    assert_eq!(code, Some(128 + libc::SIGUSR1));
    assert!(descendant > 0 && gone(descendant));
}
