use alloc::string::String;
use alloc::vec;
use alloc::vec::Vec;
use core::ffi::{c_char, c_int, c_void, CStr};
use core::ptr;

use crate::keychain;
use crate::verbs::{self, Account, Answer, Stat};

type Env = *mut c_void;
type Value = *mut c_void;
type Info = *mut c_void;
type Verb = unsafe extern "C" fn(Env, Info) -> Value;

// value: the calls of Node-API the door makes, which the program that loads it answers: `build.rs` names the same
// list to the linker, so a call added here and not there fails the build for macOS.
extern "C" {
    fn napi_create_array_with_length(env: Env, length: usize, result: *mut Value) -> c_int;
    fn napi_create_bigint_uint64(env: Env, value: u64, result: *mut Value) -> c_int;
    fn napi_create_buffer_copy(
        env: Env,
        length: usize,
        data: *const c_void,
        copied: *mut *mut c_void,
        result: *mut Value,
    ) -> c_int;
    fn napi_create_double(env: Env, value: f64, result: *mut Value) -> c_int;
    fn napi_create_function(
        env: Env,
        name: *const c_char,
        length: usize,
        verb: Verb,
        data: *mut c_void,
        result: *mut Value,
    ) -> c_int;
    fn napi_create_object(env: Env, result: *mut Value) -> c_int;
    fn napi_create_string_utf8(env: Env, text: *const c_char, length: usize, result: *mut Value) -> c_int;
    fn napi_get_cb_info(
        env: Env,
        info: Info,
        count: *mut usize,
        values: *mut Value,
        this: *mut Value,
        data: *mut *mut c_void,
    ) -> c_int;
    fn napi_get_typedarray_info(
        env: Env,
        value: Value,
        kind: *mut c_int,
        length: *mut usize,
        data: *mut *mut c_void,
        buffer: *mut Value,
        offset: *mut usize,
    ) -> c_int;
    fn napi_get_value_double(env: Env, value: Value, result: *mut f64) -> c_int;
    fn napi_get_value_string_utf16(
        env: Env,
        value: Value,
        text: *mut u16,
        size: usize,
        result: *mut usize,
    ) -> c_int;
    fn napi_set_element(env: Env, object: Value, index: u32, value: Value) -> c_int;
    fn napi_set_named_property(env: Env, object: Value, name: *const c_char, value: Value) -> c_int;
}

// value: the most arguments a verb takes, and the kind napi_uint8_array.
const MOST: usize = 4;
const UINT8: c_int = 1;

// value: one call of a verb: where it answers, and what it was given, a missing argument being no value.
struct Call {
    env: Env,
    given: [Value; MOST],
}

impl Call {
    unsafe fn of(env: Env, info: Info) -> Call {
        let mut given = [ptr::null_mut(); MOST];
        let mut count = MOST;
        if napi_get_cb_info(env, info, &mut count, given.as_mut_ptr(), ptr::null_mut(), ptr::null_mut()) != 0 {
            given = [ptr::null_mut(); MOST];
        }
        Call { env, given }
    }

    // invariant: a number is taken only when it is a whole one that fits: what is no number, has a fraction or is out
    // of range is refused, never rounded to a descriptor or a flag nobody gave.
    unsafe fn whole(&self, at: usize, least: f64, most: f64) -> Answer<f64> {
        let mut number = f64::NAN;
        if self.given[at].is_null() || napi_get_value_double(self.env, self.given[at], &mut number) != 0 {
            return Err(libc::EINVAL);
        }
        let fits = number >= least && number <= most;
        if !fits || (number as i64) as f64 != number {
            return Err(libc::EINVAL);
        }
        Ok(number)
    }

    unsafe fn descriptor(&self, at: usize) -> Answer<c_int> {
        Ok(self.whole(at, 0.0, f64::from(c_int::MAX))? as c_int)
    }

    unsafe fn flags(&self, at: usize) -> Answer<c_int> {
        Ok(self.whole(at, 0.0, f64::from(c_int::MAX))? as c_int)
    }

    unsafe fn bits(&self, at: usize) -> Answer<u32> {
        Ok(self.whole(at, 0.0, f64::from(u32::MAX))? as u32)
    }

