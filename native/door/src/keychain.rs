use alloc::vec::Vec;
use core::ffi::c_int;

use crate::verbs::Answer;

pub const PARAM: c_int = 50;
const PROTECTED: &str = concat!("protected:", env!("SPWN_ID"));
#[cfg(any(test, target_os = "macos"))]
const ENGINE: &str = concat!(env!("SPWN_ID"), ".engine");
#[cfg(any(test, target_os = "macos"))]
const MISSING_ENTITLEMENT: c_int = 34018;

#[cfg(any(test, target_os = "macos"))]
pub fn requirement(team: &str) -> Answer<alloc::string::String> {
    if team.len() != 10 || !team.bytes().all(|b| b.is_ascii_uppercase() || b.is_ascii_digit()) {
        return Err(MISSING_ENTITLEMENT);
    }
    Ok(["anchor apple generic and identifier \"", ENGINE,
        "\" and certificate leaf[subject.OU] = \"", team, "\"",
        " and certificate 1[field.1.2.840.113635.100.6.2.6] exists",
        " and certificate leaf[field.1.2.840.113635.100.6.1.13] exists"].concat())
}

// invariant: a protected selection is channel specific and never a filesystem path.
fn sound(path: &str, item: Option<&str>) -> Answer<()> {
    let dotted = path.split('/').any(|step| step == "." || step == "..");
    if path != PROTECTED && (!path.starts_with('/') || path.contains('\0') || dotted || linked(path)) {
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

    pub const UNIMPLEMENTED: c_int = 4;
    pub fn protected() -> Answer<u32> { Err(UNIMPLEMENTED) }
    pub fn contains(_item: &str) -> Answer<u32> { Err(UNIMPLEMENTED) }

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
    use core::ffi::c_char;
    use crate::cf::*;
    use core::ptr::{null, null_mut};
    use core::sync::atomic::{AtomicBool, Ordering};

    #[link(name = "Security", kind = "framework")]
    extern "C" {
        fn SecCodeCopySelf(flags: u32, code: *mut Ref) -> i32;
        fn SecRequirementCreateWithString(rule: Ref, flags: u32, requirement: *mut Ref) -> i32;
        fn SecCodeCheckValidity(code: Ref, flags: u32, requirement: Ref) -> i32;
        fn SecTaskCreateFromSelf(allocator: Ref) -> Ref;
        fn SecTaskCopyValueForEntitlement(task: Ref, key: Ref, error: *mut Ref) -> Ref;
        static kSecAttrAccessGroup: Ref;
        static kSecAttrAccessible: Ref;
        static kSecAttrAccessibleWhenUnlockedThisDeviceOnly: Ref;
        static kSecUseDataProtectionKeychain: Ref;
        static kSecReturnAttributes: Ref;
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

    const SERVICE: &str = env!("SPWN_ID");
    const NOT_FOUND: c_int = 25300;
    const DECODE: c_int = 26275;
    const AUTH_FAILED: c_int = 25293;
    pub const NO_ACCESS: c_int = 25243;

    // invariant: only the provisioned engine may select its own device-local group.
    unsafe fn group() -> Answer<Held> {
        let team = option_env!("SPWN_VAULT_TEAM").ok_or(MISSING_ENTITLEMENT)?;
        let rule = text(&requirement(team)?)?;
        let (mut me, mut requirement) = (null(), null());
        status(SecCodeCopySelf(0, &mut me))?;
        let me = held(me)?;
        status(SecRequirementCreateWithString(rule.0, 0, &mut requirement))?;
        let requirement = held(requirement)?;
        status(SecCodeCheckValidity(me.0, 0, requirement.0))?;
        let task = held(SecTaskCreateFromSelf(null()))?;
        let entitlement = |name| held(SecTaskCopyValueForEntitlement(task.0, text(name)?.0, null_mut()));
        let group = text(&[team, ".", ENGINE].concat())?;
        let groups = entitlement("keychain-access-groups")?;
        if CFGetTypeID(groups.0) != CFArrayGetTypeID() || CFArrayGetCount(groups.0) != 1
            || CFEqual(CFArrayGetValueAtIndex(groups.0, 0), group.0) == 0
            || CFEqual(entitlement("com.apple.application-identifier")?.0, group.0) == 0
            || CFEqual(entitlement("com.apple.developer.team-identifier")?.0, text(team)?.0) == 0 {
            return Err(MISSING_ENTITLEMENT);
        }
        Ok(group)
    }

    pub fn protected() -> Answer<u32> { unsafe { group().map(|_| 1) } }

    unsafe fn scoped(item: Option<&str>, more: &[(Ref, Ref)]) -> Answer<Held> {
        sound(PROTECTED, item)?;
        let (service, access, account) = (text(SERVICE)?, group()?, item.map(text).transpose()?);
        let mut pairs = vec![(kSecAttrService, service.0), (kSecAttrAccessGroup, access.0),
            (kSecUseDataProtectionKeychain, kCFBooleanTrue)];
        if let Some(name) = &account { pairs.push((kSecAttrAccount, name.0)); }
        pairs.extend_from_slice(more);
        unprompted(&pairs)
    }

    pub fn contains(item: &str) -> Answer<u32> {
        let query = unsafe { scoped(Some(item), &[])? };
        status(unsafe { SecItemCopyMatching(query.0, null_mut()) })?;
        Ok(1)
    }

    fn status(told: i32) -> Answer<()> {
        match told {
            0 => Ok(()),
            number => Err(number.checked_abs().unwrap_or(c_int::MAX)),
        }
    }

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

    // invariant: a locked file can still prompt on add. Serialize the process-wide override and restore it.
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
        if path == PROTECTED {
            let query = unsafe { scoped(item, more)? };
            return act(query.0, null());
        }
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
            bytes(&found)
        })
    }

    // invariant: a protected item is create-only. Only the file adapter can update an existing item.
    pub fn keep(path: &str, item: &str, value: &[u8]) -> Answer<()> {
        if value.is_empty() {
            return Err(PARAM);
        }
        let data = data(value)?;
        if path == PROTECTED {
            let query = unsafe { scoped(Some(item), &[(kSecValueData, data.0),
                (kSecAttrAccessible, kSecAttrAccessibleWhenUnlockedThisDeviceOnly)])? };
            return status(unsafe { SecItemAdd(query.0, null_mut()) });
        }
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

    // invariant: forget is confined to the service and either its protected group or its selected file.
    pub fn forget(path: &str) -> Answer<u32> {
        let attributes = unsafe { if path == PROTECTED { kSecReturnAttributes } else { kSecReturnRef } };
        let all = unsafe { [(attributes, kCFBooleanTrue), (kSecMatchLimit, kSecMatchLimitAll)] };
        asked(path, None, &all, |query, _| {
            let mut found = null();
            match unsafe { SecItemCopyMatching(query, &mut found) } {
                told if told == -NOT_FOUND => return Ok(0),
                told => status(told)?,
            }
            let found = Held(found);
            typed(&found, unsafe { CFArrayGetTypeID() })?;
            if path == PROTECTED {
                let query = unsafe { scoped(None, &[])? };
                status(unsafe { SecItemDelete(query.0) })?;
                return Ok(unsafe { CFArrayGetCount(found.0) } as u32);
            }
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

pub use acts::{contains, delete, find, forget, keep, protected};
#[cfg(all(test, not(target_os = "macos")))]
pub use acts::UNIMPLEMENTED;
#[cfg(all(test, target_os = "macos"))]
pub use acts::{unasked, unprompted, NO_ACCESS};
