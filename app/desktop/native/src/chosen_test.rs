use super::{chosen_set, named, read, Chosen, ICON};

#[test]
fn each_choice_is_read_under_its_own_name() {
    for off in [ICON, "act-ended", "need"] {
        let chosen = read(&|name| name != off);
        assert_eq!(
            chosen,
            Chosen { menu_bar: off != ICON, act_ended: off != "act-ended", need: off != "need" }
        );
    }
    assert_eq!(
        serde_json::to_value(read(&|_| true)).unwrap(),
        serde_json::json!({ "menu-bar": true, "act-ended": true, "need": true })
    );
}

// invariant: the panel reads the icon under the name it is written by.
#[test]
fn the_icon_has_one_name_on_both_sides() {
    let panel = include_str!("../macos/menubar/sources/panel/Chosen.swift");
    assert!(panel.contains(&format!("static let icon = \"{ICON}\"")));
}

// invariant: a name the window does not offer writes nothing.
#[test]
fn a_name_that_is_no_choice_is_refused() {
    for name in ["", "menu_bar", "needs-left", "AppleLanguages", "need "] {
        assert!(!named(name), "{name:?}");
        assert_eq!(chosen_set(String::from(name), false), Err(format!("{name} is no choice of this window")));
    }
}