    // invariant: a string is taken only when it is a text. JavaScript holds halves of a character that no text has,
    // and read as bytes one becomes another character, so the name of another file: the string is read as it is
    // held, and one that holds a half is refused.
    unsafe fn text(&self, at: usize) -> Answer<String> {
        let mut length = 0;
        if self.given[at].is_null()
            || napi_get_value_string_utf16(self.env, self.given[at], ptr::null_mut(), 0, &mut length) != 0
        {
            return Err(libc::EINVAL);
        }
        let mut held = vec![0u16; length + 1];
        let mut written = 0;
        if napi_get_value_string_utf16(self.env, self.given[at], held.as_mut_ptr(), held.len(), &mut written) != 0 {
            return Err(libc::EINVAL);
        }
        held.truncate(written);
        String::from_utf16(&held).map_err(|_| libc::EILSEQ)
    }

    // invariant: a word of a keychain act is a text, and its value bytes held in a Uint8Array, read where they are;
    // what is neither is refused as errSecParam.
    unsafe fn word(&self, at: usize) -> Answer<String> {
        self.text(at).map_err(|_| keychain::PARAM)
    }

    unsafe fn bytes(&self, at: usize) -> Answer<&[u8]> {
        let (mut kind, mut length, mut data) = (-1, 0, ptr::null_mut());
        if self.given[at].is_null()
            || napi_get_typedarray_info(
                self.env,
                self.given[at],
                &mut kind,
                &mut length,
                &mut data,
                ptr::null_mut(),
                ptr::null_mut(),
            ) != 0
            || kind != UINT8
        {
            return Err(keychain::PARAM);
        }
        if length == 0 {
            return Ok(&[]);
        }
        Ok(core::slice::from_raw_parts(data.cast::<u8>(), length))
    }

    // invariant: a value read from a keychain is copied into a Buffer of the program, then its bytes held here are
    // overwritten before they are let go.
    unsafe fn buffer(&self, answer: Answer<Vec<u8>>) -> Value {
        let mut held = match answer {
            Ok(held) => held,
            Err(why) => return self.number(Err(why)),
        };
        let mut made = ptr::null_mut();
        let told = napi_create_buffer_copy(self.env, held.len(), held.as_ptr().cast(), ptr::null_mut(), &mut made);
        for byte in &mut held {
            ptr::write_volatile(byte, 0);
        }
        if told == 0 { made } else { ptr::null_mut() }
    }

    // invariant: a verb answers its value, or the number of its refusal below zero; an answer that cannot be made is
    // no value at all, which the one who called reads as a failure.
    unsafe fn number(&self, answer: Answer<f64>) -> Value {
        let mut made = ptr::null_mut();
        let told = match answer {
            Ok(value) => value,
            Err(why) => -f64::from(why),
        };
        napi_create_double(self.env, told, &mut made);
        made
    }

    unsafe fn nothing(&self, answer: Answer<()>) -> Value {
        self.number(answer.map(|()| 0.0))
    }

    unsafe fn string(&self, text: &str) -> Value {
        let mut made = ptr::null_mut();
        napi_create_string_utf8(self.env, text.as_ptr().cast(), text.len(), &mut made);
        made
    }

    unsafe fn field(&self, object: Value, name: &CStr, value: Value) -> bool {
        !value.is_null() && napi_set_named_property(self.env, object, name.as_ptr(), value) == 0
    }

    unsafe fn count(&self, value: f64) -> Value {
        self.number(Ok(value))
    }

    unsafe fn large(&self, value: u64) -> Value {
        let mut made = ptr::null_mut();
        napi_create_bigint_uint64(self.env, value, &mut made);
        made
    }

    unsafe fn stat(&self, answer: Answer<Stat>) -> Value {
        let stat = match answer {
            Ok(stat) => stat,
            Err(why) => return self.number(Err(why)),
        };
        let mut made = ptr::null_mut();
        if napi_create_object(self.env, &mut made) != 0 {
            return ptr::null_mut();
        }
        let whole = self.field(made, c"dev", self.large(stat.dev))
            && self.field(made, c"ino", self.large(stat.ino))
            && self.field(made, c"mode", self.count(f64::from(stat.mode)))
            && self.field(made, c"nlink", self.count(stat.nlink as f64))
            && self.field(made, c"uid", self.count(f64::from(stat.uid)))
            && self.field(made, c"size", self.count(stat.size as f64));
        if whole { made } else { ptr::null_mut() }
    }

    unsafe fn account(&self, answer: Answer<Account>) -> Value {
        let account = match answer {
            Ok(account) => account,
            Err(why) => return self.number(Err(why)),
        };
        let mut made = ptr::null_mut();
        if napi_create_object(self.env, &mut made) != 0 {
            return ptr::null_mut();
        }
        let whole = self.field(made, c"home", self.string(&account.home))
            && self.field(made, c"name", self.string(&account.name));
        if whole { made } else { ptr::null_mut() }
    }

