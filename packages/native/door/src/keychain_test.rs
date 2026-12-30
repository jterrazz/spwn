use crate::keychain::{self, PARAM};

#[test]
fn an_unsound_path_or_item_is_refused_before_the_framework_is_asked() {
    // Given - invalid paths and item names for each keychain operation
    let refused = [
        keychain::find("relative/proof.keychain-db", "vault.a").err(),
        keychain::find("/tmp/a\0b", "vault.a").err(),
        keychain::find("/tmp/proof.keychain-db", "").err(),
        keychain::find("/tmp/proof.keychain-db", "vault\0a").err(),
        keychain::keep("/tmp/proof.keychain-db", &"k".repeat(256), b"v", false).err(),
        keychain::add("relative", "vault.a", b"v").err(),
        keychain::delete("relative", "vault.a").err(),
        keychain::forget("relative").err(),
        keychain::holds("relative", "vault.a").err(),
        keychain::holds("/tmp/proof.keychain-db", "").err(),
    ];

    // Then - all requests return the parameter error before opening a keychain
    assert_eq!(refused, [Some(PARAM); 10]);
}

#[test]
fn a_path_through_a_dot_or_ending_in_a_link_is_refused_before_the_framework_is_asked() {
    // Given - a temporary directory with a symbolic link and paths containing dot components
    let folder = std::env::temp_dir().join(format!("door-keychain-link-{}", std::process::id()));
    std::fs::create_dir_all(&folder).expect("the folder of the proof is made");
    let link = folder.join("link.keychain-db");
    let _ = std::fs::remove_file(&link);
    std::os::unix::fs::symlink(folder.join("proof.keychain-db"), &link).expect("a link is made");
    let link = link.to_string_lossy().into_owned();

    // When - the operations receive these names
    let refused = [
        keychain::find(&link, "vault.a").err(),
        keychain::keep(&link, "vault.a", b"v", false).err(),
        keychain::delete(&link, "vault.a").err(),
        keychain::forget(&link).err(),
        keychain::forget("/tmp/../tmp/proof.keychain-db").err(),
        keychain::forget("/tmp/./proof.keychain-db").err(),
        keychain::find("/tmp/proof.keychain-db/..", "vault.a").err(),
    ];
    let _ = std::fs::remove_dir_all(&folder);

    // Then - each path is refused as an invalid parameter
    assert_eq!(refused, [Some(PARAM); 7]);
}

#[cfg(not(target_os = "macos"))]
#[test]
fn every_act_answers_unimplemented_where_no_keychain_is() {
    // Given - a valid absolute path on a host without a macOS keychain
    let path = "/tmp/proof.keychain-db";

    // When - the client tries each operation
    let answered = [
        keychain::find(path, "vault.a").map(|_| ()).err(),
        keychain::keep(path, "vault.a", b"v", false).err(),
        keychain::add(path, "vault.a", b"v").err(),
        keychain::delete(path, "vault.a").err(),
        keychain::forget(path).map(|_| ()).err(),
        keychain::holds(path, "vault.a").err(),
    ];

    // Then - every operation reports that the feature is unavailable
    assert_eq!(answered, [Some(keychain::UNIMPLEMENTED); 6]);
}

#[cfg(target_os = "macos")]
mod mac {
    use std::path::PathBuf;
    use std::process::Command;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::{Mutex, MutexGuard, PoisonError};
    use std::fs;
    use std::time::{Duration, Instant};

    use crate::keychain;

    const SECURITY: &str = "/usr/bin/security";
    const NOT_FOUND: i32 = 25300;
    const DUPLICATE: i32 = 25299;
    const AUTH_FAILED: i32 = 25293;
    const NO_SUCH_KEYCHAIN: i32 = 25294;

