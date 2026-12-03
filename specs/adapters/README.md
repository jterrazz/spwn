# adapters

Every adapter against the real technology it speaks to, run where that technology is.

## Owns

- The proofs a stand-in cannot give: an adapter and the real program, file or system behind its contract, each a program run by hand where that technology is.
- Imports the composition root of the unit whose adapter it proves, and the contracts that root is handed.
- Imported by nothing.

## Never

- Runs on a Mac or in an account of the owner, or reaches a server it did not stand up for the run.
- Is run by the gate: none of it is a test, so no rule of the proofs bends for it.
- Leaves what it stood up behind it: a container, an image or a key is removed pass or fail.

## What is here

```text
specs/adapters/
  sshd/           a guest dialed under its pinned host key, a command's words passed unchanged, and its program kept at
                  this build (`Fleet.Keep`), against a real sshd of OpenSSH; `story.sh` stands it in a throwaway Ubuntu
                  container on the loopback of a Linux bench, with a host key and a device key made for the run and no
                  ssh agent; `make sshd-story`
  security/       the vault's keychain in a file against the real keychain of macOS, through the keychain acts of the
                  door the system loads, in keychains of the run's own home that `security` lays, beside items of other
                  services that stay whole, and the place of a login keychain that is not there; in a marked throwaway
                  guest alone, `make oracle-world`
```

The sshd program refuses an address off the loopback, a Mac and an ssh agent in its environment before it dials. Its container starts from Ubuntu 24.04 pinned by the digest of its image index, but `openssh-server` and what it needs are fetched by `apt-get` at each run, from Ubuntu's archive as it is that day: the OpenSSH proved is the current one of 24.04, not one pinned.