    unsafe fn names(&self, answer: Answer<Vec<String>>) -> Value {
        let names = match answer {
            Ok(names) => names,
            Err(why) => return self.number(Err(why)),
        };
        let mut made = ptr::null_mut();
        if napi_create_array_with_length(self.env, names.len(), &mut made) != 0 {
            return ptr::null_mut();
        }
        for (at, name) in names.iter().enumerate() {
            let text = self.string(name);
            if text.is_null() || napi_set_element(self.env, made, at as u32, text) != 0 {
                return ptr::null_mut();
            }
        }
        made
    }
}

unsafe extern "C" fn peercred(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.number(call.descriptor(0).and_then(verbs::peercred).map(f64::from))
}

unsafe extern "C" fn openat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    let opened = (|| verbs::openat(call.descriptor(0)?, &call.text(1)?, call.flags(2)?, call.bits(3)?))();
    call.number(opened.map(f64::from))
}

unsafe extern "C" fn fstatat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.stat((|| verbs::fstatat(call.descriptor(0)?, &call.text(1)?, call.flags(2)?))())
}

unsafe extern "C" fn mkdirat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| verbs::mkdirat(call.descriptor(0)?, &call.text(1)?, call.bits(2)?))())
}

unsafe extern "C" fn unlinkat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| verbs::unlinkat(call.descriptor(0)?, &call.text(1)?, call.flags(2)?))())
}

unsafe extern "C" fn renameat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| verbs::renameat(call.descriptor(0)?, &call.text(1)?, &call.text(2)?, call.bits(3)?))())
}

unsafe extern "C" fn fchmodat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| verbs::fchmodat(call.descriptor(0)?, &call.text(1)?, call.bits(2)?))())
}

unsafe extern "C" fn readlinkat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    match (|| verbs::readlinkat(call.descriptor(0)?, &call.text(1)?))() {
        Ok(target) => call.string(&target),
        Err(why) => call.number(Err(why)),
    }
}

unsafe extern "C" fn readdir(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.names(call.descriptor(0).and_then(verbs::readdir))
}

unsafe extern "C" fn flock(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| verbs::flock(call.descriptor(0)?, call.flags(1)?))())
}

unsafe extern "C" fn fchdir(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing(call.descriptor(0).and_then(verbs::fchdir))
}

unsafe extern "C" fn getsid(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.number(call.descriptor(0).and_then(verbs::getsid).map(f64::from))
}

unsafe extern "C" fn getpgid(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.number(call.descriptor(0).and_then(verbs::getpgid).map(f64::from))
}

unsafe extern "C" fn dup(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.number(call.descriptor(0).and_then(verbs::dup).map(f64::from))
}

unsafe extern "C" fn symlinkat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| verbs::symlinkat(call.descriptor(0)?, &call.text(1)?, &call.text(2)?))())
}

unsafe extern "C" fn linkat(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| verbs::linkat(call.descriptor(0)?, &call.text(1)?, &call.text(2)?))())
}

unsafe extern "C" fn getpwuid(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.account(verbs::getpwuid())
}

unsafe extern "C" fn keychain_find(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.buffer((|| keychain::find(&call.word(0)?, &call.word(1)?))())
}

unsafe extern "C" fn keychain_keep(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| keychain::keep(&call.word(0)?, &call.word(1)?, call.bytes(2)?))())
}

unsafe extern "C" fn keychain_delete(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.nothing((|| keychain::delete(&call.word(0)?, &call.word(1)?))())
}

unsafe extern "C" fn keychain_forget(env: Env, info: Info) -> Value {
    let call = Call::of(env, info);
    call.number(call.word(0).and_then(|path| keychain::forget(&path)).map(f64::from))
}

// value: every verb of the door, by the name the program calls it.
const VERBS: [(&CStr, Verb); 21] = [
    (c"peercred", peercred),
    (c"openat", openat),
    (c"fstatat", fstatat),
    (c"mkdirat", mkdirat),
    (c"unlinkat", unlinkat),
    (c"renameat", renameat),
    (c"fchmodat", fchmodat),
    (c"readlinkat", readlinkat),
    (c"readdir", readdir),
    (c"flock", flock),
    (c"fchdir", fchdir),
    (c"getsid", getsid),
    (c"getpgid", getpgid),
    (c"dup", dup),
    (c"symlinkat", symlinkat),
    (c"linkat", linkat),
    (c"getpwuid", getpwuid),
    (c"keychainFind", keychain_find),
    (c"keychainKeep", keychain_keep),
    (c"keychainDelete", keychain_delete),
    (c"keychainForget", keychain_forget),
];

