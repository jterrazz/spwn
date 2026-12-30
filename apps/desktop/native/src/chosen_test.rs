use super::{chosen_set, named, read};
use serde_json::{json, to_value};

#[test]
fn each_choice_is_read_under_its_own_name() {
    // Given - the stored name of each disabled switch and what the window should display
    let cases = [
        (None, json!({ "menu-bar": true, "act-ended": true, "need": true })),
        (Some("menu-bar"), json!({ "menu-bar": false, "act-ended": true, "need": true })),
        (Some("act-ended"), json!({ "menu-bar": true, "act-ended": false, "need": true })),
        (Some("need"), json!({ "menu-bar": true, "act-ended": true, "need": false })),
    ];
    for (off, expected) in cases {
        // When - the window reads the preferences
        let chosen = read(&|name| Some(name) != off);

        // Then - only that switch is off in the reply to the page
        assert_eq!(to_value(chosen).unwrap(), expected, "{off:?}");
    }
}

#[test]
fn the_window_accepts_each_switch_shown_in_settings() {
    // Given - the names sent by the settings panel
    let switches = ["menu-bar", "act-ended", "need"];

    // Then - a request to change any of them passes the native name check
    for name in switches {
        assert!(named(name), "{name:?}");
    }
}

#[test]
fn a_name_that_is_no_choice_is_refused() {
    // Given - unknown keys, including a system preference and misspelled switches
    let unknown = ["", "menu_bar", "needs-left", "AppleLanguages", "need "];

    // Then - the command refuses each key by name
    for name in unknown {
        assert_eq!(chosen_set(String::from(name), false), Err(format!("{name} is no choice of this window")));
    }
}
