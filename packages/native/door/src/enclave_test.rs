use core::ffi::{c_int, c_void};
use std::sync::mpsc::{channel, Sender};
use std::time::Duration;

use crate::enclave::{self, PARAM};

unsafe extern "C" fn told(context: *mut c_void, answer: c_int) {
    let tells = Box::from_raw(context.cast::<Sender<c_int>>());
    let _ = tells.send(answer);
}

// invariant: a test that may show the sheet fails where no marker is, and never passes there unrun.
#[cfg(target_os = "macos")]
pub(crate) fn on_a_marked_guest() {
    let marked = std::path::Path::new("/var/tmp/spwn-proof-guest").exists();
    assert!(marked, "refused: the sheet is asked for a proof on a marked guest alone");
}

// value: what the sheet answers a reason, waited for no longer than a sheet nobody can see takes to say so.
pub(crate) fn asked(reason: &str) -> Option<c_int> {
    let (tells, told_of) = channel::<c_int>();
    unsafe { enclave::ask(reason, told, Box::into_raw(Box::new(tells)).cast()) };
    told_of.recv_timeout(Duration::from_secs(20)).ok()
}

#[test]
fn a_wrapping_that_is_none_or_past_its_bound_is_refused_before_the_framework_is_asked() {
    // Given - empty data and a value one byte over the size limit
    let long = vec![7u8; 4097];
    let refused = [
        enclave::public(&[]).err(),
        enclave::public(&long).err(),
        enclave::sign(&[], b"hello").err(),
        enclave::sign(&long, b"hello").err(),
    ];

    // Then - both operations return a parameter error for each size
    assert_eq!(refused, [Some(PARAM); 4]);
}

#[cfg(not(target_os = "macos"))]
#[test]
fn every_act_answers_unimplemented_where_no_enclave_is_and_nobody_is_at_a_sheet() {
    // Given - a host without the macOS framework
    let answered = [
        enclave::create().err(),
        enclave::public(&[1, 2, 3]).err(),
        enclave::sign(&[1, 2, 3], b"hello").err(),
    ];

    // Then - the key operations report unavailable support and no prompt can appear
    assert_eq!(answered, [Some(enclave::UNIMPLEMENTED); 3]);
    assert_eq!(asked("let phone in"), Some(enclave::ABSENT));
}

#[cfg(target_os = "macos")]
mod mac {
    use crate::enclave;

    // value: the framework's own refusal of a key it will not hand out, errSecUnimplemented negated.
    const NOT_EXPORTED: i32 = 4;

    // value: LAPolicyDeviceOwnerAuthenticationWithBiometrics.
    const BIOMETRY: isize = 1;

    #[test]
    fn a_key_made_is_restored_from_its_wrapping_as_the_same_key_every_time() {
        // Given - two independently created test keys
        let wrapping = enclave::create().expect("the enclave makes a key");
        let other = enclave::create().expect("the enclave makes a second key");

        // When - the first is reopened twice and the second once
        let points = [
            enclave::public(&wrapping).expect("the wrapping is restored"),
            enclave::public(&wrapping).expect("the wrapping is restored again"),
        ];
        let another = enclave::public(&other).expect("the second wrapping is restored");

        // Then - the first has a stable public representation distinct from the second
        assert_eq!((points[0].len(), points[0][0]), (65, 4));
        assert_eq!(points[0], points[1]);
        assert_ne!(points[0], another);
    }

    #[test]
    fn a_signature_has_the_asn1_header_and_size() {
        // Given - a disposable key and a fixed message
        let wrapping = enclave::create().expect("the enclave makes a key");

        // When - the framework signs the message
        let signature = enclave::sign(&wrapping, b"hello from this Mac").expect("the enclave signs");

        // Then - the signature has the expected ASN.1 header and size
        assert_eq!(signature[0], 0x30);
        assert!((68..=72).contains(&signature.len()), "{} bytes", signature.len());
    }

