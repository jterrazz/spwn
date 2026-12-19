use alloc::vec::Vec;
use core::ffi::c_int;

use crate::verbs::Answer;

// value: the statuses of the Security framework the door answers by itself, each as a refusal: a keychain act is
// answered by the status negated, so the program reads the framework's own number, below zero.
pub const PARAM: c_int = 50;

// invariant: a keychain is named by a whole path, with no `.` or `..` in it and no link at its end, and an item by a
// name of its own: no act reaches the keychains a search list names, or a file another name points to, and no item is
// matched by anything but its account under the one service.
fn sound(path: &str, item: Option<&str>) -> Answer<()> {
    let dotted = path.split('/').any(|step| step == "." || step == "..");
    if !path.starts_with('/') || path.contains('\0') || dotted || linked(path) {
        return Err(PARAM);
    }
    match item {
        Some(name) if name.is_empty() || name.len() > 255 || name.contains('\0') => Err(PARAM),
        _ => Ok(()),
    }
}

fn linked(path: &str) -> bool {
    let Ok(named) = alloc::ffi::CString::new(path) else { return true };
    let mut stat: libc::stat = unsafe { core::mem::zeroed() };
    let found = unsafe { libc::fstatat(libc::AT_FDCWD, named.as_ptr(), &mut stat, libc::AT_SYMLINK_NOFOLLOW) };
    found == 0 && stat.st_mode & libc::S_IFMT == libc::S_IFLNK
}

#[cfg(not(target_os = "macos"))]
mod acts {
    use super::*;

    // value: errSecUnimplemented negated: a system with no keychain answers it to every act that is sound.
    pub const UNIMPLEMENTED: c_int = 4;

    pub fn find(path: &str, item: &str) -> Answer<Vec<u8>> {
        sound(path, Some(item))?;
        Err(UNIMPLEMENTED)
    }

    pub fn keep(path: &str, item: &str, _value: &[u8]) -> Answer<()> {
        sound(path, Some(item))?;
        Err(UNIMPLEMENTED)
    }

    pub fn delete(path: &str, item: &str) -> Answer<()> {
        sound(path, Some(item))?;
        Err(UNIMPLEMENTED)
    }

    pub fn forget(path: &str) -> Answer<u32> {
        sound(path, None)?;
        Err(UNIMPLEMENTED)
    }
}

#[cfg(target_os = "macos")]
mod acts {
    use super::*;
    use alloc::ffi::CString;
    use alloc::vec;
    use core::ffi::{c_char, c_void};
    use core::ptr::{null, null_mut};
    use core::sync::atomic::{AtomicBool, Ordering};

    type Ref = *const c_void;

    #[repr(C)]
    struct Callbacks {
        _opaque: [u8; 0],
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFTypeDictionaryKeyCallBacks: Callbacks;
        static kCFTypeDictionaryValueCallBacks: Callbacks;
        static kCFTypeArrayCallBacks: Callbacks;
        static kCFBooleanTrue: Ref;
        fn CFDictionaryCreate(
            allocator: Ref,
            keys: *const Ref,
            values: *const Ref,
            count: isize,
            keyed: *const Callbacks,
            valued: *const Callbacks,
        ) -> Ref;
        fn CFArrayCreate(allocator: Ref, values: *const Ref, count: isize, called: *const Callbacks) -> Ref;
        fn CFArrayGetCount(array: Ref) -> isize;
        fn CFArrayGetValueAtIndex(array: Ref, at: isize) -> Ref;
        fn CFArrayGetTypeID() -> usize;
        fn CFDataCreate(allocator: Ref, bytes: *const u8, length: isize) -> Ref;
        fn CFDataGetBytePtr(data: Ref) -> *const u8;
        fn CFDataGetLength(data: Ref) -> isize;
        fn CFDataGetTypeID() -> usize;
        fn CFGetTypeID(any: Ref) -> usize;
        fn CFRelease(any: Ref);
        fn CFStringCreateWithBytes(allocator: Ref, bytes: *const u8, length: isize, encoding: u32, external: u8) -> Ref;
    }

    #[link(name = "Security", kind = "framework")]
    extern "C" {
        static kSecAttrAccount: Ref;
        static kSecAttrLabel: Ref;
        static kSecAttrService: Ref;
        static kSecClass: Ref;
        static kSecClassGenericPassword: Ref;
        static kSecMatchLimit: Ref;
        static kSecMatchLimitAll: Ref;
        static kSecMatchSearchList: Ref;
        static kSecReturnData: Ref;
        static kSecReturnRef: Ref;
        static kSecUseAuthenticationUI: Ref;
        static kSecUseAuthenticationUIFail: Ref;
        static kSecUseKeychain: Ref;
        static kSecValueData: Ref;
        static kSecValueRef: Ref;
        fn SecItemAdd(attributes: Ref, result: *mut Ref) -> i32;
        fn SecItemCopyMatching(query: Ref, result: *mut Ref) -> i32;
        fn SecItemDelete(query: Ref) -> i32;
        fn SecItemUpdate(query: Ref, attributes: Ref) -> i32;
        fn SecKeychainGetStatus(keychain: Ref, status: *mut u32) -> i32;
        fn SecKeychainGetUserInteractionAllowed(allowed: *mut u8) -> i32;
        fn SecKeychainOpen(path: *const c_char, keychain: *mut Ref) -> i32;
        fn SecKeychainSetUserInteractionAllowed(allowed: u8) -> i32;
    }

