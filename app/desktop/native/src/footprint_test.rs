const SOURCES: [(&str, &str); 8] = [
    ("main.rs", include_str!("main.rs")),
    ("engine_child.rs", include_str!("engine_child.rs")),
    ("menubar.rs", include_str!("menubar.rs")),
    ("next.rs", include_str!("next.rs")),
    ("notices.rs", include_str!("notices.rs")),
    ("link.rs", include_str!("link.rs")),
    ("reach.rs", include_str!("reach.rs")),
    ("window.rs", include_str!("window.rs")),
];

const STARTS: [&str; 3] = ["process::Command", "Command::new", "posix_spawn"];

const WRITES: [&str; 10] = [
    "fs::write",
    "File::create",
    "OpenOptions",
    "DirBuilder",
    "create_dir",
    "remove_file",
    "remove_dir",
    "fs::rename",
    "fs::copy",
    "set_permissions",
];

fn saying<'a>(words: &'a [&'a str], source: &'a str) -> Vec<&'a str> {
    words
        .iter()
        .copied()
        .filter(|word| source.contains(word))
        .collect()
}

#[test]
fn the_process_starts_its_bundled_engine_and_what_the_owner_asks_of_a_machine() {
    // Given - every source of the process, its tests left out
    let child = include_str!("engine_child.rs");
    let main = include_str!("main.rs");
    let reach = include_str!("reach.rs");

    // When - each is read for what starts a program
    let starting: Vec<(&str, Vec<&str>)> = SOURCES
        .iter()
        .map(|(name, source)| (*name, saying(&STARTS, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - the engine, by the path of the bundle, which the entry places from the folder of the bundle's resources
    // and starts once; and, only when the owner asks it of a machine from the window, macOS's own `open` at its
    // absolute path on the one opener, and the bundle's program for one command (plan amendment 140 (c)); no
    // installer, no helper, nothing found on the PATH
    assert_eq!(
        starting,
        [("engine_child.rs", vec!["Command::new"]), ("reach.rs", vec!["process::Command", "Command::new"])]
    );
    assert_eq!(said_times("process::Command", reach), 1);
    assert!(reach.contains("use std::os::unix::process::CommandExt;"));
    assert_eq!(said_times("Command::new", child), 1);
    assert!(body(child, "pub fn start(program: &Path)", "").contains("Command::new(program)"));
    assert_eq!(said_times("engine_child::start(", main), 1);
    assert!(main.contains("engine_child::bundled(app.path().resource_dir().ok())"));
    assert_eq!(said_times("Command::new", reach), 2);
    assert!(reach.contains("pub const OPEN: &str = \"/usr/bin/open\";"));
    assert!(body(reach, "pub fn reach_terminal(", "").contains("Command::new(OPEN)"));
    assert!(body(reach, "pub fn run(program: &Path", "").contains("Command::new(program)"));
    assert!(body(reach, "fn program_of(", "").contains("bundled(app.path().resource_dir().ok())"));
}

#[test]
fn the_process_writes_the_opener_of_a_terminal_and_no_other_file() {
    // Given - every source of the process
    let reach = include_str!("reach.rs");

    // When - each is read for what writes, moves or removes a file
    let writing: Vec<(&str, Vec<&str>)> = SOURCES
        .iter()
        .map(|(name, source)| (*name, saying(&WRITES, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - one module writes, in two places: the folder of the openers, and a file in it, the opener or what it
    // reads; nothing removes, moves or copies a file
    assert_eq!(writing, [("reach.rs", vec!["OpenOptions", "DirBuilder"])]);
    assert_eq!(said_times("OpenOptions::new()", reach), 1);
    assert_eq!(said_times("DirBuilder::new()", reach), 1);
    assert!(body(reach, "fn written(", "").contains("OpenOptions::new()"));
    assert!(body(reach, "fn openers(", "").contains("DirBuilder::new()"));
    assert_eq!(said_times("written(", reach), 3);
}

const PANEL: [(&str, &str); 8] = [
    (
        "Notices.swift",
        include_str!("../macos/menubar/sources/panel/Notices.swift"),
    ),
    (
        "Permissions.swift",
        include_str!("../macos/menubar/sources/panel/Permissions.swift"),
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

const PANEL_DOES: [&str; 8] = [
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

fn said_times(word: &str, source: &str) -> usize {
    source.matches(word).count()
}

// value: the body of the function a source declares by `head`, to the first line that closes it at `indent`.
fn body<'a>(source: &'a str, head: &str, indent: &str) -> &'a str {
    let start = source.find(head).unwrap_or(source.len());
    let rest = &source[start..];
    let end = rest.find(&format!("\n{indent}}}")).unwrap_or(rest.len());
    &rest[..end]
}

#[test]
fn the_permission_of_notifications_is_asked_from_one_place_only() {
    // Given - every source of the panel and of the process
    let notices = include_str!("../macos/menubar/sources/panel/Notices.swift");

    // When - each is read for what asks macOS to let the app post, and for what reaches that ask
    let asking: Vec<(&str, usize)> = PANEL
        .iter()
        .map(|(name, source)| (*name, said_times("requestAuthorization", source)))
        .filter(|(_, times)| *times > 0)
        .collect();
    let reaching: Vec<(&str, usize, usize)> = SOURCES
        .iter()
        .map(|(name, source)| {
            (
                *name,
                said_times("spwn_notices_ask", source),
                said_times("allow()", source),
            )
        })
        .filter(|(_, asks, allows)| *asks + *allows > 0)
        .collect();
    let notices_rs = include_str!("notices.rs");
    let commanded: Vec<&str> = SOURCES
        .iter()
        .filter(|(_, source)| source.contains("notices_allow"))
        .map(|(name, _)| *name)
        .collect();

    // Then - the panel asks once, in its `ask`, which its exported `spwnNoticesAsk` alone calls; the process declares
    // and calls that export once, in `allow`, whose one call is the command the window's Allow invokes (the three
    // `allow()` are its definition, that call and the command's name); nothing of the process calls the command
    assert_eq!(asking, [("Notices.swift", 1)]);
    assert!(body(notices, "static func ask()", "    ").contains("requestAuthorization"));
    assert_eq!(said_times("Notices.ask()", notices), 1);
    assert!(body(notices, "public func spwnNoticesAsk()", "").contains("Notices.ask()"));
    assert_eq!(reaching, [("notices.rs", 2, 3)]);
    assert_eq!(said_times("mac::allow()", notices_rs), 1);
    assert!(body(notices_rs, "pub fn allow()", "    ").contains("spwn_notices_ask()"));
    assert!(body(notices_rs, "pub fn notices_allow()", "").contains("mac::allow();"));
    assert_eq!(commanded, ["main.rs", "notices.rs"]);
    assert!(include_str!("main.rs").contains("notices::notices_allow,"));
}

#[test]
fn the_permissions_are_read_and_never_asked() {
    // Given - the panel's read of the permissions, and the command the window calls it by
    let read = include_str!("../macos/menubar/sources/panel/Permissions.swift");
    let window = include_str!("window.rs");

    // When - it is read for what would have macOS ask the owner
    let asking: Vec<&str> = ["requestAuthorization", ".register(", "evaluatePolicy("]
        .into_iter()
        .filter(|word| read.contains(word))
        .collect();

    // Then - it asks nothing: it reads the settings, the login item's state and whether Touch ID can confirm
    assert_eq!(asking, Vec::<&str>::new());
    assert!(read.contains("getNotificationSettings"));
    assert!(body(window, "pub async fn window_permissions()", "").contains("permissions()"));
    assert!(include_str!("main.rs").contains("window::window_permissions"));
}

#[test]
fn every_source_of_the_process_is_read() {
    // Given - the modules the process declares, in its entry
    let declared = include_str!("main.rs")
        .lines()
        .filter(|line| {
            line.starts_with("mod ") && *line != "mod tests;" && *line != "mod footprint;"
        })
        .count();

    // When - they are counted with the entry itself against the sources read above

    // Then - a module added to the process is a source these tests read
    assert_eq!(declared + 1, SOURCES.len());
}
