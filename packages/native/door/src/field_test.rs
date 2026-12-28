use crate::field;

#[test]
fn an_empty_reason_is_refused_before_asking_the_console() {
    // Safety: the empty reason is rejected before the native field can be opened.
    assert_eq!(unsafe { field::read("") }, Err(libc::EACCES));
}