    // value: the places of a wrapping a proof alters, one byte in thirteen with its first and its last: every part of
    // it, since the enclave takes about a second to refuse each.
    fn places(length: usize) -> Vec<usize> {
        (0..length).step_by(13).chain([length - 1]).collect()
    }

    #[test]
    fn each_sampled_change_to_a_wrapping_is_refused() {
        // Given - a stored test key
        let wrapping = enclave::create().expect("the enclave makes a key");

        // When - the framework reads each damaged sample
        let taken: Vec<usize> = places(wrapping.len())
            .into_iter()
            .filter(|at| {
                let mut altered = wrapping.clone();
                altered[*at] ^= 0x01;
                enclave::public(&altered).is_ok()
            })
            .collect();

        // Then - every sampled input is rejected
        assert_eq!(taken, Vec::<usize>::new(), "the places of a byte whose change still answered a public key");
    }

    #[test]
    fn bytes_no_enclave_wrapped_are_refused() {
        // Given - one stored test key
        let wrapping = enclave::create().expect("the enclave makes a key");

        // When - the framework receives incomplete or unrelated data
        let refused = [
            enclave::public(&wrapping[..wrapping.len() - 1]).is_err(),
            enclave::public(&[0x04; 284]).is_err(),
            enclave::sign(&wrapping[..wrapping.len() / 2], b"hello").is_err(),
            enclave::sign(b"no wrapping at all", b"hello").is_err(),
        ];

        // Then - none of the requests succeeds
        assert_eq!(refused, [true; 4]);
    }

    #[test]
    fn the_private_half_of_a_key_is_never_handed_out() {
        // Given - a test key created in the enclave
        let wrapping = enclave::create().expect("the enclave makes a key");

        // Then - the framework reports that private material cannot be exported
        assert_eq!(enclave::exported(&wrapping).err(), Some(NOT_EXPORTED));
    }

    #[test]
    fn only_the_sheet_that_recognised_the_owner_accepts_and_only_his_refusal_or_failure_declines() {
        // Given - the possible system replies to an owner authentication prompt
        let answered = [
            enclave::replied_to(true, None),
            enclave::replied_to(true, Some(-1)),
            enclave::replied_to(false, None),
            enclave::replied_to(false, Some(-1)),
            enclave::replied_to(false, Some(-2)),
            enclave::replied_to(false, Some(-5)),
            enclave::replied_to(false, Some(0)),
        ];

        // Then - success, refusal and inability to show a prompt remain distinct
        assert_eq!(
            answered,
            [
                enclave::ACCEPTED,
                enclave::ACCEPTED,
                enclave::ABSENT,
                enclave::DECLINED,
                enclave::DECLINED,
                enclave::ABSENT,
                enclave::ABSENT,
            ]
        );
    }

    // invariant: nobody who cannot be asked is waited for: where the system cannot evaluate the policy, the one who
    // asked is told before the call returns. The policy is Touch ID alone, which a guest has none of; it runs on a
    // marked guest alone, since a Mac with a finger to read would show its sheet.
    #[test]
    #[ignore = "runs on a marked guest alone, by make guest-sheet"]
    fn nobody_who_cannot_be_asked_is_told_at_once() {
        // Given - a marked Mac guest without Touch ID and a callback recording the response
        crate::enclave_test::on_a_marked_guest();
        let (tells, told_of) = std::sync::mpsc::channel::<core::ffi::c_int>();
        unsafe extern "C" fn told(context: *mut core::ffi::c_void, answer: core::ffi::c_int) {
            let tells = Box::from_raw(context.cast::<std::sync::mpsc::Sender<core::ffi::c_int>>());
            let _ = tells.send(answer);
        }

        // When - a Touch ID prompt is requested
        unsafe { enclave::ask_under(BIOMETRY, "let phone in", told, Box::into_raw(Box::new(tells)).cast()) };

        // Then - absence is reported before the call returns
        assert_eq!(told_of.try_recv().ok(), Some(enclave::ABSENT));
    }
}