    // value: the items laid beside spwn's own, which no act may reach: the Spwn before this one's, a neighbour named
    // like spwn's service, and another app's whose account is an item of spwn's or its very service.
    const LOOKALIKES: [(&str, &str); 4] = [
        ("sh.spwn", "vault.a"),
        ("sh.spwn.next.other", "vault.a"),
        ("com.other.app", "vault.a"),
        ("com.other.app", "sh.spwn.next"),
    ];

    static MADE: AtomicUsize = AtomicUsize::new(0);

    // invariant: the framework's user interaction is the process's, turned off for an act and set back after it, so
    // the proofs of the keychain run one at a time, as the program's one thread runs its acts.
    static SERIAL: Mutex<()> = Mutex::new(());

    fn serial() -> MutexGuard<'static, ()> {
        SERIAL.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn security(args: &[&str]) -> (i32, String) {
        let ran = Command::new(SECURITY).args(args).env_clear().output().expect("security runs");
        (ran.status.code().unwrap_or(-1), String::from_utf8_lossy(&ran.stdout).into_owned())
    }

    // invariant: a keychain of a proof is a file of a folder of its own, never `login.keychain-db`, made with a
    // throwaway password, never locked by time, and deleted when the proof ends, however it ends.
    struct Proof {
        folder: PathBuf,
        path: String,
    }

    impl Proof {
        fn made() -> Proof {
            let at = MADE.fetch_add(1, Ordering::SeqCst);
            let folder = std::env::temp_dir().join(format!("door-keychain-{}-{at}", std::process::id()));
            fs::create_dir_all(&folder).expect("the folder of the proof is made");
            let path = folder.join("proof.keychain-db").to_string_lossy().into_owned();
            assert_eq!(security(&["create-keychain", "-p", "throwaway", &path]).0, 0);
            assert_eq!(security(&["set-keychain-settings", &path]).0, 0);
            for (service, account) in LOOKALIKES {
                let value = format!("kept by {service}");
                assert_eq!(security(&["add-generic-password", "-s", service, "-a", account, "-w", &value, &path]).0, 0);
            }
            Proof { folder, path }
        }

        fn lookalikes(&self) -> Vec<String> {
            LOOKALIKES
                .iter()
                .map(|(service, account)| security(&["find-generic-password", "-s", service, "-a", account, "-w", &self.path]).1)
                .collect()
        }
    }

    impl Drop for Proof {
        fn drop(&mut self) {
            security(&["delete-keychain", &self.path]);
            let _ = fs::remove_dir_all(&self.folder);
        }
    }

    fn whole() -> Vec<String> {
        LOOKALIKES.iter().map(|(service, _)| format!("kept by {service}\n")).collect()
    }

    type Ref = *const core::ffi::c_void;

    extern "C" {
        static kSecClass: Ref;
        static kSecClassGenericPassword: Ref;
        static kSecUseAuthenticationUI: Ref;
        static kSecUseAuthenticationUIFail: Ref;
        fn CFDictionaryGetValue(dictionary: Ref, key: Ref) -> Ref;
        fn SecKeychainGetUserInteractionAllowed(allowed: *mut u8) -> i32;
        fn SecKeychainSetUserInteractionAllowed(allowed: u8) -> i32;
    }

    fn interaction() -> u8 {
        let mut now = 2;
        assert_eq!(unsafe { SecKeychainGetUserInteractionAllowed(&mut now) }, 0);
        now
    }

    #[test]
    fn every_act_is_asked_of_a_generic_password_with_no_person_to_ask() {
        // Given - a Mac with user interaction initially allowed
        let _one = serial();
        assert_eq!(unsafe { SecKeychainSetUserInteractionAllowed(1) }, 0);

        // When - the client constructs a query and runs an operation
        let query = keychain::unprompted(&[]).expect("a query is made");
        let names = |key: Ref, value: Ref| unsafe { CFDictionaryGetValue(query.0, key) } == value;
        let asked = unsafe {
            (names(kSecClass, kSecClassGenericPassword), names(kSecUseAuthenticationUI, kSecUseAuthenticationUIFail))
        };
        let during = keychain::unasked(|| Ok(interaction()));

        // Then - it asks for a generic password without prompting and restores interaction
        assert_eq!((asked, during, interaction()), ((true, true), Ok(0), 1));
    }

