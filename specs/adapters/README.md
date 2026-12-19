# adapters

Every adapter against the real technology it speaks to, run where that technology is.

## Owns

- [Fingerprint comparison](ssh-keygen/fingerprint.guest.test.ts) against the system program.
- [Keychain behavior](security/keychain.guest.test.ts) against the Mac service in a test home.

## Never

- Uses a person's keys, login keychain or SSH configuration as test material.
- Treats a test of a fake as evidence that the underlying system agrees.

## Where do I run these?

Use `make guest-adapters` in a guest supported by [the target](../../Makefile).
The keychain proof needs macOS. Check which tests ran before reporting the result.
[The test guide](../../docs/guides/test.md) separates guest checks from the default run.
