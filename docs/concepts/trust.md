# What Spwn trusts

Spwn trusts two things: your Mac account, and the copy of Spwn you installed. Knowing where that
trust stops tells you what is safe to keep in it.

## Your account is the boundary

Say you save a deploy token in Spwn, then run a script from the internet as yourself. macOS sees one
person: you. The script runs with the same rights as Spwn.

**So treat everything Spwn keeps as open to any program running as you.** That covers saved values,
the record of who may use them and the list of paired Macs. No separate helper guards them yet.
Before you save a value, read
[what the vault does not protect against](../../packages/core/engine/vault/README.md#what-does-the-vault-not-protect-against).

Spwn and Spwn Next do not change this. [Each](../../packages/core/kernel/program/channels.ts) has its own name,
identifier, command, state and keychain service, so one cannot upset the other by accident. They still
run as the same person.

## What protects a saved value?

You type the value in a hidden field on this Mac, and it goes into the keychain. It is never printed, not
even by `spwn vault list`.

A machine gets it only after you approve that machine:

1. `spwn vault grant` asks for you, at this Mac. A paired Mac cannot answer in your place.
2. The approval names one creation of the machine. Delete `build`, make a new `build`, and the new one
   gets nothing.
3. Spwn [checks the machine and the approval](../../packages/core/engine/vault/internal/application/handing.ts), then
   puts the value in the machine's memory. It does so again after each start Spwn makes.

Inside the machine, every program of that machine's user can read it. Grant a value only to a machine
whose programs you would trust with it.

A new build signed by someone else may fail to read what an earlier one kept. You would then store the
value again.

## What does a pairing establish?

It records that another device holds a key you accepted, and which
[families of calls](../reference/channels.md) it may use. Spwn checks that you are at the Mac when you
pair. It does not ask you again each time the key signs.

- **A family in common grants nothing by itself.** It means two builds could talk.
- **The app you install does not open that link yet.** Its
  [SSH probe](../../packages/core/engine/device/README.md#how-do-i-check-an-ssh-route) uses the SSH access your
  account already has, to compare two builds. It trusts no key.
- **Removing the address leaves that SSH access in place.** Spwn did not give it, so it does not take it
  back.
- **Losing this Mac's device key can break every pairing.** To pair again, ask the other device for its
  public line: [the record](../../packages/core/engine/device/README.md#when-is-a-device-trusted) keeps only a
  fingerprint.
- **Restore the pairings whole.** If you bring them back from a backup, stop the engine, then restore
  its book and its keychain record together. Treat both as sensitive.

## What does the build check?

You also trust the people who made your copy. These checks narrow what can go wrong between their code
and your Mac.

- **The runtime listens to its own code only.** Spwn runs on Bun, which reads switches from its
  environment. The [build](../../specs/shipped/__setup__/struck.ts) disables `BUN_BE_BUN`,
  `BUN_OPTIONS` and `BUN_INSPECT`, and fails if one is missing. The options known to run or write a
  file, open a debugger, replace a function, print where the code sits in memory, print the requests
  Spwn makes, tune the JavaScript core or stop the program as it starts are not taken from the
  environment. A runtime that asks for them in other places than the build knows is refused. Its memory
  allocator still listens: a name that starts with `MIMALLOC_`, as `MIMALLOC_VERBOSE`, tunes it or adds
  lines to what Spwn prints. It runs no file. The [compile flags](../../Makefile)
  also stop it loading `bunfig.toml`, `.env`, `tsconfig.json` and `package.json` from a folder, and stop
  it turning text into code. Every dependency is bundled, so a folder cannot supply another one.
- **The programs hold compiled code.** Each app's engine and command line are compiled ahead on a Mac,
  with no compiler left inside. The Linux program an engine carries for a machine is compiled ahead on Linux,
  and the Mac takes it only from the same commit, then checks it again. The parts of Bun that Spwn never uses are taken out, and the build
  fails if it takes one that [this list](../../specs/shipped/ahead/removed.txt) does not name.
- **The Mac apps are signed and notarized for a release.** The [engine](../../apps/engine/engine.entitlements)
  and [command line](../../apps/cli/spwn.entitlements) ask for just-in-time compilation and keep
  library validation on. [Release](../guides/release.md#signing-and-notarization) says how.
- **The native addon is checked before it is written**, against a digest
  [fixed at build time](../../packages/core/engine/system/internal/infrastructure/local/placed.ts). Keep Spwn's
  state directory private: a program that can write there could still replace the file afterwards.
- **A download is checked against a sum.** The list of sums comes from the same release and has no
  signature of its own, so trust it as much as the page you took it from. The update archive has its
  [own signature](../guides/release.md#the-tauri-updater-key).

If you change a build, four more facts matter:

- When Bun changes, read its source for new switches and rerun the
  [startup tests](../../specs/shipped/hardened/) on the new build. The build can only refuse the names it
  knows.
- The [signing rules](../../Makefile) use `SPWN_SIGNING_IDENTITY`, or the signer of the build
  keychain. With that keychain present, a missing signer can stop the build. Without it, a local
  build can be signed ad hoc, and then the hardened runtime and shared keychain access are not to be
  relied on. A Linux build gives no macOS identity.
- A signed engine is named by its channel's identifier plus `.engine`. Reading a value kept by an
  earlier build can depend on that name and on the signer. Keep signing keys on the build system: a
  Mac that only runs Spwn needs none.
- A valid signature does not prove that macOS turns away a debugger or an injected library. Check both on a
  throwaway macOS VM with System Integrity Protection on.

## What reaches Spwn from around it

- **The network.** A proxy can redirect requests. `SSL_CERT_FILE`, `NODE_EXTRA_CA_CERTS`,
  `NODE_USE_SYSTEM_CA` and `NODE_TLS_REJECT_UNAUTHORIZED` change which answers are believed. A company
  whose proxy signs with its own certificate needs one of the first three, so Spwn leaves them on: set
  them only if you mean it.
- **The scripts you approve.** A publisher can
  [change a script](../../packages/core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover) without
  changing its address.
- **Your machines.** Any program of `admin` in a machine can
  [ask Spwn](../../packages/core/machine/machine/README.md#how-does-a-machine-ask-spwn) for the list of
  your machines and their state. With `machines:use`, it can also run commands, copy files and read logs in
  every machine whose scope is not higher than its own and that holds no secret. What it leaves there stays
  when you withdraw the scope. With `machines:manage`, it can also
  [make machines](../../packages/core/machine/machine/README.md#how-does-a-machine-make-another) that take the disk
  and the memory of this Mac, and delete those it made, never yours. It is told no secret, and another account of the machine cannot ask.
- **The folder an engine starts in.** It reads [`configuration.yaml`](../reference/configuration.md) there.
  The app starts its engine at the root of the disk, so a project cannot supply one by accident.

## Next

- [Approve a change](../guides/approve-a-change.md) shows how to say yes to a plan, and what can delete a disk.
- [Keep a secret](../../packages/core/engine/vault/README.md#how-do-i-keep-a-secret) gives the commands, from adding a value to revoking it.
