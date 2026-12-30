use crate::{exit_after, exit_of, form, started, Told, FAILED};

#[test]
fn a_sweep_that_gives_up_once_the_step_started_exits_137() {
    // Given - a cleanup error after launch and a step that ends with code 4
    let exits = [
        exit_after(started(Err("the processes of the step could not all be ended"))),
        exit_after(started(Ok(Told::Ended(4 << 8)))),
    ];

    // Then - incomplete cleanup exits 137 and the other step keeps its own code
    assert_eq!(exits, [137, 4]);
}

#[cfg(target_os = "linux")]
#[test]
fn a_proc_that_does_not_show_the_helper_with_its_parent_refuses_it() {
    // Given - a missing process record, an unrelated parent and the expected parent
    use crate::system::{shows, stat_of};

    let shown = [
        shows(None, 7),
        shows(stat_of(b"9 (spwn-supervise) S 8 9 9"), 7),
        shows(stat_of(b"9 (spwn-supervise) S 7 9 9"), 7),
    ];

    // Then - only the entry naming the expected parent is accepted
    assert_eq!(shown, [false, false, true]);
}

#[cfg(target_os = "linux")]
#[test]
fn a_stat_line_is_read_past_a_name_that_holds_spaces_and_brackets() {
    // Given - process names containing spaces and brackets, plus a truncated record
    let read = [
        crate::system::stat_of(b"42 (a ) T b) T 7 42 42 0 -1"),
        crate::system::stat_of(b"43 (sleep) Z 1 43 43"),
        crate::system::stat_of(b"44 (x)"),
    ];

    // Then - complete records yield the correct state and parent and the truncated one yields none
    assert_eq!(read, [Some((b'T', 7)), Some((b'Z', 1)), None]);
}

#[test]
fn the_helper_takes_its_program_after_two_dashes_alone() {
    // Given - a valid invocation alongside missing, misplaced and incomplete separators
    let taken = form(&[b"spwn-supervise", b"--", b"/usr/bin/id", b"-u"]);
    let refused = [
        form(&[b"spwn-supervise", b"/usr/bin/id"]),
        form(&[b"spwn-supervise", b"-n", b"--", b"/usr/bin/id"]),
        form(&[b"spwn-supervise", b"--"]),
        form(&[b"spwn-supervise"]),
    ];

    // Then - the program starts at index two or the helper returns the exact usage error
    assert_eq!(taken, Ok(2));
    assert_eq!(refused, [Err("the helper takes `-- <program> [words]` alone"); 4]);
}

#[test]
fn a_relative_program_is_refused() {
    // Given - a bare name, a relative file name and an empty program
    let refused = [
        form(&[b"spwn-supervise", b"--", b"id"]),
        form(&[b"spwn-supervise", b"--", b"./id"]),
        form(&[b"spwn-supervise", b"--", b""]),
    ];

    // Then - each is refused with the absolute path requirement
    assert_eq!(refused, [Err("the program is named from the root"); 3]);
}

#[test]
fn the_exit_is_the_steps_code_or_128_plus_the_signal_that_ended_it() {
    // Given - two ordinary wait statuses and two termination signals
    let exits = [exit_of(0), exit_of(3 << 8), exit_of(libc::SIGTERM), exit_of(libc::SIGKILL)];

    // Then - ordinary exit codes are preserved and signals add 128
    assert_eq!(exits, [0, 3, 143, 137]);
}

#[test]
fn an_interrupt_exits_128_plus_the_signal_told_and_a_failed_call_exits_125() {
    // Given - two interruptions, a normal exit and a failure before launch
    let exits = [
        exit_after(Ok(Told::Signal(libc::SIGTERM))),
        exit_after(Ok(Told::Signal(libc::SIGUSR1))),
        exit_after(Ok(Told::Ended(5 << 8))),
        exit_after(Err("prctl(PR_SET_CHILD_SUBREAPER) failed")),
    ];

    // Then - the exit code distinguishes a signal, the step result and a helper failure
    assert_eq!(exits, [143, 128 + libc::SIGUSR1, 5, FAILED]);
    assert_eq!(FAILED, 125);
}
