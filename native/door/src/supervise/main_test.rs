use crate::{exit_after, exit_of, form, Told, FAILED};

#[test]
fn the_helper_takes_its_program_after_two_dashes_alone() {
    let taken = form(&[b"spwn-supervise", b"--", b"/usr/bin/id", b"-u"]);
    let refused = [
        form(&[b"spwn-supervise", b"/usr/bin/id"]),
        form(&[b"spwn-supervise", b"-n", b"--", b"/usr/bin/id"]),
        form(&[b"spwn-supervise", b"--"]),
        form(&[b"spwn-supervise"]),
    ];

    assert_eq!(taken, Ok(2));
    assert!(refused.iter().all(Result::is_err));
}

#[test]
fn a_relative_program_is_refused() {
    let refused = [
        form(&[b"spwn-supervise", b"--", b"id"]),
        form(&[b"spwn-supervise", b"--", b"./id"]),
        form(&[b"spwn-supervise", b"--", b""]),
    ];

    assert_eq!(refused, [Err("the program is named from the root"); 3]);
}

#[test]
fn the_exit_is_the_steps_code_or_128_plus_the_signal_that_ended_it() {
    let exits = [exit_of(0), exit_of(3 << 8), exit_of(libc::SIGTERM), exit_of(libc::SIGKILL)];

    assert_eq!(exits, [0, 3, 143, 137]);
}

#[test]
fn an_interrupt_exits_128_plus_the_signal_told_and_a_failed_call_exits_125() {
    let exits = [
        exit_after(Ok(Told::Signal(libc::SIGTERM))),
        exit_after(Ok(Told::Signal(libc::SIGUSR1))),
        exit_after(Ok(Told::Ended(5 << 8))),
        exit_after(Err("prctl(PR_SET_CHILD_SUBREAPER) failed")),
    ];

    assert_eq!(exits, [143, 128 + libc::SIGUSR1, 5, FAILED]);
    assert_eq!(FAILED, 125);
}