// value: every number the program names a flag, a kind of file or a refusal by, as this system numbers it.
fn numbers() -> [(&'static CStr, f64); 42] {
    [
        (c"O_RDONLY", f64::from(libc::O_RDONLY)),
        (c"O_WRONLY", f64::from(libc::O_WRONLY)),
        (c"O_RDWR", f64::from(libc::O_RDWR)),
        (c"O_APPEND", f64::from(libc::O_APPEND)),
        (c"O_CREAT", f64::from(libc::O_CREAT)),
        (c"O_EXCL", f64::from(libc::O_EXCL)),
        (c"O_NOFOLLOW", f64::from(libc::O_NOFOLLOW)),
        (c"O_DIRECTORY", f64::from(libc::O_DIRECTORY)),
        (c"O_NONBLOCK", f64::from(libc::O_NONBLOCK)),
        (c"AT_SYMLINK_NOFOLLOW", f64::from(libc::AT_SYMLINK_NOFOLLOW)),
        (c"AT_REMOVEDIR", f64::from(libc::AT_REMOVEDIR)),
        (c"LOCK_SH", f64::from(libc::LOCK_SH)),
        (c"LOCK_EX", f64::from(libc::LOCK_EX)),
        (c"LOCK_NB", f64::from(libc::LOCK_NB)),
        (c"LOCK_UN", f64::from(libc::LOCK_UN)),
        (c"RENAME_EXCLUSIVE", f64::from(verbs::RENAME_EXCLUSIVE)),
        (c"RENAME_SWAP", f64::from(verbs::RENAME_SWAP)),
        (c"S_IFMT", f64::from(libc::S_IFMT)),
        (c"S_IFREG", f64::from(libc::S_IFREG)),
        (c"S_IFDIR", f64::from(libc::S_IFDIR)),
        (c"S_IFLNK", f64::from(libc::S_IFLNK)),
        (c"S_IFSOCK", f64::from(libc::S_IFSOCK)),
        (c"EACCES", f64::from(libc::EACCES)),
        (c"EBADF", f64::from(libc::EBADF)),
        (c"EEXIST", f64::from(libc::EEXIST)),
        (c"EILSEQ", f64::from(libc::EILSEQ)),
        (c"EINVAL", f64::from(libc::EINVAL)),
        (c"EIO", f64::from(libc::EIO)),
        (c"EISDIR", f64::from(libc::EISDIR)),
        (c"ELOOP", f64::from(libc::ELOOP)),
        (c"EMLINK", f64::from(libc::EMLINK)),
        (c"ENAMETOOLONG", f64::from(libc::ENAMETOOLONG)),
        (c"ENOENT", f64::from(libc::ENOENT)),
        (c"ENOTCONN", f64::from(libc::ENOTCONN)),
        (c"ENOTDIR", f64::from(libc::ENOTDIR)),
        (c"ENOTEMPTY", f64::from(libc::ENOTEMPTY)),
        (c"ENOTSOCK", f64::from(libc::ENOTSOCK)),
        (c"EOPNOTSUPP", f64::from(libc::EOPNOTSUPP)),
        (c"EPERM", f64::from(libc::EPERM)),
        (c"ESRCH", f64::from(libc::ESRCH)),
        (c"EWOULDBLOCK", f64::from(libc::EWOULDBLOCK)),
        (c"EXDEV", f64::from(libc::EXDEV)),
    ]
}

// invariant: the door is handed whole or not at all: a verb or a number that cannot be laid on it leaves the program
// with nothing to load, never with a door that misses one.
#[no_mangle]
pub unsafe extern "C" fn napi_register_module_v1(env: Env, exports: Value) -> Value {
    for (name, verb) in VERBS {
        let mut made = ptr::null_mut();
        if napi_create_function(env, name.as_ptr(), name.to_bytes().len(), verb, ptr::null_mut(), &mut made) != 0
            || napi_set_named_property(env, exports, name.as_ptr(), made) != 0
        {
            return ptr::null_mut();
        }
    }
    let mut constants = ptr::null_mut();
    if napi_create_object(env, &mut constants) != 0 {
        return ptr::null_mut();
    }
    for (name, number) in numbers() {
        let mut made = ptr::null_mut();
        if napi_create_double(env, number, &mut made) != 0
            || napi_set_named_property(env, constants, name.as_ptr(), made) != 0
        {
            return ptr::null_mut();
        }
    }
    if napi_set_named_property(env, exports, c"constants".as_ptr(), constants) != 0 {
        return ptr::null_mut();
    }
    exports
}
