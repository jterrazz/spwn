    // value: the framework whose error a sheet's reply carries, loaded by a proof that hands the reply one.
    const FOUNDATION: &core::ffi::CStr = c"/System/Library/Frameworks/Foundation.framework/Foundation";

    // value: what a sheet's reply tells the one who asked, handed what the system hands it: whether the owner was
    // recognised and the code of the error it carries, none when it carries none.
    pub fn replied_to(success: bool, code: Option<isize>) -> c_int {
        unsafe extern "C" fn keep(context: *mut c_void, answer: c_int) {
            *context.cast::<c_int>() = answer;
        }
        let mut answer: c_int = -1;
        unsafe {
            let domain = text("spwn.proof").expect("a domain is text");
            let error = match code {
                None => null(),
                Some(code) => {
                    libc::dlopen(FOUNDATION.as_ptr(), libc::RTLD_LAZY);
                    let make: unsafe extern "C" fn(Ref, Ref, Ref, isize, Ref) -> Ref =
                        core::mem::transmute(objc_msgSend as unsafe extern "C" fn());
                    make(
                        objc_getClass(c"NSError".as_ptr()),
                        selector(c"errorWithDomain:code:userInfo:"),
                        domain.0,
                        code,
                        null(),
                    )
                }
            };
            let reply = Reply {
                isa: &raw const _NSConcreteStackBlock,
                flags: 0,
                reserved: 0,
                invoke: replied,
                described: &raw const DESCRIBED,
                told: keep,
                context: (&raw mut answer).cast(),
            };
            replied(&reply, success, error);
        }
        answer
    }

