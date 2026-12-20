# Native door

The door supplies the operating system calls that the engine cannot make directly through Bun.

| To change                      | Read                                                    | Proof                                           |
| ------------------------------ | ------------------------------------------------------- | ----------------------------------------------- |
| The interface Bun loads        | [Library](src/lib.rs) and [N-API bindings](src/napi.rs) | [Verb tests](src/verbs_test.rs)                 |
| A system operation             | [Verbs](src/verbs.rs)                                   | [System specs](../../core/engine/system/specs/) |
| Keychain access                | [Keychain](src/keychain.rs)                             | [Keychain tests](src/keychain_test.rs)          |
| Device signatures and presence | [Enclave](src/enclave.rs)                               | [Enclave tests](src/enclave_test.rs)            |
| An admin child process         | [Supervisor](src/supervise/main.rs)                     | [Process tests](tests/supervise.rs)             |

## Owns

- The [native library and supervisor binary](Cargo.toml).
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
[The VM checks](../../docs/guides/test.md#what-needs-a-macos-vm) include a separate run
of the system brick with the library linked on Linux.
[Trust boundaries](../../docs/concepts/trust.md) explains the limits of these proofs.

## Where does the guarantee end?

The [bindings](src/napi.rs) return a negative error number on a failed numeric
operation and zero on success for an operation with no result. Presence is a
separate asynchronous answer. Only 0 means recognized. A 1 means refused and
a 2 means the owner could not be asked.

File operations such as rename take names directly below a held directory.
The [system brick](../../core/engine/system/README.md#which-limits-apply)
checks the path, size and permissions for the operation the caller requested.

The [supervisor](src/supervise/main.rs) takes an absolute program path.
It tries to end remaining processes when the step ends or its parent dies.
A refusal before starting can return 125. A step can also return its own
exit status or 128 plus a signal. A failed cleanup after start can report 137.
Work handed off to a running service, an orphan in another Linux PID namespace
or a detached Mac process outside the audit session can survive. Check the
[process cases](tests/supervise.rs) before relying on cleanup.
