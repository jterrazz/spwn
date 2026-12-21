use alloc::vec::Vec;
use core::ffi::c_void;
use core::ptr::null;
use crate::keychain::PARAM;
use crate::verbs::Answer;

pub const UTF8: u32 = 0x0800_0100;
pub type Ref = *const c_void;

#[repr(C)]
pub struct Opaque {
    _opaque: [u8; 0],
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    pub static kCFTypeDictionaryKeyCallBacks: Opaque;
    pub static kCFTypeDictionaryValueCallBacks: Opaque;
    pub static kCFTypeArrayCallBacks: Opaque;
    pub static kCFBooleanTrue: Ref;
    pub static kCFBooleanFalse: Ref;
    pub fn CFDictionaryGetValue(dictionary: Ref, key: Ref) -> Ref;
    pub fn CFDictionaryCreate(
        allocator: Ref,
        keys: *const Ref,
        values: *const Ref,
        count: isize,
        keyed: *const Opaque,
        valued: *const Opaque,
    ) -> Ref;
    pub fn CFArrayCreate(allocator: Ref, values: *const Ref, count: isize, called: *const Opaque) -> Ref;
    pub fn CFArrayGetCount(array: Ref) -> isize;
    pub fn CFArrayGetValueAtIndex(array: Ref, at: isize) -> Ref;
    pub fn CFArrayGetTypeID() -> usize;
    pub fn CFDataCreate(allocator: Ref, bytes: *const u8, length: isize) -> Ref;
    pub fn CFDataGetBytePtr(data: Ref) -> *const u8;
    pub fn CFDataGetLength(data: Ref) -> isize;
    pub fn CFDataGetTypeID() -> usize;
    pub fn CFEqual(a: Ref, b: Ref) -> u8;
    pub fn CFGetTypeID(any: Ref) -> usize;
    pub fn CFRelease(any: Ref);
    pub fn CFStringCreateWithBytes(allocator: Ref, bytes: *const u8, length: isize, encoding: u32, external: u8) -> Ref;
}

// value: an object of Core Foundation the door made or was handed, let go when it is dropped.
pub struct Held(pub Ref);

impl Drop for Held {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe { CFRelease(self.0) };
        }
    }
}

pub fn held(made: Ref) -> Answer<Held> {
    if made.is_null() {
        return Err(PARAM);
    }
    Ok(Held(made))
}

pub fn text(written: &str) -> Answer<Held> {
    held(unsafe { CFStringCreateWithBytes(null(), written.as_ptr(), written.len() as isize, UTF8, 0) })
}

pub fn dictionary(pairs: &[(Ref, Ref)]) -> Answer<Held> {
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

pub fn data(bytes: &[u8]) -> Answer<Held> {
    held(unsafe { CFDataCreate(null(), bytes.as_ptr(), bytes.len() as isize) })
}

pub fn bytes(of: &Held) -> Answer<Vec<u8>> {
    if unsafe { CFGetTypeID(of.0) != CFDataGetTypeID() } {
        return Err(PARAM);
    }
    let (length, start) = unsafe { (CFDataGetLength(of.0) as usize, CFDataGetBytePtr(of.0)) };
    if length == 0 || start.is_null() {
        return Ok(Vec::new());
    }
    Ok(unsafe { core::slice::from_raw_parts(start, length) }.to_vec())
}
