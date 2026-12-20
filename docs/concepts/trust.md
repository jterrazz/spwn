# Trust boundaries

When you run Spwn, you trust the Mac account running the engine and the build you installed.

| Question                            | Boundary                                                        |
| ----------------------------------- | --------------------------------------------------------------- |
| Which app owns the data?            | [The build channel](#what-do-the-two-apps-share)                |
| Who can use a saved value?          | [The vault and the local account](#what-protects-a-saved-value) |
| What does a pairing establish?      | [The device and the person](#what-does-a-pairing-establish)     |
| What does a signed build establish? | [The shipped programs](#what-does-the-build-check)              |

## What do the two apps share?

The [channel](../../core/kernel/configuration/channels.ts) fixes the app name,
identifier and command at build time. Spwn and Spwn Next have separate state and
keychain service names. They still run as the same user on the same Mac.
Separate names give no protection from other programs running as that user.

## What protects a saved value?

The [vault](../../core/engine/vault/internal/application/vault.ts) keeps a value in the
Mac keychain. Its book records the entry and grants. Granting access asks for the owner's
presence on this Mac. The delivery path checks the caller, the machine and the saved grant
before asking for the value. It relies on local state for those decisions.
Read [the vault's limits](../../core/engine/vault/README.md) before adding a
value or reusing a machine id. A successful deletion can leave grants behind.

The [keychain adapter](../../native/door/src/keychain.rs) targets a file and service
and suppresses interaction during the operation. A build may fail to read an item kept by
a differently signed build. A restriction on reading an item gives no guarantee against
its replacement or deletion. Treat the state directory and account as trusted inputs.

## What does a pairing establish?

The [device adapter](../../core/engine/engine/internal/infrastructure/devices/devices.ts)
keeps the wrapped device key in `device.key` and checks its owner and `0600` mode.
The [native operations](../../native/door/src/enclave.rs) separate the owner's presence
check from signing. Approval during pairing does not require the owner to be present
for every later signature. Protect the file and the pairing records together.

A [pairing](../../core/engine/device/README.md#when-is-a-device-trusted) records
the approved key and channels. The book and its keychain record can be restored
together while the engine is stopped. Treat both as sensitive. Compatible
[channels](../reference/channels.md) alone grant no access.

The shipped app does not open or dial the device-key transport. Its
[SSH probe](../../core/engine/device/README.md#how-do-i-check-an-ssh-route)
uses the account's existing SSH access to check a build. It admits no key.
Removing that address leaves the SSH access in place.

## What does the build check?

- [The shipped build checks](../../specs/shipped/) inspect the bundled programs and the
  pinned runtime. They cover known switches. A new runtime option under a new
  name can escape these checks. Review the switch list and the
  [startup tests](../../specs/port/hardened/) when changing Bun.
- The [engine](../../app/engine/engine.entitlements) and [command line](../../app/cli/spwn.entitlements)
  request JIT execution. A build inspection alone cannot prove what a particular
  Mac enforces. Record the state of System Integrity Protection when checking
  debugger attachment or library loading in a disposable VM.
- Before writing the native addon, [the system](../../core/engine/system/internal/infrastructure/local/placed.ts)
  checks its bytes against the digest fixed at build time.
  The [loader](../../core/engine/system/internal/infrastructure/local/door.ts) compares the file's
  device and inode with its open handle just before loading it by path. Keep the state directory
  private. The check precedes the load by path and cannot prevent a later
  replacement by a process with write access.
- [Release signing](../guides/release.md#signing-and-notarization) covers the
  macOS apps and their bundled code, including the exported CLI. The updater
  archive has a separate [signature](../guides/release.md#the-tauri-updater-key).
  The workflow checksums the Linux binary and the other downloads. It does
  **not** sign `checksums.txt`. A matching checksum relies on trusting the
  source of that list.

The process also depends on its home, starting directory and network environment.
A proxy can redirect requests. Certificate and TLS settings can change which
responses are trusted. A [downloaded plugin script](../../core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover)
can change without its URL changing.
Use a trusted account and project directory. Check [configuration](../reference/configuration.md) before launching from a project.
For the separate risk of a reused disk identity, see
[automatic deletion](../guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
