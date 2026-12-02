use std::ffi::CString;
use std::os::unix::ffi::OsStringExt;
use std::ptr;

// invariant: the first process of a box's pid namespace, so the subject never is: a first process ignores every
// signal it has no handler for. It starts the subject in a session of its own with every disposition at its default,
// SIGPIPE included (Rust's start ignores it), an empty mask and no descriptor above 2; it hands the subject alone the
// signals a terminal or a timeout sends from outside the namespace, which the kernel says by a sender pid of 0, and
// drops those a process of the box sends it, as a first process with no handler does; it reaps every child the
// namespace leaves it, and ends with the subject's code, or 128 and the signal that ended it.

const FORWARDED: [libc::c_int; 4] = [libc::SIGINT, libc::SIGTERM, libc::SIGHUP, libc::SIGQUIT];

fn refuse(sentence: &str) -> ! {
    eprintln!("refused: {sentence}");
    unsafe { libc::_exit(125) }
}

fn waited() -> libc::sigset_t {
    unsafe {
        let mut set: libc::sigset_t = std::mem::zeroed();
        libc::sigemptyset(&mut set);
        for signal in FORWARDED {
            libc::sigaddset(&mut set, signal);
        }
        libc::sigaddset(&mut set, libc::SIGCHLD);
        set
    }
}

unsafe fn become_subject(argv: &[CString]) -> ! {
    libc::setsid();
    for signal in 1..=libc::SIGRTMAX() {
        if signal != libc::SIGKILL && signal != libc::SIGSTOP {
            libc::signal(signal, libc::SIG_DFL);
        }
    }
    let mut empty: libc::sigset_t = std::mem::zeroed();
    libc::sigemptyset(&mut empty);
    libc::sigprocmask(libc::SIG_SETMASK, &empty, ptr::null_mut());
    libc::syscall(libc::SYS_close_range, 3u32, u32::MAX, 0u32);
    let mut pointers: Vec<*const libc::c_char> = argv.iter().map(|word| word.as_ptr()).collect();
    pointers.push(ptr::null());
    libc::execvp(pointers[0], pointers.as_ptr());
    libc::_exit(127)
}

fn main() {
    let argv: Vec<CString> = std::env::args_os()
        .skip(1)
        .map(|word| CString::new(word.into_vec()).unwrap_or_else(|_| refuse("a word of the subject holds a NUL")))
        .collect();
    if argv.is_empty() {
        refuse("the init is given the subject to start, and was given nothing");
    }
    let set = waited();
    unsafe {
        libc::sigprocmask(libc::SIG_BLOCK, &set, ptr::null_mut());
        let subject = libc::fork();
        if subject < 0 {
            refuse("the subject could not be started");
        }
        if subject == 0 {
            become_subject(&argv);
        }
        loop {
            let mut info: libc::siginfo_t = std::mem::zeroed();
            let signal = libc::sigwaitinfo(&set, &mut info);
            if signal < 0 {
                continue;
            }
            if signal != libc::SIGCHLD {
                if info.si_pid() == 0 {
                    libc::kill(subject, signal);
                }
                continue;
            }
            loop {
                let mut status: libc::c_int = 0;
                let reaped = libc::waitpid(-1, &mut status, libc::WNOHANG);
                if reaped <= 0 {
                    break;
                }
                if reaped == subject {
                    let code = if libc::WIFEXITED(status) {
                        libc::WEXITSTATUS(status)
                    } else {
                        128 + libc::WTERMSIG(status)
                    };
                    libc::_exit(code);
                }
            }
        }
    }
}
