use core::alloc::{GlobalAlloc, Layout};
use core::panic::PanicInfo;
use core::ptr;

// value: the most a block of the system's own memory is aligned to on arm64, on both systems.
const ALIGNED: usize = 16;

// invariant: the door is built without the standard library, so the calls of the system it makes are the ones its
// verbs name and the four of memory below, and nothing else is linked into the program that loads it.
struct Memory;

unsafe impl GlobalAlloc for Memory {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        if layout.align() > ALIGNED {
            return ptr::null_mut();
        }
        libc::malloc(layout.size()).cast()
    }

    unsafe fn dealloc(&self, held: *mut u8, _layout: Layout) {
        libc::free(held.cast());
    }

    unsafe fn realloc(&self, held: *mut u8, _layout: Layout, size: usize) -> *mut u8 {
        libc::realloc(held.cast(), size).cast()
    }
}

#[global_allocator]
static MEMORY: Memory = Memory;

// invariant: a door that cannot go on ends the program that loaded it: it never answers from a state it does not know.
#[panic_handler]
fn ended(_why: &PanicInfo) -> ! {
    unsafe { libc::abort() }
}
