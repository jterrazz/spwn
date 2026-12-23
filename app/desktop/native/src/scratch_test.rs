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

// invariant: a proof only a Mac can run is still named on any other system, as ignored with its reason, never compiled
// invariant: away: a run on Linux says what it did not prove.
#[test]
fn a_proof_only_a_mac_runs_is_named_as_not_run_elsewhere() {
    // Given - every proof of the crate
    let proofs: Vec<(String, String)> = std::fs::read_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/src"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.to_string_lossy().ends_with("_test.rs"))
        .map(|path| (path.display().to_string(), std::fs::read_to_string(&path).unwrap()))
        .collect();

    // When - the lines about each `#[test]` are read for a condition on the system
    let hidden: Vec<String> = proofs
        .iter()
        .flat_map(|(path, text)| {
            let lines: Vec<&str> = text.lines().map(str::trim).collect();
            lines
                .split(|line| !line.starts_with("#["))
                .filter(|marks| marks.contains(&"#[test]") && marks.iter().any(|mark| mark.starts_with("#[cfg(")))
                .map(|marks| format!("{path}: {}", marks.join(" ")))
                .collect::<Vec<String>>()
        })
        .collect();

    // Then - none is compiled away
    assert!(proofs.len() > 10, "{}", proofs.len());
    assert_eq!(hidden, Vec::<String>::new());
}
