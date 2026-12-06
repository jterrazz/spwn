use std::env;
use std::fs;
use std::path::Path;
use std::process::Command;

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
    for framework in [
        "AppKit",
        "SwiftUI",
        "UserNotifications",
        "ServiceManagement",
        "LocalAuthentication",
        "SystemConfiguration",
    ] {
        println!("cargo:rustc-link-lib=framework={framework}");
    }
}

// invariant: the app is built as the channel the build names, whose words the Rust takes by `env!`; a release never
// invariant: carries the features of development, which read the words of a launch and draw the demo, so a build of
// invariant: the channel `release` with `dev` stops here, before anything is compiled.
fn channel() {
    println!("cargo:rerun-if-env-changed=SPWN_CHANNEL");
    let channel = env::var("SPWN_CHANNEL").expect("the build names its channel, release or next");
    assert!(
        !(channel == "release" && env::var_os("CARGO_FEATURE_DEV").is_some()),
        "a release never carries the features of development"
    );
}

fn main() {
    channel();
    let dir = env::var("OUT_DIR").expect("cargo sets OUT_DIR");
    stories(Path::new(&dir));
    panel(Path::new(&dir));
    tauri_build::build();
}
