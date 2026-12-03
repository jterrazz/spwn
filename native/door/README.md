# door

The calls of the system Bun has no stable way to make: the one native code the engine loads.

It is a Rust library built into an addon of Node-API, one per system, which a program built by Bun embeds for its target alone. It holds no rule of the product but one: each verb is one call of the system, answered by its value or by the system's own number for why not. What a held folder is, and what is refused in it, is decided in TypeScript by the brick that loads it, `core/engine/system`, whose file `internal/infrastructure/local/door.ts` is the only one that does. The one rule is the keychain's: its four acts reach spwn's own service, `sh.spwn.next`, and nothing else, so no program that loads the door reads, writes or deletes another program's item (PLAN-TS amendment 84).

## Read it in five minutes

1. `src/verbs.rs`: every verb of the files and the processes, as plain Rust over `libc`.
2. `src/keychain.rs`: the keychain's four acts, over the Security framework on macOS; elsewhere each answers that it is not implemented. With `src/verbs.rs`, this is the whole of what the door can do.
3. `src/verbs_test.rs` and `src/keychain_test.rs`: what each verb owes, on real sockets, real folders of a temporary one and, on macOS, real keychain files of a temporary one; `make door-test` runs them.
4. `src/napi.rs`: the verbs handed to JavaScript, and how an argument is read: a number is taken only when it is a whole one that fits, a value only from a `Uint8Array`.
5. `src/runtime.rs`: the door is built without the standard library, on the system's own memory, and ends the program rather than go on from a state it does not know.
6. `build.rs` and `darwin/*.tbd`: how the addon for macOS is linked on a Linux bench.

## The verbs

| Verb         | Answers                                                                                                                                    | The call of the system                                                             |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `peercred`   | the user the peer of a connected local socket runs as                                                                                      | `getsockname`, `getpeername`, then `getsockopt`, `SO_PEERCRED` or `LOCAL_PEERCRED` |
| `openat`     | a descriptor of a name one step from a folder held open                                                                                    | `openat`                                                                           |
| `fstatat`    | what a path below a folder held open is: its device, its number, its mode, its names, its owner, its size, a link followed only when asked | `fstatat`                                                                          |
| `mkdirat`    | nothing: a folder is made right under a folder held open                                                                                   | `mkdirat`                                                                          |
| `unlinkat`   | nothing: a name right under a folder held open is taken away                                                                               | `unlinkat`                                                                         |
| `renameat`   | nothing: one name of a folder held open becomes another, plainly, never replacing, or traded                                               | `renameat`, `renameat2` or `renameatx_np`                                          |
| `fchmodat`   | nothing: the mode of a name right under a folder held open is set, through no link                                                         | `openat` then `fchmod`                                                             |
| `readlinkat` | what a link right under a folder held open names                                                                                           | `readlinkat`                                                                       |
| `readdir`    | the names a folder held open holds                                                                                                         | `openat`, `fdopendir`, `readdir`                                                   |
| `flock`      | nothing: a lock on a descriptor is taken or let go                                                                                         | `flock`                                                                            |
| `fchdir`     | nothing: the process works in a folder held open                                                                                           | `fchdir`                                                                           |
| `getsid`     | the session of a process                                                                                                                   | `getsid`                                                                           |
| `getpgid`    | the process group of a process                                                                                                             | `getpgid`                                                                          |
| `dup`        | a copy of a descriptor, sharing its place in the file, closed to a program started                                                         | `fcntl`, `F_DUPFD_CLOEXEC`                                                         |
| `symlinkat`  | nothing: a link is made right under a folder held open, naming the text it is given                                                        | `symlinkat`                                                                        |
| `linkat`     | nothing: one name of a folder held open is given a second one there, a link itself and never what it points to                             | `linkat`, no link followed                                                         |
| `getpwuid`   | the name and the home the system's list of users holds for the real user of this process, never what HOME, USER or LOGNAME say             | `getuid`, then `getpwuid_r`                                                        |

