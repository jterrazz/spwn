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
Mac keychain. You type it in a hidden field on this Mac. Its book records the entry and
grants. Granting access asks for the owner's presence on this Mac and names one creation
of a machine, never a later one under the same id. The [hand-over](../../core/engine/vault/internal/application/handing.ts)
checks the machine, its proof and the saved grant, then puts the value in the machine's
memory. It does so once you approve and after each start Spwn makes. Every program of
that machine's user can read it there.

`HOME` selects the [state directory and login keychain path](../../app/engine/shipped.ts).
**Treat every saved value as readable by any program running as you.** No signed helper
guards the items yet. Such a program can also change records, including grants in `memory.db`.
The hand-over trusts those records and cannot tell who wrote them.
Read [the vault's limits](../../core/engine/vault/README.md) before adding a
value.

The [keychain adapter](../../native/door/src/keychain.rs) targets a file and service
and suppresses interaction during the operation. A build may fail to read an item kept by
a differently signed build. A restriction on reading an item gives no guarantee against
its replacement or deletion. A program running as you may change or remove an
item without a prompt. The engine can then read the replacement as yours.

## What does a pairing establish?

The [device adapter](../../core/engine/engine/internal/infrastructure/devices/devices.ts)
keeps the wrapped device key in `device.key` and checks its owner and `0600` mode.
Another program running as you can still read the file. The wrapping can be
used for signatures on this Mac. Losing it can break all existing pairings.
The [native operations](../../native/door/src/enclave.rs) separate the owner's presence
check from signing. The engine checks presence during pairing. The Secure Enclave
does not require that approval for each signature. Protect the file and the pairing records together.

A [pairing](../../core/engine/device/README.md#when-is-a-device-trusted) records
the peer's public-key fingerprint and approved channels. To get the
public key again, ask the peer for the public line. Restoring the book
cannot recover it. The book and its keychain record can be restored
together while the engine is stopped. Treat both as sensitive. Compatible
[channels](../reference/channels.md) alone grant no access.

The shipped app does not open or dial the device-key transport. Its
[SSH probe](../../core/engine/device/README.md#how-do-i-check-an-ssh-route)
uses the account's existing SSH access to check a build. It admits no key.
Removing that address leaves the SSH access in place.

## What does the build check?

- [The shipped build checks](../../specs/shipped/) inspect the bundled programs and the
  pinned runtime. The [build](../../specs/shipped/__setup__/struck.ts) refuses a runtime
  missing one of `BUN_BE_BUN`, `BUN_OPTIONS` and `BUN_INSPECT`.
  It disables those names and checks the executable again before signing.
  It can miss a newly added name. The [compile flags](../../Makefile)
  disable autoloading `bunfig.toml`, `.env`, `tsconfig.json` and `package.json`.
  Bundle all dependencies. Leaving a module external could let the working
  directory or `NODE_PATH` influence what runs.
  Review the switch list in Bun’s source and rerun the
  [startup tests](../../specs/port/hardened/) on the new build whenever Bun changes.
- The [engine](../../app/engine/engine.entitlements) and [command line](../../app/cli/spwn.entitlements)
  request JIT execution. The release build keeps library validation enabled.
  Signing checks alone cannot prove that a Mac rejects debugger attachment
  or library injection. Verify both with System Integrity Protection enabled
  in a disposable macOS VM.
- On macOS, the [signing rules](../../Makefile) use
  `SPWN_SIGNING_IDENTITY` or look for the build keychain's signer.
  With the build keychain present, an unavailable signer can stop the
  build. Without it, a local build can fall back to ad hoc signing.
  A Linux cross-build alone gives no macOS signing identity.
  Do not rely on hardened runtime protection or shared keychain access
  across ad hoc builds.
- A signed engine uses the channel's identifier plus `.engine`.
  Access to an earlier item's value can depend on both identifier and
  signer. Keep signing keys on the build system. A user Mac should
  not need the signing key or a manual change to trust settings.
  Losing the key can mean storing each value again. Protection from
  direct reads still leaves [replacement and deletion](#what-protects-a-saved-value)
  possible.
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
A proxy can redirect requests. Treat `SSL_CERT_FILE` and `NODE_TLS_REJECT_UNAUTHORIZED`
as trusted inputs too. TLS settings can change which responses are trusted. A [downloaded plugin script](../../core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover)
can change without its URL changing.
Use a trusted account and project directory. Check [configuration](../reference/configuration.md) before launching from a project.
For the separate risk of a reused disk identity, see
[automatic deletion](../guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
