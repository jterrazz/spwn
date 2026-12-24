# adapters

Every adapter against the real technology it speaks to, run where that technology is.

## Owns

- [Fingerprint comparison](ssh-keygen/fingerprint.guest.test.ts) against the system program.
- [Keychain behavior](security/keychain.guest.test.ts) against the Mac service in a test home.

## Never

- Uses a person's keys, login keychain or SSH configuration as test material.
- Treats a test of a fake as evidence that the underlying system agrees.

## Where do I run these?

Use `make guest-adapters` only in a marked disposable guest with its own
test account. The [test guide](../../docs/guides/test.md) explains the
guest check. These tests run separately from the [default suite](../../Makefile).

- The fingerprint test makes fresh keys in a temporary home and compares
  the results with `ssh-keygen`.
- Only a Mac can exercise the real keychain. The test lays down files in
  a temporary home with `security` and uses the [native door](../../native/door/README.md)
  to reach them. Check that locking, removal and repeated forgetting
  leave other services' items intact. A separate case uses the path of a
  missing login keychain. A pass off macOS cannot establish either result.

Both tests attempt cleanup. Discard the guest after the run. A failure
or interruption can leave files behind.

## Does a plugin of the store really install?

[The store test](store/store.guest.test.ts) installs one plugin by each way
the store uses on Linux (APT, a script, mise, uv, Bun) from its real source.
It starts the command, asks for the plan again and removes the plugin. Run it
by `make store-installs`. It needs Docker and the network, and works in a
container of its own, so the host needs no marker. A source that is down
makes it red.

[The browser test](store/browser.guest.test.ts) installs what the customer
support job asks for and opens a page in its Chromium, its sandbox on. It
reads the AppArmor profile and loads none, since a container shares its
host's. Every other plugin of the store is held to the model alone.

## Where is the real SSH server tested?

[The SSH harness](../port/ssh-settle/run.sh) belongs to `make port-ssh`.
It checks the guest marker, unsets SSH agent variables and starts its own
server on loopback with throwaway keys. Use no other server or account.
On macOS this uses the guest user's system `sshd`. On Linux it uses
Docker and can reach the network to build the image. The Ubuntu 24.04
base is pinned by digest. The versions of OpenSSH, Git and dependencies
installed by `apt-get` depend on the archive at build time.

The exit handler tries to stop processes, remove the container and image
and delete the temporary files. Do not rely on every step succeeding.
