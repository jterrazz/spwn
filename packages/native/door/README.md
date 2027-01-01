# Native door

The door supplies the operating system calls that the engine cannot make directly through Bun.

| To change                      | Read                                                     | Proof                                           |
| ------------------------------ | -------------------------------------------------------- | ----------------------------------------------- |
| The interface Bun loads        | [Library](src/door.rs) and [N-API bindings](src/napi.rs) | [Verb tests](src/verbs_test.rs)                 |
| A system operation             | [Verbs](src/verbs.rs)                                    | [System specs](../../core/engine/system/specs/) |
| Keychain access                | [Keychain](src/keychain.rs)                              | [Keychain tests](src/keychain_test.rs)          |
| Device signatures and presence | [Enclave](src/enclave.rs)                                | [Enclave tests](src/enclave_test.rs)            |
| An admin child process         | [Supervisor](src/supervise/main.rs)                      | [Process tests](tests/supervise.rs)             |

## Owns

- The [native library and supervisor binary](Cargo.toml).
- `spwn-supervise`, a program of its own that ships beside the engine. It is
  built here because it shares the [runtime](src/runtime.rs), the [build script](build.rs)
  and the [symbol lists](darwin/) of the library.
- The translation between a system operation and the value or failure returned to
  [the local adapter](../../core/engine/system/internal/infrastructure/local/door.ts).

## Never

- Chooses which machines or settings a user may change.
- Grants approval for a plan. The [root operations](../../core/engine/system/internal/application/root/)
  supply the work that has been authorized.

## Why are two builds tested?

`make door` on the Linux bench builds the Linux artifacts and cross-links the Mac
artifacts. The Mac VM can also build locally. A test of that local library alone
misses differences in the one linked on Linux.

