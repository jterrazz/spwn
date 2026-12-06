use alloc::vec::Vec;
use core::ffi::{c_int, c_void};

use crate::verbs::Answer;

// value: what the owner answered the sheet of this Mac: he was recognised, he refused or failed, or nobody could be
// asked.
#[cfg(target_os = "macos")]
pub const ACCEPTED: c_int = 0;
#[cfg(target_os = "macos")]
pub const DECLINED: c_int = 1;
pub const ABSENT: c_int = 2;

// value: errSecParam; and the most bytes a wrapping is read at, well past the 284 an enclave hands.
pub const PARAM: c_int = 50;
const MOST: usize = 4096;

// value: what the one who asked is told, once, with what it handed: the answer, from whatever thread the system
// answers on.
pub type Told = unsafe extern "C" fn(context: *mut c_void, answer: c_int);

// invariant: a wrapping is bytes the enclave handed, never none and never past its bound: what is neither is refused
// before the framework is asked.
fn sound(wrapping: &[u8]) -> Answer<()> {
    if wrapping.is_empty() || wrapping.len() > MOST {
        return Err(PARAM);
    }
    Ok(())
}

#[cfg(not(target_os = "macos"))]
mod acts {
    use super::*;

    // value: errSecUnimplemented negated: a system with no Secure Enclave answers it to every act that is sound, and
    // nobody is at a sheet it cannot show.
    pub const UNIMPLEMENTED: c_int = 4;

    pub fn create() -> Answer<Vec<u8>> {
        Err(UNIMPLEMENTED)
    }

    pub fn public(wrapping: &[u8]) -> Answer<Vec<u8>> {
        sound(wrapping)?;
        Err(UNIMPLEMENTED)
    }

    pub fn sign(wrapping: &[u8], _message: &[u8]) -> Answer<Vec<u8>> {
        sound(wrapping)?;
        Err(UNIMPLEMENTED)
    }

    pub unsafe fn ask(_reason: &str, told: Told, context: *mut c_void) {
        told(context, ABSENT);
    }
}

#[cfg(target_os = "macos")]
mod acts {
    use super::*;
    use core::ffi::c_char;
    use core::ptr::{null, null_mut};

    type Ref = *const c_void;

    #[repr(C)]
    struct Opaque {
        _opaque: [u8; 0],
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFTypeDictionaryKeyCallBacks: Opaque;
        static kCFTypeDictionaryValueCallBacks: Opaque;
        static kCFBooleanFalse: Ref;
        fn CFDictionaryCreate(
            allocator: Ref,
            keys: *const Ref,
            values: *const Ref,
            count: isize,
            keyed: *const Opaque,
            valued: *const Opaque,
        ) -> Ref;
        fn CFDictionaryGetValue(dictionary: Ref, key: Ref) -> Ref;
        fn CFDataCreate(allocator: Ref, bytes: *const u8, length: isize) -> Ref;
        fn CFDataGetBytePtr(data: Ref) -> *const u8;
        fn CFDataGetLength(data: Ref) -> isize;
        fn CFDataGetTypeID() -> usize;
        fn CFGetTypeID(any: Ref) -> usize;
        fn CFNumberCreate(allocator: Ref, kind: isize, value: *const c_void) -> Ref;
        fn CFStringCreateWithBytes(allocator: Ref, bytes: *const u8, length: isize, encoding: u32, external: u8) -> Ref;
        fn CFErrorGetCode(error: Ref) -> isize;
        fn CFRelease(any: Ref);
    }

    #[link(name = "Security", kind = "framework")]
    extern "C" {
        static kSecAttrIsPermanent: Ref;
        static kSecAttrKeyClass: Ref;
        static kSecAttrKeyClassPrivate: Ref;
        static kSecAttrKeySizeInBits: Ref;
        static kSecAttrKeyType: Ref;
        static kSecAttrKeyTypeECSECPrimeRandom: Ref;
        static kSecAttrTokenID: Ref;
        static kSecAttrTokenIDSecureEnclave: Ref;
        static kSecKeyAlgorithmECDSASignatureMessageX962SHA256: Ref;
        static kSecPrivateKeyAttrs: Ref;
        fn SecKeyCopyAttributes(key: Ref) -> Ref;
        fn SecKeyCopyExternalRepresentation(key: Ref, error: *mut Ref) -> Ref;
        fn SecKeyCopyPublicKey(key: Ref) -> Ref;
        fn SecKeyCreateRandomKey(asked: Ref, error: *mut Ref) -> Ref;
        fn SecKeyCreateSignature(key: Ref, algorithm: Ref, signed: Ref, error: *mut Ref) -> Ref;
        fn SecKeyCreateWithData(data: Ref, asked: Ref, error: *mut Ref) -> Ref;
        fn SecKeyVerifySignature(key: Ref, algorithm: Ref, signed: Ref, signature: Ref, error: *mut Ref) -> u8;
    }

