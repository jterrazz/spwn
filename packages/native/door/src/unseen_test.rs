use crate::enclave;
use crate::enclave_test::{asked, on_a_marked_guest};

// invariant: the sheet is asked only on a guest marked for proofs, over ssh, where nobody can be shown one: on a Mac
// with a screen it would stand before its owner, and on a runner of GitHub it would wait for a person.
#[test]
#[ignore = "runs on a marked guest alone, one with no session open, by make guest-unseen"]
fn a_sheet_nobody_can_see_answers_that_nobody_is_there() {
    // Given - an explicitly marked guest with no console session
    on_a_marked_guest();

    // Then - the prompt reports that nobody is available
    assert_eq!(asked("let phone in"), Some(enclave::ABSENT));
}