Run `make door-test` for the native tests on the system running Cargo.
[The VM checks](../../../docs/guides/test-on-a-real-system.md#what-needs-a-macos-vm) include a separate run
of the system brick with the library linked on Linux.
[Trust boundaries](../../../docs/concepts/trust.md) explains the limits of these proofs.

The release addon uses `no_std` and a pinned `libc`. A [panic](src/runtime.rs)
terminates the loading process. On the bench, [the build script](build.rs)
gives `rust-lld` separate [symbol lists](darwin/) for the addon and
supervisor. Only the addon gets the framework and Objective-C lists.
A missing system symbol can fail that link. A local Mac build uses
the system linker.

### Which binary is loaded?

The [build](../../../Makefile) writes the arm64 addon and supervisor with
SHA-256 digests. A bundled program embeds the addon for its own target.
The [loader](../../core/engine/system/internal/infrastructure/local/placed.ts)
checks the bytes first. To avoid reusing an existing file in a shared
temporary directory it writes a fresh name under `door` in state. Both
directories must be owned by this user with mode `0700`.

The adapter compares device and inode just before loading by name. A
mismatch, incomplete interface or failed removal can block startup.
On another start, files named with the `door-` prefix can be removed
when their timestamps differ from now by more than a minute in either
direction. The offline reader uses a new private temporary directory.
A failed load can leave it behind.

## Where does the guarantee end?

The [bindings](src/napi.rs) return a negative error number on a failed numeric
operation and zero on success for an operation with no result. Presence is a
separate asynchronous answer. Only 0 means recognized. A 1 means refused and
a 2 means no usable answer. A failed authentication can also return 1.

File operations such as rename take names directly below a held directory.
The [system brick](../../core/engine/system/README.md#which-limits-apply)
checks the path, size and permissions for the operation the caller requested.

### Which arguments are valid?

- Numeric arguments must be whole and in range. Byte inputs must be
  `Uint8Array` values. An unpaired surrogate in a filesystem name or
  invalid UTF-8 from the OS can cause `EILSEQ`. One bad name can fail a
  whole directory listing.
- [Native verbs](src/verbs.rs) use a single component for `openat`,
  allowing `.` and `..` only when opening without creation. Creation
  requires `O_NOFOLLOW`. Both `openat` and `dup` set close-on-exec.
  The duplicate shares the file offset. `fstatat` accepts a relative path
  and can follow a link. The caller must enforce confinement.
- Creation, rename, mode changes, unlink and reading a link require a
  direct child name. `fchmodat` uses the descriptor opened without
  following a link. Rename and hard link both use one directory. Rename
  has plain, exclusive and swap modes. A hard link to a symlink names
  the link itself. Creating a symlink does not read its target.
- `marks` tells what an open file carries beside its text and dates: mode,
  owner, group, flags on macOS, access list and extended attributes.
  `carry` puts them on another open file through `fcopyfile` on macOS and
  the attribute calls on Linux. Neither starts a program. The caller compares
  the marks of both files to find what the system left out.
- `writer` uses `F_GETLK` on a descriptor to report a conflicting POSIX
  writer's process id or zero. It takes no lock.
- `flock` accepts nonblocking shared or exclusive locks and unlock.
  `peercred` needs a connected local socket and valid credentials of the
  expected size. A listener, network socket or non-socket gives no peer.
  `peerpid` names the process that connected, or 0 when the system names
  none, under the same conditions.
  `getpwuid` looks up the real user independently of `HOME`, `USER`
  and `LOGNAME`.

The [kernel](../../core/engine/system/contract/kernel.ts) combines these
verbs and platform constants with Bun and Node operations. Opening a
path, inspecting descriptors, reading and writing bytes, starting programs
and sending signals do not all go through the addon.

## How does local entry work?

`vaultFieldAvailable` checks whether this account owns the console.
It returns 1 for that account on macOS and 0 otherwise. It cannot
guarantee that a prompt will open. [The field](src/field.rs) asks only
on `vaultField(reason)`, using one secure text field in a system alert.
Save returns a private buffer through the addon. A timeout, changed
console, cancelled alert or failed prompt releases no input. Linux
returns -4. The engine must discard a late answer to a cancelled call.

## What does the keychain keep?

Only generic passwords under the [build channel's service](../../core/kernel/program/channels.ts)
in the named keychain are in scope. Use an absolute path without `.` or
`..` components or a final symlink. This check does not validate every
ancestor. An item needs an account of 1–255 bytes without NUL. The
service-wide forget operation needs no account.

[Keychain operations](src/keychain.rs) serialize access, disable
interaction for the operation and attempt to restore the previous
setting. They request failure instead of prompting. The binding returns
negative error codes. A locked keychain can return `errSecAuthFailed`.
The same status with an unlocked keychain becomes `errSecNoAccessForItem`.
A different build signature can affect access.

- A read copies the value to a JavaScript buffer and overwrites the
  temporary Rust bytes. The buffer still contains the value.
- Keeping a nonempty value updates the account or adds it with that
  account as label. Deleting one account leaves the rest alone.
- Adding a value never changes an item that is there. It then reads the new
  item back and compares it inside the addon. A difference is a refusal.
  An item it could not read back is another, `-25316`, and stays there.
- Asking whether an item is there requests no data and answers a status.
  A locked keychain refuses.
- Forget searches first and deletes matching items individually. It
  reports a count on success. A failure can leave some items deleted.

## What does the enclave return?

[Creation](src/enclave.rs) requests a nonpermanent P-256 key. Only the
originating enclave can use the wrapping. The addon exports no private key
and stores neither the wrapping nor a keychain item for it. The
[device adapter](../../core/engine/device/README.md) persists the wrapping.

Restoration accepts 1–4096 bytes. A damaged wrapping can still produce
a public point. The addon requires a signature and verifies it before
returning the 65-byte point. Message signing returns an ASN.1 ECDSA
signature using SHA-256. No signature alone proves the owner's presence.

`presenceAsk` requests owner authentication in a new context and schedules
withdrawal after 60 seconds. A system queue hands the answer back through
a thread-safe function. Outside macOS, valid keychain and enclave key
requests return `-4` and presence returns 2. A Mac can also lack a usable
enclave. Presence and key availability are separate checks.

## Which processes can survive an admin step?

The host plan child checks the digest of `spwn-supervise` beside its
resolved executable. The [supervisor](src/supervise/main.rs) takes an
absolute program path after `--` and runs it without searching `PATH`.
On [Linux](src/supervise/linux.rs) it becomes a subreaper and requests
a signal on parent death. On [macOS](src/supervise/macos.rs) it uses a
fresh audit session and also tracks descendants by parentage.
It tries to end remaining processes when the step ends or its parent dies.
Handled signals also trigger cleanup. The supervisor tries to stop
members before signalling them, allows a second after `SIGTERM`, then
repeats `SIGKILL` for up to 1,000 rounds. A normal finish can report a
nonzero count on stderr.

A refusal before starting can return 125. An exec failure can return 127. A step can also return its own
exit status or 128 plus a signal. A failed cleanup after start can report 137.
Work handed off to a running service, an orphan in another Linux PID namespace
or a detached Mac process outside the audit session can survive. Check the
[process cases](tests/supervise.rs) before relying on cleanup.
