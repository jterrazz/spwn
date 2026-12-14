# Develop

How a change is made: where it goes, and the loop that carries it.

## Where a change goes

- A feature the product can lose is an extension: a folder of `extensions/`, written against `core/extension` alone, and one line of `__legacy__/go/app/extensions.go`. Copy `extensions/accounts/`.
- A noun the product cannot lose is a brick of `core/machine`; the Agent space's, `core/agent`, is a draft until its lot migrates it.
- Something that stands alone, needing the kernel and nothing else, is a primitive.
- A new concept of the API is added to `core/extension` when a living extension needs it, and `make generate` writes its surface, `api.txt`, again.
- A thing a machine can have is a plugin: one file of `store/plugins/`, its manifest `<name>.yaml`, which holds the keys of `core/plugin` and no other. A new key is added to `core/plugin` when a plugin needs it, and `make generate` writes its surface and its page again.

## The loop

```sh
make install             # the members of the workspace
make fix                 # every fixer of the TypeScript toolchain
make door                # the engine's one native addon, native/door, for Linux and for macOS
make skeleton            # the toolchain's gates, the programs built for macOS, the door's cargo test, every bun test
make lint                # the toolchain's gates and the programs built for macOS
make oracle-fix          # gofmt
make oracle-skeleton     # the Go oracle: gofmt, vet, the build for macOS, every test but its retired structural rules
```

Until their next release, `@jterrazz/typescript` 12.4.0 and `@jterrazz/test` 19.2.0 are unreleased builds of their `feat/bun-mode` branches (`cdbad656` and `4382d2f3`), which the root `package.json` takes from `.artifacts/packages/`, held by `pnpm-lock.yaml` to their sums: `make install` needs both tarballs there first, packed from those commits as `@jterrazz/typescript`'s guide `install-an-unreleased-build.md` says.

The program is being ported to TypeScript on Bun, each part of it a workspace member, on the one Bun `.bun-version` pins, which every Bun target checks first. The Go stays, frozen, as the oracle the port is held to, in `__legacy__/go` with the paths it had at the root, and no `.go` file stands anywhere else but among the drafts, `__drafts__/`, which hold no Go module (rule I-27) and which nothing imports and no target reads (rule I-32); its gates are the `oracle-*` targets, run there, and a change edits no `.go` file but those `specs/port/divergences.md` names. The data the oracle reads and the TypeScript owns stays at the root, and `make oracle-shared` copies it under `__legacy__/go` before each of them, each path listed in `__legacy__/go/.gitignore`.

The program ships to macOS and the benches run Linux, so `make skeleton` and `make lint` both run `make darwin`, which builds each program for darwin on arm64 and refuses one whose bundler took a file of a `specs/` folder or a `fake/` (`specs/shipped/`); `make oracle-skeleton` runs `make oracle-darwin`, which builds and vets the Go module for darwin: code that compiles on Linux alone is red on any host. `make darwin` builds the door first, [`native/door`](../../native/door/README.md), the one native code the engine loads: a Linux bench builds both its addons with Rust's `aarch64-unknown-linux-gnu` and `aarch64-apple-darwin` targets and the `rust-lld` rustup ships, and a call of macOS the door's list does not name fails that build. What only a Mac runs, the tests of macOS, the stories there, the Rust of the door and of the desktop, the desktop's Swift, is `make mac`, on a throwaway macOS VM ([test](test.md#on-a-mac)).

On a Mac, the engine `make darwin` builds is signed by the code-signing identity `SPWN_SIGNING_IDENTITY` names, with the identifier `sh.spwn.next.engine`, when the keychain search list holds that identity: "Spwn Dev", a self-signed certificate and its key that live in a keychain of the macOS build VM alone, which signs each engine before it is installed on the owner's Macs; those hold no key, no certificate and no trust setting, and two build VMs share the one key. A keychain item holds a read to the identity and the identifier of the build that kept it, so every later build signed that way opens what the engine keeps there, and another program cannot read the item directly. A program of the same user cannot drive the engine by Bun's switches either: every program is built from a copy of the pinned Bun's runtime struck of the switches that run a file inside it (`BUN_BE_BUN`, `BUN_OPTIONS`, `BUN_INSPECT`), with the four `--no-compile-autoload-*` flags and no module left out of its bundle, and the identity signs the engine for the hardened runtime with `app/engine/engine.entitlements`, which never grants the variables of dyld, and `make sign` refuses a program that still names a switch; that the hardened runtime then refuses a library named in `DYLD_INSERT_LIBRARIES` or a debugger is not proved yet. What stays open, a replaced or deleted item first, is the README's [known security limits](../../README.md#known-security-limits). Without the identity, and on a Linux bench, the build stays ad hoc and says so in one line, and what it keeps answers every other build `keychain.untrusted`; a build VM lost with its key means each secret is kept once again. `make sign PROGRAM=<file>` signs one engine built elsewhere the same way.

What is generated is committed; the Go's generators left with its retired rules, so it stays as last written until the TypeScript's generators write it (T5-GEN). A unit declares its section of the configuration and is handed it: nothing reads the environment but the engine's adapter.
