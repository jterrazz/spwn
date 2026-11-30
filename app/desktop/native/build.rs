use std::env;
use std::fs;
use std::path::Path;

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
    tauri_build::build();
}
