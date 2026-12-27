use std::cell::RefCell;
use std::io::{ErrorKind, Write};
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Output, Stdio};
use std::sync::atomic::{AtomicU32, Ordering};

struct Laid(Vec<PathBuf>);

impl Drop for Laid {
    fn drop(&mut self) {
        for folder in &self.0 {
            let _ = std::fs::remove_dir_all(folder);
        }
    }
}

thread_local! {
    static LAID: RefCell<Laid> = const { RefCell::new(Laid(Vec::new())) };
}

// invariant: a folder of one proof's own, which only its owner reads, removed whole when the thread of the proof that
// invariant: asked it ends, green or red: a run leaves nothing in the temporary folder.
pub fn folder(name: &str) -> PathBuf {
    static NEXT: AtomicU32 = AtomicU32::new(0);
    let n = NEXT.fetch_add(1, Ordering::Relaxed);
    let folder = std::env::temp_dir().join(format!("spwn-{name}-{}-{n}", std::process::id()));
    let _ = std::fs::remove_dir_all(&folder);
    std::fs::create_dir_all(&folder).unwrap();
    std::fs::set_permissions(&folder, std::fs::Permissions::from_mode(0o700)).unwrap();
    LAID.with_borrow_mut(|laid| laid.0.push(folder.clone()));
    folder
}

// invariant: a program a proof runs is written by a child, never by this process: Linux refuses to run a file someone
// invariant: holds open for writing (ETXTBSY), and a proof beside this one that starts a child at that moment hands it
// invariant: a copy of every file this process holds open, until that child runs its own program.
pub fn program(at: &Path, text: &str) {
    let mut writing = Command::new("/bin/sh")
        .args(["-c", "cat > \"$1\" && chmod 755 \"$1\"", "sh"])
        .arg(at)
        .stdin(Stdio::piped())
        .spawn()
        .unwrap();
    writing.stdin.take().unwrap().write_all(text.as_bytes()).unwrap();
    assert!(writing.wait().unwrap().success(), "{} is written", at.display());
}

// value: what a program the code under test wrote says once it is run: asked again while Linux says a child of another
// value: proof still holds it open, as `program` tells.
pub fn output(program: &Path) -> Output {
    loop {
        match Command::new(program).output() {
            Err(busy) if busy.kind() == ErrorKind::ExecutableFileBusy => std::thread::yield_now(),
            ran => return ran.unwrap(),
        }
    }
}

#[test]
fn a_folder_of_a_proof_is_gone_once_its_thread_ends() {
    // Given - a proof that lays a program in a folder of its own, then ends
    let laid = std::thread::spawn(|| {
        let folder = folder("gone");
        program(&folder.join("said.sh"), "#!/bin/sh\nexit 0\n");
        assert!(folder.join("said.sh").is_file());
        folder
    });

    // Then - nothing of it is left
    assert!(!laid.join().unwrap().exists());
}

// value: each item of a text a mark stands on, trimmed, with its marks, each mark on one line, comments aside.
fn marked(text: &str) -> Vec<(Vec<String>, String)> {
    let mut items = Vec::new();
    let mut marks: Vec<String> = Vec::new();
    let mut open = false;
    for line in text.lines().map(str::trim) {
        if open {
            marks.last_mut().unwrap().push_str(line);
        } else if line.starts_with("#[") {
            marks.push(line.to_string());
        } else if !line.starts_with("//") {
            let on = std::mem::take(&mut marks);
            if !on.is_empty() {
                items.push((on, line.to_string()));
            }
            continue;
        } else {
            continue;
        }
        open = !marks.last().unwrap().ends_with(']');
    }
    items
}

// value: whether a text names a module of its own file: what hides the text hides the proofs of that file with it.
fn names_a_file(text: &str) -> bool {
    text.lines().map(str::trim).any(|line| {
        let public = line.starts_with("pub") && line.contains(" mod ");
        line.ends_with(';') && (line.starts_with("mod ") || public)
    })
}

// value: the body of each module written in place under a condition other than `test`, up to the brace that closes it.
fn conditioned(text: &str) -> Vec<String> {
    let lines: Vec<&str> = text.lines().collect();
    let mut bodies = Vec::new();
    for (at, line) in lines.iter().enumerate() {
        let opens = line.ends_with('{') && line.split_whitespace().any(|word| word == "mod");
        let mut above = lines[..at].iter().rev().take_while(|line| !line.ends_with(['}', ';', '{']));
        let kept = |line: &str| line.starts_with("#[cfg(") && line != "#[cfg(test)]";
        if opens && above.any(|line| kept(line.trim())) {
            let close = format!("{}}}", &line[..line.len() - line.trim_start().len()]);
            let body = lines[at + 1..].iter().take_while(|line| **line != close);
            bodies.push(body.copied().collect::<Vec<_>>().join("\n"));
        }
    }
    bodies
}