    // value: the one service the door reaches in a keychain: its channel's own, the id the build hands it, matched
    // whole. No act takes another, a class other than a generic password, or any attribute but the account of an item.
    const SERVICE: &str = env!("SPWN_ID");

    // value: kCFStringEncodingUTF8; errSecItemNotFound, errSecDecode and errSecAuthFailed negated; and
    // errSecNoAccessForItem negated, which the door answers for an item whose access does not name this program.
    const UTF8: u32 = 0x0800_0100;
    const NOT_FOUND: c_int = 25300;
    const DECODE: c_int = 26275;
    const AUTH_FAILED: c_int = 25293;
    pub const NO_ACCESS: c_int = 25243;

    // value: an object of Core Foundation the door made or was handed, let go when it is dropped.
    pub struct Held(pub Ref);

    impl Drop for Held {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { CFRelease(self.0) };
            }
        }
    }

    fn held(made: Ref) -> Answer<Held> {
        if made.is_null() {
            return Err(PARAM);
        }
        Ok(Held(made))
    }

    // invariant: a status of the framework is answered above zero whatever its sign, so the program reads every one as a
    // refusal, never as a count.
    fn status(told: i32) -> Answer<()> {
        match told {
            0 => Ok(()),
            number => Err(number.checked_abs().unwrap_or(c_int::MAX)),
        }
    }

    fn text(written: &str) -> Answer<Held> {
        held(unsafe { CFStringCreateWithBytes(null(), written.as_ptr(), written.len() as isize, UTF8, 0) })
    }

    fn dictionary(pairs: &[(Ref, Ref)]) -> Answer<Held> {
        let keys: Vec<Ref> = pairs.iter().map(|pair| pair.0).collect();
        let values: Vec<Ref> = pairs.iter().map(|pair| pair.1).collect();
        held(unsafe {
            CFDictionaryCreate(
                null(),
                keys.as_ptr(),
                values.as_ptr(),
                pairs.len() as isize,
                &raw const kCFTypeDictionaryKeyCallBacks,
                &raw const kCFTypeDictionaryValueCallBacks,
            )
        })
    }

    // invariant: the keychain is the file at the path and no other, opened by it, and asked its status before any act,
    // so a path at which no keychain stands answers the framework's refusal, never an item that is not found; the
    // status says whether it is unlocked (kSecUnlockStateStatus).
    fn opened(path: &str) -> Answer<(Held, bool)> {
        let named = CString::new(path).map_err(|_| PARAM)?;
        let mut keychain = null();
        status(unsafe { SecKeychainOpen(named.as_ptr(), &mut keychain) })?;
        let keychain = held(keychain)?;
        let mut state = 0u32;
        status(unsafe { SecKeychainGetStatus(keychain.0, &mut state) })?;
        Ok((keychain, state & 1 != 0))
    }

    // invariant: every dictionary the framework is asked with names a generic password, and tells it to fail rather
    // than ask a person.
    pub fn unprompted(pairs: &[(Ref, Ref)]) -> Answer<Held> {
        let mut all = unsafe { vec![(kSecClass, kSecClassGenericPassword), (kSecUseAuthenticationUI, kSecUseAuthenticationUIFail)] };
        all.extend_from_slice(pairs);
        dictionary(&all)
    }

    // invariant: no act draws a prompt. In a session with a screen, a keychain file that is locked makes securityd ask
    // SecurityAgent to unlock it on an add, whatever kSecUseAuthenticationUIFail says (macOS 26.6.2, T1-ENGINE-2B's
    // proof), so the framework's user interaction is turned off for the act, then set back as it was: a keychain
    // locked answers errSecAuthFailed at once, never a dialog that waits on a person. The interaction is the process's,
    // so one act at a time holds it, and it is set back when the act ends, however it ends.
    pub fn unasked<T>(act: impl FnOnce() -> Answer<T>) -> Answer<T> {
        while ASKING.compare_exchange_weak(false, true, Ordering::Acquire, Ordering::Relaxed).is_err() {
            core::hint::spin_loop();
        }
        let mut held = Unasked(1);
        status(unsafe { SecKeychainGetUserInteractionAllowed(&mut held.0) })?;
        status(unsafe { SecKeychainSetUserInteractionAllowed(0) })?;
        act()
    }

    static ASKING: AtomicBool = AtomicBool::new(false);

    struct Unasked(u8);

    impl Drop for Unasked {
        fn drop(&mut self) {
            unsafe { SecKeychainSetUserInteractionAllowed(self.0) };
            ASKING.store(false, Ordering::Release);
        }
    }

    // invariant: every act is asked of a generic password under the one service, in the one keychain named, with the
    // framework told to fail rather than ask a person.
    fn asked<T>(path: &str, item: Option<&str>, more: &[(Ref, Ref)], act: impl FnOnce(Ref, Ref) -> Answer<T>) -> Answer<T> {
        sound(path, item)?;
        unasked(|| queried(path, item, more, act))
    }

    // invariant: errSecAuthFailed from a keychain that is unlocked is no lock: the item's access does not name this
    // program, as after a build whose signature differs from the one that kept it.
    fn queried<T>(path: &str, item: Option<&str>, more: &[(Ref, Ref)], act: impl FnOnce(Ref, Ref) -> Answer<T>) -> Answer<T> {
        let (keychain, unlocked) = opened(path)?;
        let list = held(unsafe { CFArrayCreate(null(), &keychain.0, 1, &raw const kCFTypeArrayCallBacks) })?;
        let service = text(SERVICE)?;
        let account = item.map(text).transpose()?;
        let mut pairs = unsafe { vec![(kSecAttrService, service.0), (kSecMatchSearchList, list.0)] };
        if let Some(account) = &account {
            pairs.push((unsafe { kSecAttrAccount }, account.0));
        }
        pairs.extend_from_slice(more);
        let query = unprompted(&pairs)?;
        act(query.0, keychain.0).map_err(|why| if why == AUTH_FAILED && unlocked { NO_ACCESS } else { why })
    }

    fn typed(any: &Held, kind: usize) -> Answer<()> {
        if any.0.is_null() || unsafe { CFGetTypeID(any.0) } != kind {
            return Err(DECODE);
        }
        Ok(())
    }

    pub fn find(path: &str, item: &str) -> Answer<Vec<u8>> {
        asked(path, Some(item), &[(unsafe { kSecReturnData }, unsafe { kCFBooleanTrue })], |query, _| {
            let mut found = null();
            status(unsafe { SecItemCopyMatching(query, &mut found) })?;
            let found = Held(found);
            typed(&found, unsafe { CFDataGetTypeID() })?;
            let length = unsafe { CFDataGetLength(found.0) } as usize;
            let bytes = unsafe { CFDataGetBytePtr(found.0) };
            if length == 0 || bytes.is_null() {
                return Ok(Vec::new());
            }
            Ok(unsafe { core::slice::from_raw_parts(bytes, length) }.to_vec())
        })
    }

    // invariant: a value is kept by changing the item of its account when there is one, else by adding it, labelled
    // by its account, to the one keychain named.
    pub fn keep(path: &str, item: &str, value: &[u8]) -> Answer<()> {
        if value.is_empty() {
            return Err(PARAM);
        }
        let data = held(unsafe { CFDataCreate(null(), value.as_ptr(), value.len() as isize) })?;
        asked(path, Some(item), &[], |query, keychain| {
            let changed = dictionary(&[(unsafe { kSecValueData }, data.0)])?;
            match unsafe { SecItemUpdate(query, changed.0) } {
                told if told == -NOT_FOUND => {}
                told => return status(told),
            }
            let service = text(SERVICE)?;
            let account = text(item)?;
            let made = unsafe {
                unprompted(&[
                    (kSecAttrService, service.0),
                    (kSecAttrAccount, account.0),
                    (kSecAttrLabel, account.0),
                    (kSecValueData, data.0),
                    (kSecUseKeychain, keychain),
                ])
            }?;
            status(unsafe { SecItemAdd(made.0, null_mut()) })
        })
    }

    pub fn delete(path: &str, item: &str) -> Answer<()> {
        asked(path, Some(item), &[], |query, _| status(unsafe { SecItemDelete(query) }))
    }

    // invariant: every item of the one service is found first, then deleted one at a time by the item the search
    // answered, so the count is of items deleted and nothing the search did not answer is reached.
    pub fn forget(path: &str) -> Answer<u32> {
        let all = unsafe { [(kSecReturnRef, kCFBooleanTrue), (kSecMatchLimit, kSecMatchLimitAll)] };
        asked(path, None, &all, |query, _| {
            let mut found = null();
            match unsafe { SecItemCopyMatching(query, &mut found) } {
                told if told == -NOT_FOUND => return Ok(0),
                told => status(told)?,
            }
            let found = Held(found);
            typed(&found, unsafe { CFArrayGetTypeID() })?;
            let mut deleted = 0;
            for at in 0..unsafe { CFArrayGetCount(found.0) } {
                let item = unsafe { CFArrayGetValueAtIndex(found.0, at) };
                let one = unprompted(&[(unsafe { kSecValueRef }, item)])?;
                status(unsafe { SecItemDelete(one.0) })?;
                deleted += 1;
            }
            Ok(deleted)
        })
    }

}

pub use acts::{delete, find, forget, keep};
#[cfg(all(test, not(target_os = "macos")))]
pub use acts::UNIMPLEMENTED;
#[cfg(all(test, target_os = "macos"))]
pub use acts::{unasked, unprompted, NO_ACCESS};
