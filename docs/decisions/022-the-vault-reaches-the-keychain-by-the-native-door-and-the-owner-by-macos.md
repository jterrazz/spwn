# ADR-022: The vault reaches the keychain by the native door, and the owner by macOS

**Status:** Proposed
**Date:** 2026-11-30

## Context

The vault keeps each secret of a Mac in its keychain and asks you at that Mac before a machine is given the use of one. The keychain can be reached by running `/usr/bin/security`, which hands the value to another program, splits a long one and writes part of it back on its errors. It can also be reached in the process, through the Security framework.

## Decision

- The keychain is reached by the [native door](../../packages/native/door/README.md) alone, a library called in the engine's own process. No program is run and no value crosses a pipe or an argument. Every item is under the channel's own service, and no other service is ever named.
- What macOS says of a refusal is screened of the value before it reaches an error.
- You are asked by `/usr/bin/osascript`, running LocalAuthentication with the policy of the device's owner (Touch ID, or the account's password). Only an exit 0 with the word that says you were recognised accepts.
- Both are used on a Mac only.

## Consequences

- The items lie in your login keychain, beside those of every program of your account.
- The sheet is drawn for `osascript`: you see the reason Spwn wrote, under the system's own title. A sheet that carries Spwn's name would need a signed helper inside the app.
- The adapters are proved in a throwaway macOS guest, never on your keychain.