The keychain's acts take the whole path of one keychain file and, but for `keychainForget`, the account of one item, and answer a status of the Security framework below zero when they refuse. Each is asked of a generic password of the service `sh.spwn.next`, in that file alone (`kSecMatchSearchList` or `kSecUseKeychain`), with `kSecUseAuthenticationUIFail` and the framework's user interaction turned off for the act and set back after it, one act at a time. A path with a `.` or `..` step, or ending in a link, is refused (`errSecParam`) before the framework is asked; every status is answered below zero, whatever its sign. A keychain that is locked answers `errSecAuthFailed`; the same status from one that is unlocked is answered `errSecNoAccessForItem`, an item whose access does not name this program, as after a build signed otherwise than the one that kept it.

| Verb             | Answers                                                                          | The calls of the system                                          |
| ---------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `keychainFind`   | the value of an item, in a `Buffer`; the bytes the door held are overwritten     | `SecKeychainOpen`, `SecKeychainGetStatus`, `SecItemCopyMatching` |
| `keychainKeep`   | nothing: the item's value is changed, or the item added, labelled by its account | `SecItemUpdate`, then `SecItemAdd` when none was found           |
| `keychainDelete` | nothing: the item is deleted                                                     | `SecItemDelete`                                                  |
| `keychainForget` | how many items of the service were deleted, each the item a search answered      | `SecItemCopyMatching` of them all, then `SecItemDelete` of each  |

The enclave's four acts are the device key's (`src/enclave.rs`). On a system with no Secure Enclave each act of a key answers `errSecUnimplemented` (-4) and the sheet answers that nobody is there.

| Verb            | Answers                                                                                                  | Call                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `enclaveCreate` | the enclave's own wrapping of a new P-256 key, which only that enclave can use; nothing is kept          | `SecKeyCreateRandomKey` on the Secure Enclave token, not permanent            |
| `enclavePublic` | the 65 bytes of the public point of the key a wrapping names, once the enclave signed a proof by it      | `SecKeyCreateWithData` naming the wrapping, `SecKeyCreateSignature`, a verify |
| `enclaveSign`   | a message's SHA-256 signed by that key, in ASN.1                                                         | `SecKeyCreateSignature`, ECDSA X9.62 SHA-256                                  |
| `presenceAsk`   | a promise of 0 (the owner was recognised), 1 (he refused) or 2 (nobody could be asked), a new sheet each | `LAContext evaluatePolicy:` device owner authentication, withdrawn after 60 s |

A wrapping altered anywhere still restores a key object and a public point: the enclave refuses it only at the first signature, which is why `enclavePublic` signs before it answers. No verb answers a private key, and the enclave exports none.

