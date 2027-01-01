const SOURCES: [(&str, &str); 15] = [
    ("calls.rs", include_str!("calls.rs")),
    ("chosen.rs", include_str!("chosen.rs")),
    ("main.rs", include_str!("main.rs")),
    ("files.rs", include_str!("files.rs")),
    ("folders.rs", include_str!("folders.rs")),
    ("login.rs", include_str!("login.rs")),
    ("engine_child.rs", include_str!("engine_child.rs")),
    ("menubar.rs", include_str!("menubar.rs")),
    ("next.rs", include_str!("next.rs")),
    ("notices.rs", include_str!("notices.rs")),
    ("link.rs", include_str!("link.rs")),
    ("machines.rs", include_str!("machines.rs")),
    ("reach.rs", include_str!("reach.rs")),
    ("refusal.rs", include_str!("refusal.rs")),
    ("window.rs", include_str!("window.rs")),
];

const STARTS: [&str; 3] = ["process::Command", "Command::new", "posix_spawn"];

const WRITES: [&str; 14] = [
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
    "hard_link",
    "O_CREAT",
    "O_WRONLY",
    "O_RDWR",
];

// value: the words that open a socket of the network, or send or connect on one.
const NETWORKS: [&str; 5] = ["TcpStream", "TcpListener", "UdpSocket", "send_to(", "ToSocketAddrs"];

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
    let reach = include_str!("machines.rs");

    // When - each is read for what starts a program
    let starting: Vec<(&str, Vec<&str>)> = SOURCES
        .iter()
        .map(|(name, source)| (*name, saying(&STARTS, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - the engine, by the path of the bundle, which the entry places from the folder of the bundle's resources
    // and starts once; and, only when the owner asks it of a machine from the window, macOS's own `open` at its
    // absolute path on an opener of a session or of a sign-in, on a page of `PAGES` or on a file of the Library as text, and the bundle's command line for one command;
    // no installer, no helper, nothing found on the PATH
    assert_eq!(
        starting,
        [("engine_child.rs", vec!["Command::new"]), ("machines.rs", vec!["process::Command", "Command::new"])]
    );
    assert_eq!(said_times("process::Command", reach), 1);
    assert!(reach.contains("use std::os::unix::process::CommandExt;"));
    assert_eq!(said_times("Command::new", child), 1);
    assert!(body(child, "pub fn start(program: &Path)", "").contains("Command::new(program)"));
    assert_eq!(said_times("engine_child::start(", main), 1);
    assert!(main.contains("engine_child::bundled(app.path().resource_dir().ok())"));
    assert_eq!(said_times("Command::new", reach), 2);
    assert!(reach.contains("pub const OPEN: &str = \"/usr/bin/open\";"));
    assert!(body(reach, "pub fn opened(", "").contains("Command::new(OPEN)"));
    assert!(body(reach, "pub fn reach_terminal(", "").contains("opened(&words, \"Terminal\")"));
    assert!(body(reach, "pub fn reach_page(", "").contains("opened(&page_words(&address)?, \"The page\")"));
    let signing = body(reach, "pub fn reach_sign_in(", "");
    let refusing = signing.find("asked(&socket_path(), &machine, &service, SIGNED_WITHIN)?;");
    assert!(refusing.is_some() && refusing < signing.find("opened(&open_words(&signer("));
    assert!(body(reach, "pub fn run(program: &Path", "").contains("Command::new(program)"));
    assert!(body(reach, "fn program_of(", "").contains("command_line(app.path().resource_dir().ok())"));
    assert!(body(reach, "pub fn command_line(", "").contains("bundled_at(resources, COMMAND_LINE)"));
}

#[test]
fn the_process_writes_the_opener_of_a_terminal_and_sets_the_memory_aside_and_no_other_file() {
    // Given - every source of the process
    let reach = include_str!("machines.rs");
    let refusal = include_str!("refusal.rs");
    let window = include_str!("window.rs");

    // When - each is read for what writes, moves or removes a file
    let writing: Vec<(&str, Vec<&str>)> = SOURCES
        .iter()
        .map(|(name, source)| (*name, saying(&WRITES, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - one module writes, in two places: the folder of the openers, and a file in it, the opener or what it
    // reads; and one moves the engine's memory aside, by a second name then the first taken away, in its one function,
    // which only the window's command reaches, and only on the owner's yes; nothing else removes,
    // moves or copies a file
    assert_eq!(
        writing,
        [("machines.rs", vec!["OpenOptions", "DirBuilder"]), ("refusal.rs", vec!["remove_file", "hard_link"])]
    );
    assert_eq!(said_times("OpenOptions::new()", reach), 1);
    assert_eq!(said_times("DirBuilder::new()", reach), 1);
    assert!(body(reach, "fn written(", "").contains("OpenOptions::new()"));
    assert!(body(reach, "fn openers(", "").contains("DirBuilder::new()"));
    assert_eq!(said_times("written(", reach), 3);
    assert_eq!(said_times("hard_link(", refusal), 1);
    assert_eq!(said_times("remove_file(", refusal), 2);
    assert!(body(refusal, "pub fn set_aside(", "").contains("hard_link("));
    assert!(body(refusal, "pub fn set_aside(", "").contains("remove_file("));
    assert_eq!(said_times("set_aside(", refusal), 1);
    assert_eq!(said_times("set_aside(", window), 1);
    assert!(body(window, "pub fn window_fresh_memory(", "").contains("if !confirmed {"));
    assert!(body(window, "pub fn window_fresh_memory(", "")
        .contains("if !crate::refusal::refusal(&engine, &state).is_some_and(|refused| refused.fresh) {"));
}

const PANEL: [(&str, &str); 16] = [
    (
        "Chosen.swift",
        include_str!("../macos/menubar/sources/panel/Chosen.swift"),
    ),
    (
        "Flights.swift",
        include_str!("../macos/menubar/sources/panel/Flights.swift"),
    ),
    (
        "Folders.swift",
        include_str!("../macos/menubar/sources/panel/Folders.swift"),
    ),
    (
        "Login.swift",
        include_str!("../macos/menubar/sources/panel/Login.swift"),
    ),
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
        "Folded.swift",
        include_str!("../macos/menubar/sources/panel/Folded.swift"),
    ),
    (
        "Glyph.swift",
        include_str!("../macos/menubar/sources/panel/Glyph.swift"),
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
    (
        "Privacy.swift",
        include_str!("../macos/menubar/sources/panel/Privacy.swift"),
    ),
    (
        "Quitting.swift",
        include_str!("../macos/menubar/sources/panel/Quitting.swift"),
    ),
];

// value: the one thing the panel opens: System Settings, on Privacy & Security, which holds Local Network. macOS lists
// value: no address for that list itself, so none is written here.
const PRIVACY_PANE: &str = "x-apple.systempreferences:com.apple.preference.security";
const NOTICES_PANE: &str = "x-apple.systempreferences:com.apple.Notifications-Settings.extension";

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
fn the_panel_starts_nothing_writes_the_owners_choices_alone_and_opens_two_panes_of_system_settings() {
    // Given - every source of the menu bar's panel, linked into this process
    let on_disk = std::fs::read_dir(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/macos/menubar/sources/panel"
    ))
    .expect("the panel's sources are on disk")
    .count();
    let privacy = include_str!("../macos/menubar/sources/panel/Privacy.swift");

    // When - each is read for what starts a program, writes a file or a default, or opens something
    let doing: Vec<(&str, Vec<&str>)> = PANEL
        .iter()
        .map(|(name, source)| (*name, saying(&PANEL_DOES, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();

    // Then - the panel draws and asks the engine through this process alone, and opens two panes of
    // System Settings: where Local Network is granted, and where the notifications are; every source is read. What the owner turns off in Settings is
    // written in the app's own preferences, from the one door the window's `chosen_set` presses
    assert_eq!(doing, [("Chosen.swift", vec!["UserDefaults"]), ("Privacy.swift", vec!["NSWorkspace"])]);
    let chosen = include_str!("../macos/menubar/sources/panel/Chosen.swift");
    let chosen_rs = include_str!("chosen.rs");
    assert_eq!(said_times("kept.set(", chosen), 1);
    assert_eq!(said_times(".choose(", chosen), 1);
    assert!(body(chosen, "public func spwnChosenChoose(", "").contains("Chosen().choose(name, on)"));
    assert_eq!(said_times("spwn_chosen_choose(", chosen_rs), 2);
    assert_eq!(said_times(" choose(&name", chosen_rs), 1);
    assert!(body(chosen_rs, "pub fn chosen_set(", "").contains("choose(&name, shown);"));
    assert_eq!(said_times("NSWorkspace.shared.open(", privacy), 1);
    assert_eq!(said_times("URL(string:", privacy), 1);
    assert_eq!(said_times("show(\"", privacy), 2);
    assert!(body(privacy, "public func spwnLocalNetworkOpen()", "").contains(&format!("show(\"{PRIVACY_PANE}\")")));
    assert!(body(privacy, "public func spwnNotificationsOpen()", "").contains(&format!("show(\"{NOTICES_PANE}\")")));
    assert_eq!(on_disk, PANEL.len());
}

#[test]
fn local_network_is_asked_by_one_datagram_the_window_hands_nothing_of_and_its_pane_opened_from_one_place() {
    // Given - the module that asks Local Network, and every source of the process
    let reach = include_str!("reach.rs");
    let main = include_str!("main.rs");

    // When - each is read for what opens a socket of the network, and for what opens the pane
    let networking: Vec<(&str, Vec<&str>)> = SOURCES
        .iter()
        .map(|(name, source)| (*name, saying(&NETWORKS, source)))
        .filter(|(_, said)| !said.is_empty())
        .collect();
    let opening: Vec<&str> = SOURCES
        .iter()
        .filter(|(_, source)| source.contains("spwn_local_network_open"))
        .map(|(name, _)| *name)
        .collect();
    let sent = body(reach, "pub fn sent(", "");
    let ask = body(reach, "pub fn ask(earlier: bool)", "");
    let command = body(reach, "pub async fn window_local_network_ask(earlier: bool)", "");

    // Then - one socket of the network in the whole process, a UDP one bound to no address of its choosing, which
    // sends once, the one byte, one hop away, and reads nothing; the ask sends it to the group alone, and the command
    // the window's Ask invokes takes one yes or no, which the ask hands to its count alone, so nothing of the window or
    // the wire reaches the datagram; the pane is opened by its one command
    assert_eq!(networking, [("reach.rs", vec!["UdpSocket", "send_to("])]);
    assert_eq!(said_times("UdpSocket::bind(", reach), 1);
    assert_eq!(said_times("send_to(", reach), 1);
    assert!(sent.contains("UdpSocket::bind((Ipv4Addr::UNSPECIFIED, 0))?"));
    assert!(sent.contains("socket.set_multicast_ttl_v4(HOPS)?"));
    assert!(sent.contains("socket.send_to(&DATAGRAM, to)"));
    assert_eq!(said_times("sent(", reach), 2);
    assert!(ask.contains("asked(&ASKED, earlier, TRIES, &|| sent(GROUP), &|| std::thread::sleep(EVERY))"));
    assert!(reach.contains("static ASKED: Stood = Stood::new();"));
    assert_eq!(said_times("GROUP", reach), 2);
    assert!(reach.contains("pub const GROUP: SocketAddrV4 = SocketAddrV4::new(Ipv4Addr::new(224, 0, 0, 251), 9);"));
    assert!(reach.contains("pub const DATAGRAM: [u8; 1] = [0];"));
    assert!(reach.contains("pub const HOPS: u32 = 1;"));
    assert!(reach.contains("pub async fn window_local_network_ask(earlier: bool) -> &'static str {"));
    assert!(command.contains("spawn_blocking(move || ask(earlier))"));
    assert_eq!(said_times("earlier", ask), 2);
    assert_eq!(opening, ["reach.rs"]);
    assert!(body(reach, "pub fn window_local_network_open()", "").contains("spwn_local_network_open()"));
    assert!(main.contains("reach::window_local_network_ask,"));
    assert!(main.contains("reach::window_local_network_open"));
}

// value: the commands the window may invoke of this process, each named in its entry; one added there turns this red
// until it is named here.
const COMMANDS: [&str; 23] = [
    "chosen::chosen_read",
    "chosen::chosen_set",
    "files::files_edit",
    "folders::folders_open",
    "login::login_show",
    "next::next_ask",
    "next::next_hang",
    "next::next_quit",
    "notices::notices_allow",
    "notices::notices_opened",
    "notices::notices_pane",
    "machines::reach_exec",
    "machines::reach_page",
    "machines::reach_sign_in",
    "machines::reach_terminal",
    "reach::window_local_network_ask",
    "reach::window_local_network_open",
    "window::window_ready",
    "window::window_asked",
    "window::window_mac",
    "window::window_permissions",
    "window::window_refused",
    "window::window_fresh_memory",
];

#[test]
fn the_window_invokes_exactly_the_commands_the_entry_names() {
    // Given - the entry of the process
    let main = include_str!("main.rs");

    // When - the commands it hands the window are read from its handler
    let handed = main
        .split_once(".invoke_handler(tauri::generate_handler![")
        .and_then(|(_, rest)| rest.split_once("])"))
        .map_or("", |(handed, _)| handed);
    let named: Vec<&str> = handed
        .lines()
        .map(|line| line.trim().trim_end_matches(','))
        .filter(|line| !line.is_empty())
        .collect();

    // Then - they are these twenty-three, the ask of Local Network among them, which carries no word of the owner since it
    // changes nothing but the prompt macOS shows
    assert_eq!(named, COMMANDS);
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
fn the_login_item_is_switched_from_one_place_only_the_owners_press() {
    // Given - the panel's door to the login item, the process's, and its entry
    let swift = include_str!("../macos/menubar/sources/panel/Login.swift");
    let login = include_str!("login.rs");
    let main = include_str!("main.rs");

    // When - every source is read for what registers or unregisters a login item, and for what reaches it
    let switching: Vec<&str> = PANEL
        .iter()
        .filter(|(_, source)| source.contains(".register(") || source.contains(".unregister("))
        .map(|(name, _)| *name)
        .collect();
    let reaching: Vec<&str> = SOURCES
        .iter()
        .filter(|(_, source)| source.contains("spwn_login_switch"))
        .map(|(name, _)| *name)
        .collect();
    let commanded: Vec<&str> = SOURCES
        .iter()
        .filter(|(_, source)| source.contains("login_show"))
        .map(|(name, _)| *name)
        .collect();

    // Then - the panel switches the app's own item, `mainApp`, in one function its export alone calls; the process
    // reaches it from the trait's two presses, which `show` alone makes, and only the window's command `login_show`
    // calls `show`: nothing registers the app at launch or on its own
    assert_eq!(switching, ["Login.swift"]);
    assert_eq!(said_times(".register(", swift), 1);
    assert_eq!(said_times(".unregister(", swift), 1);
    assert!(body(swift, "    static func switched(", "    ").contains("SMAppService.mainApp"));
    assert!(!swift.contains("loginItem(identifier"));
    assert_eq!(said_times("Login.switched(", swift), 1);
    assert!(body(swift, "public func spwnLoginSwitch(", "").contains("Login.switched("));
    assert_eq!(reaching, ["login.rs"]);
    assert_eq!(said_times("spwn_login_switch(", login), 3);
    assert_eq!(said_times(" show(", login), 2);
    assert!(body(login, "pub fn login_show(", "").contains("show(item().as_ref(), shown)"));
    assert_eq!(commanded, ["main.rs", "login.rs"]);
    assert!(main.contains("login::login_show,"));
}

#[test]
fn the_app_leaves_the_dock_with_its_window_and_returns_with_it() {
    // Given - the module that shows and hides the window, and the entry that wires it
    let window = include_str!("window.rs");
    let main = include_str!("main.rs");

    // When - it is read for where the app stands in the Dock
    let standing = said_times("stand(", window);

    // Then - the app stands out of the Dock when the window closes and at a login launch, and back in it whenever
    // the window is shown; the entry reads the launch at setup and hands the close and the Dock's click to them
    assert_eq!(standing, 5);
    assert!(body(window, "pub fn closing(", "").contains("stand(window.app_handle(), docked(!crate::chosen::on(crate::chosen::ICON)));"));
    assert!(body(window, "fn reveal(", "").contains("stand(window.app_handle(), docked(true));"));
    assert!(body(window, "pub fn launched_at_login(", "").contains("stand(app, dock);"));
    assert!(body(window, "pub fn launched_at_login(", "").contains("crate::login::at_login()"));
    assert!(body(window, "pub fn reopened(", "").contains("reveal(&window);"));
    assert!(body(window, "pub fn window_ready(", "").contains("reveal(&window);"));
    assert!(main.contains(
        "WindowEvent::CloseRequested { api, .. } => window::closing(window, api),"
    ));
    assert!(main.contains("WindowEvent::Resized(_) => window::resized(window),"));
    assert!(body(window, "fn reveal(", "").contains("lights(window);"));
    assert!(main.contains("window::reopened(app);"));
    assert!(main.contains("window::launched_at_login(app.handle());"));
}

#[test]
fn the_permissions_read_the_login_item_through_its_one_door() {
    // Given - the panel's read of the permissions, and the door to the login item
    let read = include_str!("../macos/menubar/sources/panel/Permissions.swift");
    let swift = include_str!("../macos/menubar/sources/panel/Login.swift");

    // When - each is read for what reads the state of the app's login item
    let reading: Vec<&str> = PANEL
        .iter()
        .filter(|(_, source)| source.contains("SMAppService.mainApp.status"))
        .map(|(name, _)| *name)
        .collect();

    // Then - the state is read in `Login.status`, which a process that is no app bundle never reaches, and the
    // permissions say it from there
    assert_eq!(reading, ["Login.swift"]);
    assert!(body(swift, "    static func status(", "    ").contains("guard Notices.bundled()"));
    assert!(read.contains("login(Login.status())"));
}

#[test]
fn every_source_of_the_process_is_read() {
    // Given - the modules the process declares, in its entry
    let declared = include_str!("main.rs")
        .lines()
        .filter(|line| {
            line.starts_with("mod ") && !["mod tests;", "mod footprint;", "mod scratch;"].contains(line)
        })
        .count();

    // When - they are counted with the entry itself against the sources read above

    // Then - a module added to the process is a source these tests read
    assert_eq!(declared + 1, SOURCES.len());
}
