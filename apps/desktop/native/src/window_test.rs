use std::cell::{Cell, RefCell};
use std::time::Duration;

use super::{
    capped, docked, floored, free_at, launched_as, measure, size_asked, touch_id, unswitched,
    worded, Dock, Launch, Shown, FLOOR, HARD_CAP,
};

#[test]
fn a_launch_hands_the_page_the_name_of_its_app_tauri_s_product_name_and_its_version() {
    // Given - the launch of a release 1.0.0-beta.5 of the app Tauri names Spwn Next, started with no word
    let launch = Launch::of(false, Vec::new(), None, None, "Spwn Next", "1.0.0-beta.5");

    // Then - the page is handed the app's name and version beside the launch
    assert_eq!(
        serde_json::to_value(launch).ok(),
        Some(serde_json::json!({
            "app": "Spwn Next",
            "dev": false,
            "version": "1.0.0-beta.5",
            "words": []
        }))
    );
}

#[test]
fn the_size_a_launch_asks_is_floored_where_the_window_is_sized() {
    // Given - the words of launches asking a size under the floor, a width alone, and none
    let words = |said: &[&str]| said.iter().map(|one| one.to_string()).collect::<Vec<_>>();

    // Then - the size the window is set to is floored, a width alone takes the tall default, and none sets nothing
    assert_eq!(
        size_asked(&words(&["--width", "800", "--height", "500"])),
        Some((900.0, 640.0))
    );
    assert_eq!(size_asked(&words(&["--width", "1200"])), Some((1200.0, 1000.0)));
    assert_eq!(size_asked(&words(&["--height", "900"])), None);
}

#[test]
fn a_size_a_launch_asks_is_never_under_the_floor_the_configuration_gives() {
    // Given - the floor of the configuration, and sizes under it, across it and over it
    let config = include_str!("../tauri.conf.json");

    // Then - each side under the floor is raised to it, the others kept, and the floor is the configuration's
    assert_eq!(floored(800.0, 500.0), (900.0, 640.0));
    assert_eq!(floored(1400.0, 500.0), (1400.0, 640.0));
    assert_eq!(floored(1180.0, 900.0), (1180.0, 900.0));
    assert!(config.contains(&format!("\"minWidth\": {}", FLOOR.0)));
    assert!(config.contains(&format!("\"minHeight\": {}", FLOOR.1)));
}

#[test]
fn the_room_of_a_volume_is_read_and_a_path_that_is_not_there_gives_none() {
    // Given - a temporary directory on a mounted volume and a missing child
    let here = std::env::temp_dir();

    // Then - only the mounted directory reports free bytes
    assert!(free_at(&here).is_some_and(|free| free > 0));
    assert_eq!(free_at(&here.join("no-such-folder-of-the-window-test")), None);
}

#[test]
fn the_mac_hands_the_page_the_name_macos_says_of_it_and_no_name_where_it_says_none() {
    // Given - a home that is there, read with a name macOS says and with none
    let here = std::env::temp_dir();
    let named = super::mac_at(&here, Some(String::from("Mac Mini")));
    let unnamed = super::mac_at(&here, None);

    // Then - the name is handed beside the chip and the room, and none leaves the key out
    let said = |mac: Option<super::Mac>| serde_json::to_value(mac).unwrap_or_default();
    assert_eq!(said(named).get("name"), Some(&serde_json::json!("Mac Mini")));
    assert_eq!(said(unnamed).get("name"), None);
}

#[test]
#[cfg_attr(not(target_os = "macos"), ignore = "runs on a Mac alone, by make mac-native")]
fn this_mac_is_said_by_the_name_macos_gives_it() {
    // Given - the name the panel reads of this Mac
    let name = super::computer_name();

    // Then - macOS names every Mac, so it is some words, and never with spaces around them
    assert!(name.as_deref().is_some_and(|one| !one.is_empty() && one.trim() == one), "{name:?}");
}

#[test]
#[cfg_attr(not(target_os = "macos"), ignore = "runs on a Mac alone, by make mac-native")]
fn a_mac_on_apple_silicon_is_read_as_one() {
    // Given - the architecture of the current Mac build
    let architecture = std::env::consts::ARCH;

    // Then - the launch reports Apple silicon exactly on arm64
    assert_eq!(super::arm64(), architecture == "aarch64");
}

