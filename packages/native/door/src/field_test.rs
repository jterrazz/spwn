use crate::field;

#[test]
fn an_empty_reason_is_refused_before_asking_the_console() {
    // Given - an empty prompt reason
    let reason = "";

    // Then - the console returns access denied without opening the field
    // Safety: the empty reason is rejected before the native field can be opened.
    assert_eq!(unsafe { field::read(reason) }, Err(libc::EACCES));
}
