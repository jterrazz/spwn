use std::cell::{Cell, RefCell};
use std::time::Duration;

use super::{capped, measure, worded, Shown, HARD_CAP};

#[test]
fn a_release_reads_no_word_of_its_launch_and_a_development_build_reads_them_all() {
    let started = || {
        ["spwn-next", "--source", "demo"]
            .iter()
            .map(|word| word.to_string())
    };
    assert!(worded(false, started()).is_empty());
    assert_eq!(worded(true, started()), vec!["--source", "demo"]);
}

#[test]
fn a_launch_is_sized_by_the_number_after_its_flag_and_by_nothing_else() {
    let words: Vec<String> = [
        "--page",
        "machine/overview",
        "--width",
        "1180",
        "--height",
        "tall",
    ]
    .iter()
    .map(|word| word.to_string())
    .collect();
    assert_eq!(measure(&words, "--width"), Some(1180.0));
    assert_eq!(measure(&words, "--height"), None);
    assert_eq!(measure(&words, "--depth"), None);
}

#[test]
fn the_window_is_claimed_once() {
    let shown = Shown::default();
    assert!(shown.claim());
    assert!(!shown.claim());
    assert!(!shown.claim());
}

#[test]
fn the_hard_cap_shows_a_window_the_page_never_showed() {
    let shown = Shown::default();
    let waited = RefCell::new(Vec::new());
    let shows = Cell::new(0);
    capped(
        |cap| waited.borrow_mut().push(cap),
        || shown.claim(),
        || shows.set(shows.get() + 1),
    );
    assert_eq!(*waited.borrow(), vec![HARD_CAP]);
    assert_eq!(shows.get(), 1);
}

#[test]
fn the_hard_cap_shows_nothing_once_the_page_showed_it() {
    let shown = Shown::default();
    assert!(shown.claim());
    let shows = Cell::new(0);
    capped(|_| {}, || shown.claim(), || shows.set(shows.get() + 1));
    assert_eq!(shows.get(), 0);
}

#[test]
fn the_hard_cap_comes_after_the_pages_own() {
    assert!(HARD_CAP > Duration::from_millis(800));
    assert!(HARD_CAP <= Duration::from_secs(2));
}
