# ADR-022: The vault reaches the keychain and the owner through the programs macOS ships

**Status:** Proposed
**Date:** 2026-11-30

**Status note (2026-12-24):** replaced in part. The [native door](../../native/door) now reaches the keychain, with no run of `/usr/bin/security`. The owner is still asked through `/usr/bin/osascript`.

An agent leaves the status `Proposed`; only the owner writes `Accepted`.

## Context

The vault keeps each secret of a Mac in its keychain and asks the owner at that Mac before a machine is given the use of one (`core/engine/vault/README.md`). The program is pure Go, built with `CGO_ENABLED=0`, so it cannot call the Security and LocalAuthentication frameworks itself. The released product reached them by cgo and a Swift library built beside the engine. The lot's brief allowed three ways: cgo, a Swift helper inside the one app, or `security` with the secret on its standard input only.

Measured in a macOS 26 guest (lot S4-13b): `security -i` reads a line of 4097 bytes whole and splits a longer one into two commands, acting on the first part and writing the rest back on its errors, the value included. It deletes an item from a locked keychain, and refuses to add or read one there with no prompt from a session without a screen. `osascript -l JavaScript` runs LocalAuthentication's policy and answers at once in such a session, recognising nobody.

## Decision

- The keychain is reached by `/usr/bin/security` alone, through the one door of `core/engine/system`, with an empty environment and the keychain's file named in every command: the login keychain of the home the configuration names. A value is told on the standard input of `security -i`, as the base64 of its bytes, never in an argument. A line past 4096 bytes is refused before anything runs, and what `security` says of a refusal is screened of the value before it reaches an error. Every item is under the service `sh.spwn.next`, and no other service is ever named.
- The owner is asked by `/usr/bin/osascript -l JavaScript`, running LocalAuthentication with the policy of the device's owner (Touch ID, or the account's password), the reason an argument of its own. Only an exit 0 with the word `recognised` accepts.
- Both run on a Mac only. Neither cgo nor a helper inside the app is built.

## Consequences

- The engine stays one pure-Go build, and the vault's adapters are proved in a throwaway macOS guest with a keychain file the test makes and deletes, never the owner's.
- A value is at most about 2,900 bytes: a 4096-bit RSA key in PEM does not fit, and is refused by its size.
- The keychain's items trust `/usr/bin/security`, and the sheet is drawn for `osascript`, not for Spwn Next: the owner sees the reason Spwn wrote under the system's own title. A helper inside the one app, signed with it, is the way to put Spwn's name on the sheet, and is owed if the owner wants it.
- The hidden field a value is typed in and the sign-ins of the services are not written by this decision.