Beside them it hands `constants`: every number the program names a flag, a kind of file or a refusal by, as the system it runs on numbers it. What a descriptor then reads, writes, flushes, has its mode set or closes goes through `node:fs`, which takes a descriptor as it is; a program is started, a signal sent and a terminal recognised through Bun and `node:*`, which do it on both systems (the kernel's `Kernel`, in `core/engine/system/contract/kernel.ts`, names which verb comes from where). The account is the door's, since `node:os`'s `userInfo` answers HOME and USER when they are set.

A path is opened, and a descriptor described, by `node:fs` too: the door holds no `open` and no `fstat`, since Bun's `openSync` with flags given as a number passes `O_NOFOLLOW` and `O_DIRECTORY` as they are and closes the descriptor to a program started, and its `fstatSync` with `bigint` hands the device and the number of a file whole, on both systems.

## Owns

- **No descriptor it opens is left to a program this process starts**: `openat` adds `O_CLOEXEC`.
- **A name is one step from the folder held open.** `openat` takes a name with no separator, so that folder, the one above it, or something right under it. What makes, renames, changes, unlinks or reads a link takes a name right under it alone, never `.` or `..`. `fstatat` alone takes a path, never one from the root.
- **A file is made through no link.** The system makes a file where a link at its name points, outside the folder held open if the link says so; `openat` asked to make one without `O_NOFOLLOW` answers `EINVAL` before the system is asked.
- **A rename never leaves its folder**: `renameat` takes one folder and two names of it, and so does `linkat`.
- **The door never waits**: `flock` takes a lock that answers at once, or lets one go.
- **The peer is asked of a local socket that has one**: a descriptor that is no socket, a socket of the network, an answer of another size, and a socket with no peer answer no user. A socket that listens has none: Linux would answer the user who listens, and the door answers `ENOTCONN` on both systems.
- **The account is the system's list's**: `getpwuid` finds the real user of this process (`getuid`, as the Go's `user.Current`) by its number and reads no variable of the environment, so a program started with HOME, USER and LOGNAME naming another still gets its own home.
- **A number is taken only whole**: an argument that is no number, has a fraction, or does not fit is refused, never rounded to a descriptor or a flag nobody gave.
- **A name that is no text is no name**, both ways, and answers `EILSEQ`: a folder holding one lists nothing, and a string of JavaScript that holds half a character is refused, never read as the character that stands for what could not be read, which is another file's name.

## The guard

The crate builds one program beside the addon, `spwn-supervise` (`src/supervise/`), the guard every confirmed step of a plan runs under as root: `sudo -n -- <guard> -- <program> [words]`, the program named from the root and run by `execv`. On Linux it is the subreaper of the step's tree and dies with sudo (`PDEATHSIG`); on macOS the step stands in a fresh audit session, and the tree is that session with the ppid-descendants of its members and of the guard itself, so a step that joins another audit session as it starts (`su -l`, `launchctl asuser`) is still swept. Every signal sudo relays, the end of sudo and the step's own end sweep the tree: each process stopped before it is signalled, SIGTERM, one second, then SIGKILL round after round. At a normal end it says on its stream of errors how many processes it ended; a call it holds the step by that fails starts nothing and exits 125. Not swept: what a step hands to a running daemon (systemd, launchd, cron), on Linux an orphan in another pid namespace, on macOS a process that left the session and whose parent ended. `make door` builds it beside the door with its sha256, which the program carries; where it ships is T5-LIFE's. The macOS one is linked on a Linux bench against its own list of calls, `darwin/supervise.tbd`.

## Never

- A rule of the product: no path is judged, no owner compared, no folder called held. The keychain's one service is the exception, and the only one.
- A keychain item of another service, another class, or reached by any attribute but its account; a keychain prompt of any kind. The one sheet the door shows is `presenceAsk`'s.
- A key of the enclave kept anywhere by the door: it keeps no wrapping, writes no file and adds no keychain item for one.
- A call that is not in `src/verbs.rs`, `src/keychain.rs` or `src/enclave.rs`, for the addon, or in `src/supervise/`, for the guard. For macOS the linker holds it: each binds the names its own list names, `darwin/libSystem.tbd` with `darwin/Security.tbd`, `darwin/CoreFoundation.tbd` and `darwin/objc.tbd` for the addon, `darwin/supervise.tbd` for the guard, and a call its list does not name fails the build.
- The standard library, a second crate, or a thread of its own: the sheet's answer comes on a queue of the framework's, and reaches JavaScript through one thread-safe function.

## How it is built

`make door` builds it into `.artifacts/door/`, as `linux-arm64.door` and `darwin-arm64.door`, each beside its `sha256`, which a program that imports `door.ts` embeds with it. That file's `opened(state)` never hands Bun the door it carries, since Bun would write it into the system's temporary folder and load a file of that name and size it finds there: it holds the bytes to their `sha256`, writes them under a fresh name into the folder `door` of the state folder it is given, which the user alone may enter, loads that file and removes it. No program calls it yet: the engine's entry does not load the door. A Linux bench builds both: the one for macOS is linked by the `rust-lld` rustup ships, with no SDK of macOS, against `darwin/libSystem.tbd` and the two frameworks' lists, which `build.rs` lays as `<name>.framework/<name>.tbd`. A Mac builds its own with the system's linker. The crate is `libc` alone, at one exact version.