    #[test]
    fn acts_asked_from_two_threads_at_once_leave_the_interaction_as_it_was() {
        // Given - an isolated keychain with interaction enabled
        let _one = serial();
        let proof = Proof::made();
        assert_eq!(unsafe { SecKeychainSetUserInteractionAllowed(1) }, 0);

        // When - two threads issue simultaneous requests over repeated rounds
        let rounds: Vec<_> = (0..20)
            .map(|_| {
                let threads: Vec<_> = ["vault.a", "vault.b"]
                    .into_iter()
                    .map(|item| {
                        let path = proof.path.clone();
                        std::thread::spawn(move || {
                            (0..25)
                                .map(|at| {
                                    let value = format!("{item} {at}");
                                    keychain::keep(&path, item, value.as_bytes(), false)?;
                                    keychain::find(&path, item).map(|found| found == value.as_bytes())
                                })
                                .collect::<Vec<_>>()
                        })
                    })
                    .collect();
                let answered: Vec<_> = threads.into_iter().flat_map(|one| one.join().expect("a thread ends")).collect();
                (answered, interaction())
            })
            .collect();

        // Then - every operation succeeds and each round restores interaction
        assert_eq!(rounds, vec![(vec![Ok(true); 50], 1); 20]);
    }

    #[test]
    fn a_value_is_kept_found_replaced_deleted_and_forgotten_and_no_lookalike_is_reached() {
        // Given - a disposable keychain with similar entries and a binary value
        let _one = serial();
        let proof = Proof::made();
        let path = proof.path.as_str();
        let every: Vec<u8> = (0..1500u32).map(|at| ((at * 89 + 7) % 256) as u8).collect();

        // When - two items are stored, one is replaced and both are removed
        let unkept = keychain::find(path, "vault.a").err();
        keychain::keep(path, "vault.a", b"first", false).expect("kept");
        keychain::keep(path, "vault.a", b"second", false).expect("kept again");
        keychain::keep(path, "vault.b", &every, false).expect("kept");
        let found = [keychain::find(path, "vault.a"), keychain::find(path, "vault.b")];
        let deleted = [keychain::delete(path, "vault.a").err(), keychain::delete(path, "vault.a").err()];
        let gone = keychain::find(path, "vault.a").err();
        let forgotten = [keychain::forget(path), keychain::forget(path)];

        // Then - both values round-trip intact and only the selected entries disappear
        assert_eq!(unkept, Some(NOT_FOUND));
        assert_eq!(found, [Ok(b"second".to_vec()), Ok(every)]);
        assert_eq!(deleted, [None, Some(NOT_FOUND)]);
        assert_eq!(gone, Some(NOT_FOUND));
        assert_eq!(forgotten, [Ok(1), Ok(0)]);
        assert_eq!(proof.lookalikes(), whole());
    }

    #[test]
    fn a_value_added_is_read_back_whole_and_never_takes_the_place_of_one_there() {
        // Given - one occupied name and one free name
        let _one = serial();
        let proof = Proof::made();
        let path = proof.path.as_str();
        keychain::keep(path, "vault.a", b"there before", false).expect("kept");

        // When - the same new value is added to both
        let added = [keychain::add(path, "vault.a", b"typed"), keychain::add(path, "vault.b", b"typed")];
        let found = [keychain::find(path, "vault.a"), keychain::find(path, "vault.b")];

        // Then - the existing value is preserved and the new entry can be read in full
        assert_eq!(added, [Err(DUPLICATE), Ok(())]);
        assert_eq!(found, [Ok(b"there before".to_vec()), Ok(b"typed".to_vec())]);
        assert_eq!(proof.lookalikes(), whole());
    }