// value: whether this Mac is a virtual one, as its kernel says by `kern.hv_vmm_present`: a Mac with no Touch ID sensor.
#[cfg(target_os = "macos")]
fn virtual_mac() -> bool {
    let mut value: libc::c_int = 0;
    let mut size = std::mem::size_of::<libc::c_int>();
    let read = unsafe {
        libc::sysctlbyname(
            c"kern.hv_vmm_present".as_ptr(),
            std::ptr::from_mut(&mut value).cast(),
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    };
    read == 0 && value == 1
}

#[test]
fn touch_id_is_said_by_the_code_local_authentication_answers_and_no_sensor_is_never_denied() {
    // Given - each code LocalAuthentication answers a read of Touch ID: it confirms, no finger, no sensor, locked out

    // Then - granted, not asked, not on this Mac, denied; a code that is no number is not read
    assert_eq!(touch_id("0"), "granted");
    assert_eq!(touch_id("-7"), "not-asked");
    assert_eq!(touch_id("-12"), "unavailable");
    assert_eq!(touch_id("-13"), "unavailable");
    assert_eq!(touch_id("-6"), "unavailable");
    assert_eq!(touch_id("-8"), "denied");
    assert_eq!(touch_id("granted"), "unread");
}

#[test]
#[cfg_attr(not(target_os = "macos"), ignore = "runs on a Mac alone, by make mac-native")]
fn the_permissions_of_this_mac_are_read_in_the_words_the_window_knows_and_local_network_is_none() {
    // Given - the permissions as the panel reads them of this Mac
    let read = super::permissions().expect("the panel answers the permissions");
    let touch = read.get("touch-id").and_then(serde_json::Value::as_str);

    // Then - Touch ID is a word the window knows, and a virtual Mac, which has no sensor, can neither confirm nor
    // refuse; Local Network is no read of macOS
    assert!(matches!(touch, Some("granted" | "denied" | "not-asked" | "unavailable")), "{touch:?}");
    #[cfg(target_os = "macos")]
    if virtual_mac() {
        assert!(matches!(touch, Some("not-asked" | "unavailable")), "{touch:?}");
    }
    assert_eq!(read.get("local-network"), None);
}

#[test]
fn a_release_reads_no_word_of_its_launch_and_a_development_build_reads_them_all() {
    // Given - a launch with an executable name followed by a source flag and its value
    let started = || {
        ["spwn-next", "--source", "demo"]
            .iter()
            .map(|word| word.to_string())
    };

    // Then - only a development build forwards the flag and value
    assert!(worded(false, started()).is_empty());
    assert_eq!(worded(true, started()), vec!["--source", "demo"]);
}

#[test]
fn a_launch_is_sized_by_the_number_after_its_flag_and_by_nothing_else() {
    // Given - a numeric width, a word for height and no depth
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

    // Then - the window receives only the width
    assert_eq!(measure(&words, "--width"), Some(1180.0));
    assert_eq!(measure(&words, "--height"), None);
    assert_eq!(measure(&words, "--depth"), None);
}

#[test]
fn the_window_is_claimed_once() {
    // Given - a window that has yet to appear
    let shown = Shown::default();

    // Then - only the first attempt to show it succeeds
    assert!(shown.claim());
    assert!(!shown.claim());
    assert!(!shown.claim());
}

#[test]
fn the_hard_cap_shows_a_window_the_page_never_showed() {
    // Given - the page never asks to show the window
    let shown = Shown::default();
    let waited = RefCell::new(Vec::new());
    let shows = Cell::new(0);

    // When - the native fallback waits for its deadline
    capped(
        |cap| waited.borrow_mut().push(cap),
        || shown.claim(),
        || shows.set(shows.get() + 1),
    );

    // Then - the deadline expires once and the window appears once
    assert_eq!(*waited.borrow(), vec![HARD_CAP]);
    assert_eq!(shows.get(), 1);
}

#[test]
fn the_hard_cap_shows_nothing_once_the_page_showed_it() {
    // Given - the page has already shown the window
    let shown = Shown::default();
    assert!(shown.claim());
    let shows = Cell::new(0);

    // When - the native deadline expires
    capped(|_| {}, || shown.claim(), || shows.set(shows.get() + 1));

    // Then - the window stays where it is without another show
    assert_eq!(shows.get(), 0);
}

#[test]
fn the_hard_cap_comes_after_the_pages_own() {
    // Given - the page has 800 ms to reveal itself
    let page_deadline = Duration::from_millis(800);

    // Then - the native fallback waits longer but never more than two seconds
    assert!(HARD_CAP > page_deadline);
    assert!(HARD_CAP <= Duration::from_secs(2));
}

#[test]
fn a_login_launch_claims_the_window_so_neither_the_page_nor_the_cap_shows_it() {
    // Given - a launch macOS made at login
    let shown = Shown::default();

    // When - the launch is read, then the page and the cap each try to show the window
    let dock = launched_as(true, true, &shown);
    let shows = Cell::new(0);
    let page = shown.claim();
    capped(|_| {}, || shown.claim(), || shows.set(shows.get() + 1));

    // Then - the app keeps out of the Dock and its window stays hidden: the menu bar alone shows
    assert_eq!(dock, Dock::Accessory);
    assert!(!page);
    assert_eq!(shows.get(), 0);
}

#[test]
fn a_launch_by_hand_leaves_the_window_to_the_page_and_the_app_in_the_dock() {
    // Given - a launch the owner made
    let shown = Shown::default();

    // When - the launch is read
    let dock = launched_as(false, true, &shown);

    // Then - the app is in the Dock and the page still shows its window
    assert_eq!(dock, Dock::Regular);
    assert!(shown.claim());
}

#[test]
fn an_app_with_no_icon_in_the_menu_bar_stays_in_the_dock_at_login_with_its_window_hidden() {
    // Given - a launch macOS made at login, the icon turned off
    let shown = Shown::default();

    // When - the launch is read
    let dock = launched_as(true, false, &shown);

    // Then - the Dock is the way to it, and nothing shows its window
    assert_eq!(dock, Dock::Regular);
    assert!(!shown.claim());
}

#[test]
fn a_build_that_switches_no_login_item_reads_it_unavailable() {
    // Given - the permissions as the panel read them, the login item not registered
    let read = || {
        serde_json::json!({ "login": "not-asked", "touch-id": "granted" })
            .as_object()
            .cloned()
            .unwrap_or_default()
    };

    // When - a build that switches none and a build that switches it each say them
    let mut absent = read();
    unswitched(&mut absent, false);
    let mut switching = read();
    unswitched(&mut switching, true);

    // Then - the build with no item says it unavailable, so no page offers a Turn on that always refuses; the other
    // says what macOS holds; the rest is kept
    assert_eq!(absent["login"], "unavailable");
    assert_eq!(absent["touch-id"], "granted");
    assert_eq!(switching, read());
}

#[test]
fn the_app_is_in_the_dock_while_its_window_shows_and_leaves_it_when_the_window_closes() {
    // Given - the window shown, then hidden

    // When - each is read for the Dock
    let ends = [docked(true), docked(false)];

    // Then - Regular while shown, Accessory once closed
    assert_eq!(ends, [Dock::Regular, Dock::Accessory]);
}

// invariant: the read of this Mac never holds the window: `window_mac` runs off the main thread, and the name is read
// from the system's configuration store, never by NSHost, which can wait seconds on a reverse lookup.
#[test]
fn the_read_of_this_mac_runs_off_the_main_thread_and_asks_no_name_server() {
    // Given - the command of the window and the native read of the name
    let window = include_str!("window.rs");
    let swift = include_str!("../macos/menubar/sources/panel/Permissions.swift");

    // When - each is read for how it runs
    let command = window.split("pub fn window_mac()").next().unwrap_or_default().trim_end().lines().last();

    // Then - the command is async, and the name comes from the configuration store alone
    assert_eq!(command, Some("#[tauri::command(async)]"));
    assert!(swift.contains("SCDynamicStoreCopyComputerName(nil, nil)"));
    assert!(!swift.contains("Host.current()"));
}

#[test]
#[cfg_attr(not(target_os = "macos"), ignore = "runs on a Mac alone, by make mac-native")]
fn the_name_of_this_mac_is_read_within_a_second() {
    // Given - the clock
    let began = std::time::Instant::now();

    // When - this Mac's name is read
    let name = super::computer_name();

    // Then - it answered within a second, and a name is never empty
    assert!(began.elapsed() < Duration::from_secs(1));
    assert_ne!(name.as_deref(), Some(""));
}