    #[link(name = "objc")]
    extern "C" {
        fn objc_getClass(name: *const c_char) -> Ref;
        fn objc_msgSend();
        fn objc_release(any: Ref);
        fn sel_registerName(name: *const c_char) -> Ref;
    }

    extern "C" {
        static _NSConcreteStackBlock: Opaque;
        fn dispatch_after_f(when: u64, queue: Ref, context: *mut c_void, work: unsafe extern "C" fn(*mut c_void));
        fn dispatch_get_global_queue(identifier: isize, flags: usize) -> Ref;
        fn dispatch_time(when: u64, delta: i64) -> u64;
    }

    // value: kCFStringEncodingUTF8, kCFNumberSInt32Type, errSecVerifyFailed negated, and the point of a P-256 key as
    // the framework hands it: 0x04, then its two coordinates.
    const UTF8: u32 = 0x0800_0100;
    const SINT32: isize = 3;
    const VERIFY: c_int = 67808;
    const POINT: usize = 65;

    // value: the name the framework keeps the enclave's wrapping of a key under, among the key's attributes
    // (kSecAttrTokenOID), which no header of the system names.
    const WRAPPING: &str = "toid";

    // value: what a key restored signs to prove the enclave holds it: words of the door's own, which no protocol of
    // the program reads as a message, named by the channel's id the build hands it.
    const PROOF: &[u8] =
        concat!(env!("SPWN_ID"), " door: this wrapping is a key of this Mac's enclave").as_bytes();

    struct Held(Ref);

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

    // invariant: what the framework refuses is answered by its own number above zero, whatever its sign, and a refusal
    // that says nothing is still one.
    fn refused<T>(error: Ref) -> Answer<T> {
        let error = Held(error);
        if error.0.is_null() {
            return Err(PARAM);
        }
        let code = unsafe { CFErrorGetCode(error.0) };
        Err(c_int::try_from(code).ok().and_then(c_int::checked_abs).filter(|code| *code != 0).unwrap_or(PARAM))
    }

    fn made(key: Ref, error: Ref) -> Answer<Held> {
        if key.is_null() {
            return refused(error);
        }
        Ok(Held(key))
    }

    fn text(written: &str) -> Answer<Held> {
        held(unsafe { CFStringCreateWithBytes(null(), written.as_ptr(), written.len() as isize, UTF8, 0) })
    }

    fn data(bytes: &[u8]) -> Answer<Held> {
        held(unsafe { CFDataCreate(null(), bytes.as_ptr(), bytes.len() as isize) })
    }