    #[test]
    fn an_item_is_said_there_or_not_by_a_status_alone() {
        // Given - a new temporary keychain
        let _one = serial();
        let proof = Proof::made();
        let path = proof.path.as_str();

        // When - the client checks for two items before and after storing one and locking the keychain
        let before = keychain::holds(path, "vault.a");
        keychain::keep(path, "vault.a", b"mine", false).expect("kept");
        let after = [keychain::holds(path, "vault.a"), keychain::holds(path, "vault.b")];
        assert_eq!(security(&["lock-keychain", path]).0, 0);
        let locked = keychain::holds(path, "vault.a");
        assert_eq!(security(&["unlock-keychain", "-p", "throwaway", path]).0, 0);

        // Then - the status distinguishes presence, absence and restricted access
        assert_eq!((before, after, locked), (Err(NOT_FOUND), [Ok(()), Err(NOT_FOUND)], Err(AUTH_FAILED)));
    }

    #[test]
    fn a_locked_keychain_answers_at_once_that_no_person_may_be_asked() {
        // Given - two saved items in a locked test keychain
        let _one = serial();
        let proof = Proof::made();
        let path = proof.path.as_str();
        keychain::keep(path, "vault.a", b"mine", false).expect("kept");
        keychain::keep(path, "vault.b", b"mine", false).expect("kept");
        assert_eq!(security(&["lock-keychain", path]).0, 0);

        // When - the client attempts reads, writes and removal without a prompt
        let started = Instant::now();
        let refused = [
            keychain::keep(path, "vault.c", b"v", false).err(),
            keychain::keep(path, "vault.a", b"v", false).err(),
            keychain::find(path, "vault.a").map(|_| ()).err(),
        ];
        let deleted = keychain::delete(path, "vault.a");
        let forgotten = keychain::forget(path);
        let took = started.elapsed();
        assert_eq!(security(&["unlock-keychain", "-p", "throwaway", path]).0, 0);

        // Then - access fails promptly and removal leaves unrelated entries intact
        assert_eq!(refused, [Some(AUTH_FAILED); 3]);
        assert!(took < Duration::from_secs(2), "the locked keychain took {took:?}");
        assert_eq!((deleted, forgotten), (Ok(()), Ok(1)));
        assert_eq!(keychain::find(path, "vault.b").err(), Some(NOT_FOUND));
        assert_eq!(proof.lookalikes(), whole());
    }

    #[test]
    fn a_path_at_which_no_keychain_stands_is_never_read_as_one_that_holds_nothing() {
        // Given - a missing file, an ordinary file and a folder
        let _one = serial();
        let proof = Proof::made();
        let missing = proof.folder.join("missing.keychain-db").to_string_lossy().into_owned();
        let plain = proof.folder.join("plain.keychain-db");
        fs::write(&plain, b"no keychain").expect("a plain file is written");
        let plain = plain.to_string_lossy().into_owned();
        let folder = proof.folder.to_string_lossy().into_owned();

        // When - the client addresses each path as a keychain
        let answered: Vec<_> = [missing.as_str(), plain.as_str(), folder.as_str()]
            .iter()
            .map(|path| {
                [
                    keychain::find(path, "vault.a").map(|_| ()).err(),
                    keychain::holds(path, "vault.a").err(),
                    keychain::keep(path, "vault.a", b"v", false).err(),
                    keychain::delete(path, "vault.a").err(),
                    keychain::forget(path).map(|_| ()).err(),
                ]
            })
            .collect();

        // Then - path errors stay distinct from a missing item and the ordinary file stays intact
        assert_eq!(answered[0], [Some(NO_SUCH_KEYCHAIN); 5]);
        assert!(answered.iter().flatten().all(|told| told.is_some_and(|why| why != NOT_FOUND)), "{answered:?}");
        assert_eq!(fs::read(&plain).expect("the plain file stays"), b"no keychain");
    }
}
