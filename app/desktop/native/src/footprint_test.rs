const SOURCES: [(&str, &str); 8] = [
    ("main.rs", include_str!("main.rs")),
    ("menubar.rs", include_str!("menubar.rs")),
    ("notices.rs", include_str!("notices.rs")),
    ("relay.rs", include_str!("relay.rs")),
    ("engine.rs", include_str!("engine.rs")),
    ("link_log.rs", include_str!("link_log.rs")),
    ("socket_watch.rs", include_str!("socket_watch.rs")),
    ("window.rs", include_str!("window.rs")),
];

const STARTS: [&str; 3] = ["process::Command", "Command::new", "posix_spawn"];

const WRITES: [&str; 9] = [
    "fs::write",
    "File::create",
    "OpenOptions",
    "create_dir",
    "remove_file",
    "remove_dir",
    "fs::rename",
    "fs::copy",
    "set_permissions",
];

const LOG: &str = "link_log.rs";

fn saying<'a>(words: &'a [&'a str], source: &'a str) -> Vec<&'a str> {
    words
        .iter()
        .copied()
        .filter(|word| source.contains(word))
        .collect()
}

#[test]
fn the_process_starts_no_program() {
    // Given - every source of the process, its tests left out

    // When - each is read for what starts a program
    let starting: Vec<(&str, Vec<&str>)> = SOURCES
        .iter()
        .map(|(name, source)| (*name, saying(&STARTS, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - none does: no engine, no installer, no helper is ever started from here
    assert_eq!(starting, []);
}

#[test]
fn the_process_writes_its_own_log_and_nothing_else() {
    // Given - every source of the process but the log of the link

    // When - each is read for what writes, moves or removes a file
    let writing: Vec<(&str, Vec<&str>)> = SOURCES
        .iter()
        .filter(|(name, _)| *name != LOG)
        .map(|(name, source)| (*name, saying(&WRITES, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - none does, and the log is written under the folder the system gives this application alone
    assert_eq!(writing, []);
    assert!(include_str!("engine.rs").contains("LinkLog::in_folder(app.path().app_log_dir().ok())"));
}

const PANEL: [(&str, &str); 7] = [
    (
        "Notices.swift",
        include_str!("../macos/menubar/sources/panel/Notices.swift"),
    ),
    (
        "Bridge.swift",
        include_str!("../macos/menubar/sources/panel/Bridge.swift"),
    ),
    (
        "Documents.swift",
        include_str!("../macos/menubar/sources/panel/Documents.swift"),
    ),
    (
        "Drawn.swift",
        include_str!("../macos/menubar/sources/panel/Drawn.swift"),
    ),
    (
        "Heard.swift",
        include_str!("../macos/menubar/sources/panel/Heard.swift"),
    ),
    (
        "Host.swift",
        include_str!("../macos/menubar/sources/panel/Host.swift"),
    ),
    (
        "PanelView.swift",
        include_str!("../macos/menubar/sources/panel/PanelView.swift"),
    ),
];

const PANEL_DOES: [&str; 9] = [
    "requestAuthorization",
    "Process(",
    "posix_spawn",
    "NSWorkspace",
    "FileManager",
    ".write(to",
    "createFile",
    "UserDefaults",
    "openURL",
];

#[test]
fn the_panel_starts_writes_and_opens_nothing() {
    // Given - every source of the menu bar's panel, linked into this process
    let on_disk = std::fs::read_dir(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/macos/menubar/sources/panel"
    ))
    .expect("the panel's sources are on disk")
    .count();

    // When - each is read for what starts a program, writes a file or a default, or opens something
    let doing: Vec<(&str, Vec<&str>)> = PANEL
        .iter()
        .map(|(name, source)| (*name, saying(&PANEL_DOES, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - none does: the panel draws and asks the engine through this process alone, and every source is read
    assert_eq!(doing, []);
    assert_eq!(on_disk, PANEL.len());
}

#[test]
fn every_source_of_the_process_is_read() {
    // Given - the modules the process declares, in its entry and under its link
    let declared = [include_str!("main.rs"), include_str!("engine.rs")]
        .concat()
        .lines()
        .filter(|line| {
            line.starts_with("mod ") && *line != "mod tests;" && *line != "mod footprint;"
        })
        .count();

    // When - they are counted with the entry itself against the sources read above

    // Then - a module added to the process is a source these tests read
    assert_eq!(declared + 1, SOURCES.len());
}