    fn bytes(of: &Held) -> Answer<Vec<u8>> {
        if unsafe { CFGetTypeID(of.0) != CFDataGetTypeID() } {
            return Err(PARAM);
        }
        let (length, start) = unsafe { (CFDataGetLength(of.0) as usize, CFDataGetBytePtr(of.0)) };
        if length == 0 || start.is_null() {
            return Ok(Vec::new());
        }
        Ok(unsafe { core::slice::from_raw_parts(start, length) }.to_vec())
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

    // invariant: a key is made in the Secure Enclave and nowhere else, a P-256 key that is kept in no keychain: the
    // private half never exists outside the enclave, and what is answered is the enclave's own wrapping of it, which
    // only the enclave of this Mac can use.
    pub fn create() -> Answer<Vec<u8>> {
        let bits: i32 = 256;
        let size = held(unsafe { CFNumberCreate(null(), SINT32, (&raw const bits).cast()) })?;
        let private = dictionary(&[(unsafe { kSecAttrIsPermanent }, unsafe { kCFBooleanFalse })])?;
        let asked = unsafe {
            dictionary(&[
                (kSecAttrKeyType, kSecAttrKeyTypeECSECPrimeRandom),
                (kSecAttrKeySizeInBits, size.0),
                (kSecAttrTokenID, kSecAttrTokenIDSecureEnclave),
                (kSecPrivateKeyAttrs, private.0),
            ])
        }?;
        let mut error = null();
        let key = made(unsafe { SecKeyCreateRandomKey(asked.0, &mut error) }, error)?;
        let attributes = held(unsafe { SecKeyCopyAttributes(key.0) })?;
        let name = text(WRAPPING)?;
        let wrapping = unsafe { CFDictionaryGetValue(attributes.0, name.0) };
        if wrapping.is_null() {
            return Err(PARAM);
        }
        let wrapping = core::mem::ManuallyDrop::new(Held(wrapping));
        let wrapping = bytes(&wrapping)?;
        sound(&wrapping)?;
        Ok(wrapping)
    }

    // invariant: a key is restored from its wrapping named as the token's object. Asked with the token and no object,
    // the framework would make a new key and ignore the bytes it is handed, so the wrapping is named, always.
    fn restored(wrapping: &[u8]) -> Answer<Held> {
        sound(wrapping)?;
        let object = data(wrapping)?;
        let name = text(WRAPPING)?;
        let asked = unsafe {
            dictionary(&[
                (kSecAttrKeyType, kSecAttrKeyTypeECSECPrimeRandom),
                (kSecAttrKeyClass, kSecAttrKeyClassPrivate),
                (kSecAttrTokenID, kSecAttrTokenIDSecureEnclave),
                (name.0, object.0),
            ])
        }?;
        let mut error = null();
        made(unsafe { SecKeyCreateWithData(object.0, asked.0, &mut error) }, error)
    }

    fn signed(key: &Held, message: &[u8]) -> Answer<Held> {
        let message = data(message)?;
        let mut error = null();
        let algorithm = unsafe { kSecKeyAlgorithmECDSASignatureMessageX962SHA256 };
        made(unsafe { SecKeyCreateSignature(key.0, algorithm, message.0, &mut error) }, error)
    }

    // invariant: the public half of a wrapping is answered only once the enclave proved it holds the private one: the
    // framework reads a public key out of a wrapping the enclave would refuse, so the key restored signs the door's
    // own words and that signature is held to the public key before any of it is answered.
    pub fn public(wrapping: &[u8]) -> Answer<Vec<u8>> {
        let key = restored(wrapping)?;
        let public = held(unsafe { SecKeyCopyPublicKey(key.0) })?;
        let mut error = null();
        let point = made(unsafe { SecKeyCopyExternalRepresentation(public.0, &mut error) }, error)?;
        let point = bytes(&point)?;
        if point.len() != POINT || point[0] != 4 {
            return Err(VERIFY);
        }
        let signature = signed(&key, PROOF)?;
        let words = data(PROOF)?;
        let mut error = null();
        let algorithm = unsafe { kSecKeyAlgorithmECDSASignatureMessageX962SHA256 };
        if unsafe { SecKeyVerifySignature(public.0, algorithm, words.0, signature.0, &mut error) } == 0 {
            drop(Held(error));
            return Err(VERIFY);
        }
        Ok(point)
    }

    // invariant: a message is signed inside the enclave, its SHA-256 by the key the wrapping names, answered in ASN.1.
    pub fn sign(wrapping: &[u8], message: &[u8]) -> Answer<Vec<u8>> {
        let key = restored(wrapping)?;
        bytes(&signed(&key, message)?)
    }

    // value: the private half of a key as the framework would hand it out, which a proof asks and the enclave refuses.
    #[cfg(test)]
    pub fn exported(wrapping: &[u8]) -> Answer<Vec<u8>> {
        let key = restored(wrapping)?;
        let mut error = null();
        bytes(&made(unsafe { SecKeyCopyExternalRepresentation(key.0, &mut error) }, error)?)
    }

    // value: the framework of the sheet, loaded when the owner is first asked; LAPolicyDeviceOwnerAuthentication,
    // Touch ID and else the account's password; LAErrorAuthenticationFailed and LAErrorUserCancel; and how long a
    // sheet may stand, in nanoseconds, before it is withdrawn.
    const SHEETS: &core::ffi::CStr = c"/System/Library/Frameworks/LocalAuthentication.framework/LocalAuthentication";
    const OWNER: isize = 2;
    const FAILED: isize = -1;
    const CANCELLED: isize = -2;
    const WAIT: i64 = 60_000_000_000;

    #[repr(C)]
    struct Described {
        reserved: usize,
        size: usize,
    }

    // value: the block the sheet answers, as the system lays one out, with what the one who asked handed.
    #[repr(C)]
    struct Reply {
        isa: *const Opaque,
        flags: i32,
        reserved: i32,
        invoke: unsafe extern "C" fn(*const Reply, bool, Ref),
        described: *const Described,
        told: Told,
        context: *mut c_void,
    }

    static DESCRIBED: Described = Described { reserved: 0, size: core::mem::size_of::<Reply>() };

    unsafe fn selector(name: &core::ffi::CStr) -> Ref {
        sel_registerName(name.as_ptr())
    }

    unsafe fn sent(to: Ref, name: &core::ffi::CStr) -> Ref {
        let send: unsafe extern "C" fn(Ref, Ref) -> Ref = core::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        send(to, selector(name))
    }

    // invariant: only the sheet that recognised the owner accepts; his refusal and his failure are declined, and a
    // sheet that ended any other way saw nobody.
    unsafe extern "C" fn replied(reply: *const Reply, success: bool, error: Ref) {
        let answer = if success {
            ACCEPTED
        } else if error.is_null() {
            ABSENT
        } else {
            let code: unsafe extern "C" fn(Ref, Ref) -> isize =
                core::mem::transmute(objc_msgSend as unsafe extern "C" fn());
            match code(error, selector(c"code")) {
                FAILED | CANCELLED => DECLINED,
                _ => ABSENT,
            }
        };
        ((*reply).told)((*reply).context, answer);
    }

    #[cfg(test)]
    include!("enclave_replies_test.rs");

    unsafe extern "C" fn withdrawn(sheet: *mut c_void) {
        sent(sheet, c"invalidate");
        objc_release(sheet);
    }

    // invariant: the owner is asked by a sheet of its own every time, so no answer rides an earlier one, and the one
    // who asked is told exactly once: at once when nobody can be asked here, else when the sheet is answered, which a
    // sheet left standing is made to be when it is withdrawn.
    pub unsafe fn ask(reason: &str, told: Told, context: *mut c_void) {
        ask_under(OWNER, reason, told, context);
    }

    pub unsafe fn ask_under(policy: isize, reason: &str, told: Told, context: *mut c_void) {
        libc::dlopen(SHEETS.as_ptr(), libc::RTLD_LAZY);
        let class = objc_getClass(c"LAContext".as_ptr());
        let sheet = if class.is_null() { null() } else { sent(sent(class, c"alloc"), c"init") };
        let Ok(words) = text(reason) else {
            return told(context, ABSENT);
        };
        if sheet.is_null() {
            return told(context, ABSENT);
        }
        let can: unsafe extern "C" fn(Ref, Ref, isize, *mut Ref) -> bool =
            core::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        if !can(sheet, selector(c"canEvaluatePolicy:error:"), policy, null_mut()) {
            objc_release(sheet);
            return told(context, ABSENT);
        }
        let reply = Reply {
            isa: &raw const _NSConcreteStackBlock,
            flags: 0,
            reserved: 0,
            invoke: replied,
            described: &raw const DESCRIBED,
            told,
            context,
        };
        let evaluate: unsafe extern "C" fn(Ref, Ref, isize, Ref, *const Reply) =
            core::mem::transmute(objc_msgSend as unsafe extern "C" fn());
        evaluate(sheet, selector(c"evaluatePolicy:localizedReason:reply:"), policy, words.0, &raw const reply);
        dispatch_after_f(dispatch_time(0, WAIT), dispatch_get_global_queue(0, 0), sheet.cast_mut(), withdrawn);
    }
}

#[cfg(all(test, target_os = "macos"))]
pub use acts::{ask_under, exported, replied_to};
#[cfg(all(test, not(target_os = "macos")))]
pub use acts::UNIMPLEMENTED;
pub use acts::{ask, create, public, sign};
