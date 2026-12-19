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

The [keychain adapter](../../native/door/src/keychain.rs) targets a file and service
and suppresses interaction during the operation. A build may fail to read an item kept by
a differently signed build. A restriction on reading an item gives no guarantee against
its replacement or deletion. Treat the state directory and account as trusted inputs.

## What does a pairing establish?

The [device adapter](../../core/engine/engine/internal/infrastructure/devices/devices.ts)
keeps the wrapped device key in `device.key` and checks the file's owner and permissions.
The [native operations](../../native/door/src/enclave.rs) separate the owner's presence
check from signing. Approval during pairing does not require the owner to be present
for every later signature. Protect the file and the pairing records together.

A connection also has to agree on the [link channels](../reference/channels.md).
A matching channel describes compatible calls. Each call still has its own access rules.

## What does the build check?

- [The shipped build checks](../../specs/shipped/) inspect the bundled programs and the
  pinned runtime. Review the switches the build handles whenever the runtime changes.
- The [engine](../../app/engine/engine.entitlements) and [command line](../../app/cli/spwn.entitlements)
  request JIT execution. A build inspection alone cannot prove what a particular Mac enforces.
- Before writing the native addon, [the system](../../core/engine/system/internal/infrastructure/local/placed.ts)
  checks its bytes against the digest fixed at build time.
  The [loader](../../core/engine/system/internal/infrastructure/local/door.ts) compares the file's
  device and inode with its open handle just before loading it by path. Keep the state directory
  under the same protection as the app.
- [Release signing](../guides/release.md#signing-and-notarization) covers the artifacts.
  A checksum checks the bytes against the list from that release. Both downloads rely on
  the same publisher.

The process also depends on its home, starting directory and network environment.
Use a trusted account and project directory. Check [configuration](../reference/configuration.md) before launching from a project.
For the separate risk of a reused disk identity, see
[automatic deletion](../guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own).
