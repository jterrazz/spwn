use std::env;
use std::fs;
use std::path::Path;
use std::process::Command;

// value: what the process must know of the engine it reaches, said once by the one adapter that reaches it.
const REACHED: &str = "../src/infrastructure/outbound/replaced-engine/native.json";

fn one_line(reached: &serde_json::Value, pointer: &str) -> String {
    let value = reached
        .pointer(pointer)
        .and_then(serde_json::Value::as_str)
        .unwrap_or_else(|| panic!("native.json holds a string at {pointer}"));
    assert!(
        !value.is_empty() && !value.chars().any(char::is_control),
        "native.json's {pointer} is one line"
    );
    value.to_owned()
}

fn calls(reached: &serde_json::Value) -> Vec<String> {
    let names: Vec<String> = reached
        .pointer("/calls")
        .and_then(serde_json::Value::as_array)
        .expect("native.json lists its calls")
        .iter()
        .map(|name| {
            name.as_str()
                .filter(|name| {
                    name.chars()
                        .all(|c| c.is_ascii_lowercase() || c == '.' || c == '-')
                })
                .unwrap_or_else(|| panic!("native.json names one call a line, not {name}"))
                .to_owned()
        })
        .collect();
    assert!(!names.is_empty(), "native.json names no call");
    names
}

// value: the menu bar's panel, a Swift library of this process, and the stories that are its suite.
const PANEL: &str = "macos/menubar";

// invariant: the process holds every story of the panel's suite, by its id, so a build of development can draw one and
// invariant: the tests read the same files the panel's own suite proves.
fn stories(dir: &Path) {
    let folder = Path::new(PANEL).join("stories");
    println!("cargo:rerun-if-changed={}", folder.display());
    let absolute = fs::canonicalize(&folder).expect("the panel's stories are a folder");
    let mut names: Vec<String> = fs::read_dir(&absolute)
        .expect("the panel's stories are readable")
        .filter_map(Result::ok)
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .filter(|name| name.ends_with(".json"))
        .collect();
    names.sort();
    let table: Vec<String> = names
        .iter()
        .map(|name| {
            format!(
                "({:?}, include_str!({:?}))",
                name.trim_end_matches(".json"),
                absolute.join(name).display().to_string()
            )
        })
        .collect();
    fs::write(
        dir.join("stories.rs"),
        format!(
            "pub const STORIES: &[(&str, &str)] = &[{}];\n",
            table.join(", ")
        ),
    )
    .expect("the table of stories is written");
}

// invariant: on macOS the panel is built by Swift into a static library and linked into this process, with the
// invariant: runtime Swift's toolchain names; on any other system the process has no menu bar and nothing is built.
fn panel(dir: &Path) {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    println!("cargo:rerun-if-changed={PANEL}/Package.swift");
    println!("cargo:rerun-if-changed={PANEL}/sources/panel");
    let scratch = dir.join("menubar");
    let built = Command::new("swift")
        .args([
            "build",
            "-c",
            "release",
            "--product",
            "MenuBar",
            "--package-path",
            PANEL,
        ])
        .arg("--scratch-path")
        .arg(&scratch)
        .status()
        .expect("swift runs");
    assert!(built.success(), "the menu bar's panel builds");
    println!(
        "cargo:rustc-link-search=native={}",
        scratch.join("release").display()
    );
    println!("cargo:rustc-link-lib=static=MenuBar");
    let told = Command::new("swift")
        .arg("-print-target-info")
        .output()
        .expect("swift says its target");
    let target: serde_json::Value =
        serde_json::from_slice(&told.stdout).expect("swift's target is JSON");
    for path in target
        .pointer("/paths/runtimeLibraryPaths")
        .and_then(serde_json::Value::as_array)
        .expect("swift names its runtime")
        .iter()
        .filter_map(serde_json::Value::as_str)
    {
        println!("cargo:rustc-link-search=native={path}");
        println!("cargo:rustc-link-arg=-Wl,-rpath,{path}");
    }
    for framework in ["AppKit", "SwiftUI", "UserNotifications"] {
        println!("cargo:rustc-link-lib=framework={framework}");
    }
}

fn main() {
    println!("cargo:rerun-if-changed={REACHED}");
    let source = fs::read_to_string(REACHED).expect("native.json is readable");
    let reached: serde_json::Value = serde_json::from_str(&source).expect("native.json is JSON");
    let dir = env::var("OUT_DIR").expect("cargo sets OUT_DIR");
    let quoted: Vec<String> = calls(&reached)
        .iter()
        .map(|name| format!("{name:?}"))
        .collect();
    fs::write(
        Path::new(&dir).join("bridged.rs"),
        format!(
            "pub const BRIDGED: &[&str] = &[{}];\nconst API: &str = {:?};\n",
            quoted.join(", "),
            one_line(&reached, "/api")
        ),
    )
    .expect("the bridged list is written");
    let socket = [
        ("SOCKET_VARIABLE", "/socket/variable"),
        ("SOCKET_UNDER_STATE", "/socket/underState"),
        ("SOCKET_UNDER_HOME", "/socket/underHome"),
    ]
    .map(|(name, pointer)| format!("const {name}: &str = {:?};\n", one_line(&reached, pointer)))
    .concat();
    fs::write(Path::new(&dir).join("socket.rs"), socket).expect("the socket's place is written");
    stories(Path::new(&dir));
    panel(Path::new(&dir));
    tauri_build::build();
}