// value: what a system could compile a proof away by, in files each a name and its text: a condition other than
// value: `test` on a proof, on a module of its own file or on one that names such a file, on any module among the
// value: proofs, on a whole file of them, or on a whole file that names one; and a proof outside a file of proofs,
// value: where none of this is read.
fn hidden(files: &[(String, String)]) -> Vec<String> {
    let mut found = Vec::new();
    for (path, text) in files {
        let proofs = path.ends_with("_test.rs");
        let headed = text.lines().map(str::trim).any(|line| line.starts_with("#![cfg(") && line != "#![cfg(test)]");
        if headed && (proofs || names_a_file(text)) {
            found.push(format!("{path}: the whole file"));
        }
        if !proofs {
            let within = conditioned(text).into_iter().filter(|body| names_a_file(body));
            found.extend(within.map(|_| format!("{path}: a module that names a file")));
        }
        for (marks, item) in marked(text) {
            let proof = marks.iter().any(|mark| mark == "#[test]");
            let module = item.split_whitespace().any(|word| word == "mod") && (proofs || item.ends_with(';'));
            let kept = marks.iter().any(|mark| mark.starts_with("#[cfg(") && mark != "#[cfg(test)]");
            if (proof && !proofs) || ((proof || module) && kept) {
                found.push(format!("{path}: {} {item}", marks.join(" ")));
            }
        }
    }
    found
}

// invariant: a proof only a Mac can run is still named on any other system, as ignored with its reason, never compiled
// invariant: away: a run on Linux says what it did not prove.
#[test]
fn a_proof_only_a_mac_runs_is_named_as_not_run_elsewhere() {
    // Given - every file of the crate
    let files: Vec<(String, String)> = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/src"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.to_string_lossy().ends_with(".rs"))
        .map(|path| (path.display().to_string(), std::fs::read_to_string(&path).unwrap()))
        .collect();

    // Then - no proof is compiled away, alone or with its module
    let proofs = files.iter().filter(|(path, _)| path.ends_with("_test.rs")).count();
    assert!(proofs > 10, "{proofs}");
    assert_eq!(hidden(&files), Vec::<String>::new());
}

#[test]
fn a_condition_on_a_proof_or_on_what_holds_it_is_found() {
    // Given - a proof hidden each way, then the same with no condition but `test`, and a module of a Mac with no proof
    let mac = "#[cfg(target_os = \"macos\")]";
    let tests = "#[cfg(test)]\n#[path = \"a_test.rs\"]\nmod tests;\n";
    let ways = [
        ("a_test.rs", format!("{mac}\n#[test]\nfn a() {{}}\n")),
        ("a_test.rs", format!("#[test]\n// why\n{mac}\nfn a() {{}}\n")),
        ("a_test.rs", "#![cfg(target_os = \"macos\")]\n#[test]\nfn a() {}\n".to_string()),
        ("a_test.rs", format!("{mac}\nmod on_mac {{\n    #[test]\n    fn a() {{}}\n}}\n")),
        ("a.rs", format!("#[cfg(test)]\n{mac}\n#[path = \"a_test.rs\"]\nmod tests;\n")),
        ("a.rs", "#[cfg(all(\n    test,\n    target_os = \"macos\"\n))]\nmod tests;\n".to_string()),
        ("main.rs", format!("{mac}\npub mod a;\n")),
        ("a.rs", format!("{mac}\nmod mac {{\n    #[test]\n    fn a() {{}}\n}}\n")),
        ("a.rs", format!("//! a\n#![cfg(target_os = \"macos\")]\n{tests}")),
        ("a.rs", format!("#![cfg(any(\n    windows,\n    target_os = \"macos\"\n))]\n{tests}")),
        ("a.rs", format!("{mac}\nmod mac {{\n    fn a() {{}}\n    {tests}}}\n")),
    ];
    let plain = [
        ("a_test.rs", "#[test]\n#[cfg_attr(not(target_os = \"macos\"), ignore = \"a Mac\")]\nfn a() {}\n".to_string()),
        ("a.rs", tests.to_string()),
        ("a.rs", format!("{mac}\nmod mac {{\n    fn a() {{}}\n}}\n{tests}")),
        ("a.rs", "#![cfg(target_os = \"macos\")]\nfn a() {}\n".to_string()),
        ("a.rs", format!("#![cfg_attr(not(target_os = \"macos\"), allow(dead_code))]\n{tests}")),
    ];
    let found = |(path, text): &(&str, String)| hidden(&[((*path).to_string(), text.clone())]).len();

    // Then - each of the first is found once, and none of the others
    assert_eq!(ways.iter().map(found).collect::<Vec<usize>>(), vec![1; 11]);
    assert_eq!(plain.iter().map(found).collect::<Vec<usize>>(), vec![0; 5]);
}
