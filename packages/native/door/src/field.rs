use crate::cf::*;
use crate::verbs::Answer;
use alloc::{vec, vec::Vec};
use core::ptr::null;

#[repr(C)]
struct Range(isize, isize);

extern "C" {
    static kCFUserNotificationAlertHeaderKey: Ref;
    static kCFUserNotificationAlertMessageKey: Ref;
    static kCFUserNotificationDefaultButtonTitleKey: Ref;
    static kCFUserNotificationAlternateButtonTitleKey: Ref;
    static kCFUserNotificationTextFieldTitlesKey: Ref;
    static kCFUserNotificationTextFieldValuesKey: Ref;
    fn CFUserNotificationCreate(allocator: Ref, time: f64, flags: usize, error: *mut i32, options: Ref) -> Ref;
    fn CFUserNotificationReceiveResponse(note: Ref, time: f64, flags: *mut usize) -> i32;
    fn CFUserNotificationGetResponseValue(note: Ref, key: Ref, at: isize) -> Ref;
    fn CFStringGetLength(text: Ref) -> isize;
    fn CFStringGetTypeID() -> usize;
    fn CFStringGetBytes(text: Ref, range: Range, encoding: u32, loss: u8, external: u8,
        bytes: *mut u8, size: isize, used: *mut isize) -> isize;
}

pub fn available() -> bool {
    unsafe {
        let mut console = core::mem::zeroed();
        libc::fstatat(libc::AT_FDCWD, c"/dev/console".as_ptr(), &mut console, libc::AT_SYMLINK_NOFOLLOW) == 0
            && console.st_uid != 0 && console.st_uid == libc::getuid()
    }
}

// invariant: the sole text field is secure. Only the default button at the same console can release it.
pub unsafe fn read(reason: &str) -> Answer<Vec<u8>> {
    const SECURE_FIRST: usize = 1 << 16;
    if !available() || reason.is_empty() { return Err(libc::EACCES); }
    let label = text("Value")?;
    let fields = held(CFArrayCreate(null(), &label.0, 1, &raw const kCFTypeArrayCallBacks))?;
    let options = dictionary(&[
        (kCFUserNotificationAlertHeaderKey, text("Spwn vault")?.0),
        (kCFUserNotificationAlertMessageKey, text(reason)?.0),
        (kCFUserNotificationTextFieldTitlesKey, fields.0),
        (kCFUserNotificationDefaultButtonTitleKey, text("Save")?.0),
        (kCFUserNotificationAlternateButtonTitleKey, text("Cancel")?.0),
    ])?;
    let (mut error, mut flags) = (0, 3);
    let note = held(CFUserNotificationCreate(null(), 60.0, SECURE_FIRST | 1, &mut error, options.0))?;
    if error != 0 || CFUserNotificationReceiveResponse(note.0, 61.0, &mut flags) != 0 || flags & 3 != 0 || !available() {
        return Err(libc::ECANCELED);
    }
    let value = CFUserNotificationGetResponseValue(note.0, kCFUserNotificationTextFieldValuesKey, 0);
    if value.is_null() || CFGetTypeID(value) != CFStringGetTypeID() { return Err(libc::EINVAL); }
    let length = CFStringGetLength(value);
    if !(0..=65536).contains(&length) { return Err(libc::E2BIG); }
    let mut bytes = vec![0; length as usize * 3];
    let mut used = 0;
    if CFStringGetBytes(value, Range(0, length), UTF8, 0, 0, bytes.as_mut_ptr(), length * 3, &mut used) != length {
        bytes.fill(0);
        return Err(libc::EILSEQ);
    }
    bytes.truncate(used as usize);
    Ok(bytes)
}
