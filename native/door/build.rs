use std::{env, fs};

// value: the calls of Node-API the door makes, which the program that loads it answers; `src/napi.rs` declares the
// same list.
const HOST: [&str; 18] = [
    "napi_call_threadsafe_function",
    "napi_create_array_with_length",
    "napi_create_bigint_uint64",
    "napi_create_buffer_copy",
    "napi_create_double",
    "napi_create_function",
    "napi_create_object",
    "napi_create_promise",
    "napi_create_string_utf8",
    "napi_create_threadsafe_function",
    "napi_get_cb_info",
    "napi_get_typedarray_info",
    "napi_get_value_double",
    "napi_get_value_string_utf16",
    "napi_release_threadsafe_function",
    "napi_resolve_deferred",
    "napi_set_element",
    "napi_set_named_property",
];

// invariant: the addon for macOS leaves undefined the calls of Node-API named here and nothing else, so a call of the
// system it makes is bound to the system's own library when it is linked. Linked by `rust-lld`, on a host with no SDK
// of macOS, that library is `darwin/libSystem.tbd`: a call it does not name fails the build.
fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=darwin/libSystem.tbd");
    println!("cargo:rerun-if-env-changed=RUSTC_LINKER");
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("macos") {
        return;
    }
    let direct = env::var("RUSTC_LINKER").is_ok_and(|linker| linker.ends_with("rust-lld"));
    for name in HOST {
        if direct {
            println!("cargo:rustc-cdylib-link-arg=-U");
            println!("cargo:rustc-cdylib-link-arg=_{name}");
        } else {
            println!("cargo:rustc-cdylib-link-arg=-Wl,-U,_{name}");
        }
    }
    if direct {
        stand_in();
    }
}

// value: the four names the standard library asks the linker for on macOS, each one the system's one library there.
const ASKED: [&str; 4] = ["System", "c", "m", "iconv"];

// value: the two frameworks the keychain's acts call, each linked against its own list of the names it binds.
const FRAMEWORKS: [&str; 2] = ["CoreFoundation", "Security"];

// invariant: the addon and the guard each link against their own list, so the addon binds no call the guard alone
// makes: `darwin/libSystem.tbd` for the addon, `darwin/supervise.tbd` for `spwn-supervise`. The addon alone is handed
// the frameworks, `darwin/<name>.tbd` each, and the four calls of the Objective-C runtime the sheet is asked through,
// `darwin/objc.tbd`, so the guard binds none of them.
fn stand_in() {
    let out = env::var("OUT_DIR").expect("cargo names the folder a build script writes in");
    for (list, folder) in [("darwin/libSystem.tbd", "door"), ("darwin/supervise.tbd", "supervise")] {
        println!("cargo:rerun-if-changed={list}");
        fs::create_dir_all(format!("{out}/{folder}")).expect("a folder of the build is made");
        for name in ASKED {
            fs::copy(list, format!("{out}/{folder}/lib{name}.tbd")).expect("the list of the system's calls is copied");
        }
    }
    println!("cargo:rerun-if-changed=darwin/objc.tbd");
    fs::copy("darwin/objc.tbd", format!("{out}/door/libobjc.tbd")).expect("the list of the runtime's calls is copied");
    for name in FRAMEWORKS {
        let list = format!("darwin/{name}.tbd");
        println!("cargo:rerun-if-changed={list}");
        let folder = format!("{out}/frameworks/{name}.framework");
        fs::create_dir_all(&folder).expect("a folder of the build is made");
        fs::copy(&list, format!("{folder}/{name}.tbd")).expect("the list of the framework's names is copied");
    }
    println!("cargo:rustc-cdylib-link-arg=-L{out}/door");
    println!("cargo:rustc-cdylib-link-arg=-F{out}/frameworks");
    println!("cargo:rustc-link-arg-bins=-L{out}/supervise");
}
