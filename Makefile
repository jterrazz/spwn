.DEFAULT_GOAL := help

# invariant: the repository is one pnpm workspace whose zones are its members, the program's on the one Bun of
# `.bun-version`; the Go module `spwn.sh` is the oracle the port is held to, frozen in `__legacy__/go` with the paths it
# had at the root, and its gates are the `oracle-*` targets, run there. Five Go targets keep their names until the Go
# goes: `build`, `guests` and `skeleton-build`, which build the oracle, and the two runners the lots beside the port
# still call by name, `systems-real` and `sshd-story`.
FOLDERS := core primitives extensions store app specs
GO      := $(FOLDERS:%=./%/...)

# invariant: the oracle's module stands at one path, which no value given to make moves: `ORACLE` is the word of
# `port-differential`, never this path, and the targets that clean and copy under it would reach the root from any other.
override LEGACY_GO := __legacy__/go

# invariant: the go command reads no workspace: `__legacy__/go.work`, the old product's, stands above the oracle's module.
export GOWORK := off

# invariant: the oracle embeds and reads data the TypeScript owns at the root, each path `$(LEGACY_GO)/.gitignore` lists:
# `oracle-shared` copies them from the root to the same paths under $(LEGACY_GO) before every target that builds or tests
# the oracle, so the Go reads the root's bytes and git keeps one copy.
SHARED  := $(patsubst /%,%,$(patsubst %/,%,$(shell grep '^/' $(LEGACY_GO)/.gitignore)))

# invariant: the oracle's store is `store/plugins` as git holds it at the commit the oracle is frozen at, which
# `specs/__setup__/sum.ts` names alone (plan amendment 197): `oracle-shared` copies that set of files alone into
# the oracle, so a plugin added to the store after the freeze is no file the oracle embeds, and a file the port changed
# is kept at its frozen bytes under $(LEGACY_GO); the differential reads both engines without the added plugins
# (`specs/__setup__/store.ts`).
FROZEN_AT    := $(shell grep "^export const frozenAt = '" specs/__setup__/sum.ts | cut -d"'" -f2)
FROZEN_STORE := $(CURDIR)/.artifacts/oracle-store.txt

# invariant: the oracle's installer is `scripts/install/install.sh` as git holds it at $(FROZEN_AT), like its store: the
# frozen Go tests serve the release page the script of that commit asked, and the root's script has since moved to the
# release channel, so `oracle-shared` writes the frozen bytes over the root's copy, keeping the copy's mode.
FROZEN_INSTALL := scripts/install/install.sh

# invariant: the data of `specs/systems` the Go reads is owned by the package that plays it, `packages/test/systems`: the
# Go embeds it from the same path under $(LEGACY_GO), and the copy takes it from its home, byte for byte, before every
# build and every test of the oracle.
SYSTEMS_HOME := packages/test/systems
sharedfrom    = $(if $(filter specs/systems/%,$(1)),$(SYSTEMS_HOME)/$(patsubst specs/systems/%,%,$(1)),$(1))

# invariant: the frozen Go's structural rules are retired, each a row of `specs/port/divergences.md`: the rules of
# `specs/architecture/skeleton`, which judged the whole tree and generated from it, and the tests that walk the root's
# layout, RETIRED, with the one that reads the root's Makefile, which `specs/shipped/oracle` holds in its place; `tested`
# lists every other package of a pattern, from $(LEGACY_GO).
RETIRED := ^(TestEveryBuildOfTheMakefileChecksWhatItBuilt|TestEveryExtensionCanBeDeleted|TestEveryEffectOfAPluginCanBeDeleted|TestTheDeletionTestRefusesACoreThatNamesAnEffect|TestTheDeletionTestRefusesACoreThatNamesAnExtension|TestARunThatOutlivesTheDeletionTestLeavesNothing)$$
tested   = $(shell cd $(LEGACY_GO) && GOWORK=off go list $(1) | grep -v '^spwn.sh/specs/architecture/skeleton')

# invariant: the program ships to macOS on arm64 and is proved on Linux benches, so every gate builds and vets the
# module for darwin too: code that compiles only on Linux is red on the bench that never runs a Mac.
DARWIN  := GOOS=darwin GOARCH=arm64

# invariant: a program a target builds to ship is refused when a seam of a proof reached its build, or when the
# check cannot read it, before anything else reads it.
UNPROVED := app/desktop/specs/bench/unproved.sh

# invariant: every Bun target runs the Bun `.bun-version` pins and refuses any other before it runs anything; a
# program it builds is refused, before anything else reads it, when the metafile of its build names a file of a
# `specs/` folder or a `fake/` among its inputs, or cannot be read.
BUN_VERSION := $(shell cat .bun-version)
SHIPPED     := bun specs/shipped/__setup__/check.ts
PROGRAMS    := engine:app/engine/engine.bin.ts spwn:app/cli/spwn.bin.ts

# invariant: `bun test` runs the members on Bun, each named here; the members vitest runs are left to `pnpm -r run test`,
# among them the ones nested in a zone of Bun, which `bun test` leaves by their paths, each as pnpm-workspace.yaml lists it.
BUN_TESTS   := ./core ./primitives ./extensions ./store ./app/engine ./app/cli ./packages/test ./specs
VITEST_ONLY := --path-ignore-patterns='packages/test/cell/src/linux/__tests__/**' --path-ignore-patterns='packages/test/specs/oracle/engine/**' --path-ignore-patterns='specs/port/differential/**' --path-ignore-patterns='specs/port/hardened/**' --path-ignore-patterns='specs/port/ssh-settle/*.guest.test.ts' --path-ignore-patterns='specs/port/kernel/*.guest.test.ts' --path-ignore-patterns='specs/adapters/ssh-keygen/**' --path-ignore-patterns='specs/adapters/security/**' --path-ignore-patterns='specs/shipped/plist/bundle.test.ts'

# invariant: the door is the one native code the engine loads, `native/door`, a Rust library built into an addon of
# Node-API per system, which a program built by Bun embeds for its target alone. A Linux bench builds both: its own,
# and the one for macOS, linked by the `rust-lld` rustup ships against the list of the system's calls the door may
# make, `native/door/darwin/libSystem.tbd`, with no SDK of macOS. A Mac builds its own with the system's linker.
#
# invariant: the door that ships is the one a Linux bench linked, so a Mac must load that one and not only its own.
# No Mac can link it and no VM reaches a bench: `make door` on the bench leaves it in `.artifacts/door/shipped/`
# beside `tree`, the name git gives `native/door` at the commit it was built from, with the Linux door the guest's
# program for Linux carries (`make guest-programs` on a Mac), and that folder is copied to the
# same path of the clone in the macOS VM, by scp, as the bundle of the tree is. `make mac-door` refuses a folder
# that is missing, a door that is the Mac's own, and one built from another `native/door` than the clone holds, a
# change not committed on either side included: `tree` says `uncommitted` when the bench built from one.
#
# invariant: each door is written with its sha256 beside it, `<door>.sha256`, which the program embeds with the door
# and holds the door's bytes to before it writes them anywhere to load them (`core/engine/system`'s `placed.ts`).
#
# invariant: the crate's one program, the guard each confirmed step runs under as root, is built beside the door for
# the same systems, `<system>.supervise` with its sha256, which the program carries and holds the guard's bytes to
# before each step (`core/engine/system`'s real `kernel.ts`). It ships beside the engine, as `spwn-supervise` in the
# engine's folder, where the child of a plan resolves it from its own program's real path: `make darwin` and
# `port-differential` place it there by `$(GUARD)`, read back and held to the sum the engine carries.
GUARD       := bun specs/shipped/__setup__/guard.ts
HOST_DOOR   := $(if $(filter Darwin,$(shell uname -s)),darwin-arm64,linux-arm64)
DOOR        := native/door
DOOR_SUM    := $(if $(filter Darwin,$(shell uname -s)),shasum -a 256,sha256sum)
door-sum     = $(DOOR_SUM) $(1) | cut -c1-64 > $(1).sha256
DOOR_BUILT  := .artifacts/door
DOOR_SHIPPED := $(DOOR_BUILT)/shipped
DOOR_CARGO  := CARGO_TARGET_DIR=$(CURDIR)/$(DOOR_BUILT)/target cargo
DOOR_LINUX  := aarch64-unknown-linux-gnu
DOOR_DARWIN := aarch64-apple-darwin
DOOR_CROSS  := CARGO_TARGET_AARCH64_APPLE_DARWIN_LINKER=rust-lld CARGO_TARGET_AARCH64_APPLE_DARWIN_RUSTFLAGS="-C linker-flavor=ld64.lld"

# invariant: the proofs that hand a bin of emulated programs to a built engine run in a marked throwaway guest alone
# (tmp-bench3, tmp-desktop1-build), by their own target: the Go oracle runs some programs by a pinned path, which no
# bin shadows; so do the device's fingerprints held to the real ssh-keygen, and the vault's keychain held to the real
# keychain through the door in keychains of the run's own home, which only such a guest may reach. Every other target leaves them by
# their path above.
GUEST_TESTS := ./packages/test/specs/oracle/engine ./specs/adapters/ssh-keygen ./specs/adapters/security
PORT_GUEST  := ./specs/port/differential ./specs/port/hardened

# invariant: the kernel cases are tier C: each behaviour of a verb of the kernel, run on the real kernel in a temporary
# folder of its own, in a marked throwaway guest alone (tmp-bench3, tmp-bench4, tmp-desktop1-build), by their own
# target, and on the emulated kernel of the guest's system beside it, with the differential kernel fuzz; their tests are
# `*.guest.test.ts`, which every other target leaves by their path above, and it runs `cases.test.ts` and `fuzz.test.ts`,
# the same cases on the emulated kernels of both systems. It runs the system brick's own tests too, through the router:
# its suites of a cell or a contract are named and left to `make real` and `make mac-real`.
KERNEL_CASES := ./specs/port/kernel ./core/engine/system
# value: the router: it runs the emulated suites with bun test and names each other suite with the target that runs it.
ROUTE        := bun packages/test/route/route.ts

# value: the Go driver of the ssh harness, a module of its own that drives the frozen link as a door, a dial and an
# agent's client: the one place its folder is named.
SSH_DRIVER  := $(LEGACY_GO)/specs/port/ssh-settle/oracle

.PHONY: help install bun door door-test build guests guest-programs fix lint test stories check generate skeleton darwin sign sign-app skeleton-build systems-real sshd-story mac mac-host mac-test mac-door mac-stories mac-native mac-menubar mac-bundle weight-host weight mac-weight oracle-shared oracle-back oracle-fix oracle-lint oracle-test oracle-check oracle-skeleton oracle-darwin oracle-mac-go oracle-world kernel-cases kernel-fuzz-long real mac-real kit-fuzz-long port-differential port-ssh port-stories port-layer port-lots memory-released channeled fleet-target library-target

help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n\n"} /^[a-zA-Z_-]+:.*##/ {printf "  \033[36m%-24s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install the dependencies of the workspace's members
	pnpm install --frozen-lockfile

bun: ## Refuse any Bun but the one .bun-version pins
	@test "$$(bun --version 2>/dev/null)" = "$(BUN_VERSION)" || { echo "refused: this host runs bun $$(bun --version 2>/dev/null || echo none), and .bun-version pins $(BUN_VERSION)" >&2; exit 2; }

door: ## Build the door, the engine's one native addon: for Linux and for macOS on a Linux bench, for macOS on a Mac
	mkdir -p $(DOOR_BUILT)
	@$(NAMED) && case "$$(uname -s)" in \
	Linux) \
		echo "cargo build --release --locked --target $(DOOR_LINUX), then $(DOOR_DARWIN) by rust-lld"; \
		(cd $(DOOR) && $(DOOR_CARGO) build --quiet --release --locked --target $(DOOR_LINUX)) || exit 1; \
		(cd $(DOOR) && $(DOOR_CROSS) $(DOOR_CARGO) build --quiet --release --locked --target $(DOOR_DARWIN)) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_LINUX)/release/libdoor.so $(DOOR_BUILT)/linux-arm64.door || exit 1; \
		$(call door-sum,$(DOOR_BUILT)/linux-arm64.door) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_LINUX)/release/spwn-supervise $(DOOR_BUILT)/linux-arm64.supervise || exit 1; \
		$(call door-sum,$(DOOR_BUILT)/linux-arm64.supervise) || exit 1; \
		mkdir -p $(DOOR_SHIPPED) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib $(DOOR_SHIPPED)/darwin-arm64.door || exit 1; \
		$(call door-sum,$(DOOR_SHIPPED)/darwin-arm64.door) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/spwn-supervise $(DOOR_SHIPPED)/darwin-arm64.supervise || exit 1; \
		$(call door-sum,$(DOOR_SHIPPED)/darwin-arm64.supervise) || exit 1; \
		cp $(DOOR_BUILT)/linux-arm64.door $(DOOR_BUILT)/linux-arm64.door.sha256 $(DOOR_SHIPPED)/ || exit 1; \
		{ test -z "$$(git status --porcelain --untracked-files=all -- $(DOOR))" && git rev-parse HEAD:$(DOOR) || echo uncommitted; } > $(DOOR_SHIPPED)/tree || exit 1;; \
	Darwin) \
		echo "cargo build --release --locked --target $(DOOR_DARWIN)"; \
		(cd $(DOOR) && $(DOOR_CARGO) build --quiet --release --locked --target $(DOOR_DARWIN)) || exit 1;; \
	*) echo "refused: the door is built on Linux or on macOS, and this host is $$(uname -s)" >&2; exit 2;; \
	esac
	cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib $(DOOR_BUILT)/darwin-arm64.door
	$(call door-sum,$(DOOR_BUILT)/darwin-arm64.door)
	cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/spwn-supervise $(DOOR_BUILT)/darwin-arm64.supervise
	$(call door-sum,$(DOOR_BUILT)/darwin-arm64.supervise)

door-test: ## cargo test of the door, on the system that runs it: its verbs on real sockets and real folders of a temporary one
	$(NAMED) && cd $(DOOR) && $(DOOR_CARGO) test --locked

fix: ## Repair what a fixer can: every fixer of the TypeScript toolchain
	pnpm run lint:fix

generate: bun ## Write what is generated by a script of the TypeScript: the emulator's reference, a page for each program and state, from its cases, its attested rows and its descriptions; the surface of each API, and the mark of the extension surface, its sha256, a build is told from another by; the command line's completion templates as one module; the store the engine carries as one module, a link refused; the acts the desktop's process lets through, from the pages of the program; the questions and the contributions the window imports, from the program's declarations
	bun packages/test/specs/__setup__/generate.ts
	bun specs/architecture/surface/__setup__/generate.ts
	bun specs/extensions/adapters/__setup__/generate.ts
	pnpm --filter @spwn/cli run generate
	pnpm --filter @spwn/engine run generate

lint: bun darwin ## Every gate of the TypeScript toolchain, and the programs built for macOS
	pnpm run lint

test: bun door door-test ## Every test: cargo test of the door, bun test of the members on Bun, then each member vitest runs
	rm -f .artifacts/port/stories-build
	$(ROUTE) test $(VITEST_ONLY) $(BUN_TESTS)
	pnpm -r run test

stories: ## The desktop as a visitor meets it, in a real browser: its stories, and each built state measured against the reference
	rm -f .artifacts/port/stories-build
	pnpm --filter @spwn/desktop run test:stories

check: lint test stories ## Everything of the TypeScript

memory-released: bun ## Refuse a release whose memory moved with no step: the stamp of this build must head the ledger of releases
	bun specs/architecture/memory/__setup__/released.ts

skeleton: bun darwin door-test ## The TypeScript of the tree: the toolchain's gates, the programs built for macOS, the door's cargo test, the rules with their fixtures, every bun test
	pnpm run lint
	$(ROUTE) test $(VITEST_ONLY) $(BUN_TESTS)

# invariant: a program runs no code but its own (PLAN-TS amendment 94). It reads no `bunfig.toml`, `.env`,
# `tsconfig.json` or `package.json` of the folder it is started in, which Bun would preload a file from. No module is
# left out of its bundle, since the program would ask its working folder and NODE_PATH for one as it runs: the patch
# of ssh2 takes away its `require` of `cpu-features`, asked only to order ciphers the link fixes itself. And it is
# built from a copy of the pinned Bun's runtime struck of the switches that run a file or open a debugger inside any
# program Bun built, before a line of the program's own (`specs/shipped/__setup__/struck.ts` names them): Bun reads
# them too early for the program to refuse, so the copy no longer names them, and the check after each build refuses
# a program that does.
SEALED = --no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig --no-compile-autoload-package-json
STRIKE := bun specs/shipped/__setup__/strike.ts

# invariant: every program is built as one channel, CHANNEL=release or next (next unless named), baked in by the
# bundler, and every name it owns on a Mac is drawn from that word (`core/kernel/configuration/channels.ts`); a word of
# no channel is refused before anything is built. The word is named on the command line of make alone: one a shell
# or a pipeline exported is refused, or a build of next would live in the release's space. A release is refused while
# a file of the tree still names a channel outside the table (`OWED`), so it never says a word of another's space.
ifneq ($(filter environment%,$(origin CHANNEL)),)
$(error refused: CHANNEL came from the environment, as $(CHANNEL); name it on the command line of make, CHANNEL=release or CHANNEL=next)
endif
CHANNEL ?= next
OWED = specs/architecture/channels/owed.txt
BAKED = --define 'SPWN_CHANNEL="$(CHANNEL)"'
CHANNELED = case "$(CHANNEL)" in next) ;; release) if grep -q . $(OWED) 2>/dev/null; then echo "refused: a release is built once no file names a channel outside the table, and $(OWED) lists $$(grep -c . $(OWED))" >&2; exit 2; fi;; *) echo "refused: CHANNEL is release or next, not $(CHANNEL)" >&2; exit 2;; esac

channeled: ## Refuse a word of no channel, and a release while a file still names a channel outside the table
	@$(CHANNELED)

# invariant: the native parts take the channel's words from the build alone: every cargo build or test and every
# signature first evaluates them from the table (`specs/shipped/__setup__/words.ts`), which refuses a word of no
# channel, so the Rust's `env!` reads them and a build handed none fails; each part is signed under the channel's id.
NAMED = words=$$(bun specs/shipped/__setup__/words.ts $(CHANNEL)) && eval "$$words"

# value: one program built for a target and checked at the line after, given the target, the folder, `<name>:<entry>`
# and the files it embeds by their own names, if any.
define shipped
@$(CHANNELED)
rm -f $(2)/$(word 1,$(subst :, ,$(3))) $(2)/$(word 1,$(subst :, ,$(3))).json
bun build --compile $(SEALED) $(BAKED) --compile-executable-path=$(2)/runtime --target=$(1) --metafile=$(2)/$(word 1,$(subst :, ,$(3))).json --outfile=$(2)/$(word 1,$(subst :, ,$(3))) $(word 2,$(subst :, ,$(3)))$(if $(strip $(4)), --asset-naming=[name].[ext] $(strip $(4)))
$(SHIPPED) $(2)/$(word 1,$(subst :, ,$(3))) $(2)/$(word 1,$(subst :, ,$(3))).json

endef

# invariant: each guest's program is the command line built for the system of a guest and the arm64 of Apple silicon,
# from a runtime struck of its switches, checked at the line after its build like every program built to ship, then laid
# beside the sum of its bytes and compressed (`specs/shipped/__setup__/packed.ts`). The engine `make darwin` builds
# embeds what this folder holds, each file by its own name, and holds each program to its sum before it ships it
# (`app/engine/guests.ts`); with nothing packed, the engine ships none. A Linux bench builds both, since the door of
# each system is linked there, and a Mac builds both from the Linux door the bench left in `.artifacts/door/shipped/`
# (`linux-door`, below); the command line embeds no guest. The folder is the port's own, since the oracle's
# `make guests` writes a file under each name a pack makes a folder of; what is embedded is never read from the
# environment, only from that folder or a GUESTS given on the command line.
GUEST_FOLDER := .artifacts/guest-programs
GUESTS := $(wildcard $(GUEST_FOLDER)/*.program.zst $(GUEST_FOLDER)/*.sha256)
PACK := bun specs/shipped/__setup__/packed.ts

# value: one guest's program built for its system, checked, then packed beside its sum, given `<os>-<arch>`.
define guest
mkdir -p $(GUEST_FOLDER)/$(1)
$(STRIKE) bun-$(1) $(GUEST_FOLDER)/$(1)/runtime
$(call shipped,bun-$(1),$(GUEST_FOLDER)/$(1),spwn:app/cli/spwn.bin.ts)$(PACK) $(GUEST_FOLDER)/$(1)/spwn $(GUEST_FOLDER)/$(1)
endef

# invariant: a Mac builds the guests' programs too, by Bun's cross-compilation, with the Linux door a Linux bench linked
# and laid in `.artifacts/door/shipped/` (no Mac links it), refused as `mac-door` refuses that folder: missing, or built
# from another `native/door` than the clone holds; so a release built on a Mac ships the programs a machine is made with
# (PREVIEW-FIX, the preview of 2026-12-06's finding 3).
define linux-door
@if [ "$$(uname -s)" = Darwin ]; then \
	test -f $(DOOR_SHIPPED)/linux-arm64.door && test -f $(DOOR_SHIPPED)/linux-arm64.door.sha256 && test -f $(DOOR_SHIPPED)/tree || { echo "refused: $(DOOR_SHIPPED)/ holds no Linux door, which the guest's program for Linux carries: copy that folder from the Linux bench where make door ran, at this commit" >&2; exit 2; }; \
	test -z "$$(git status --porcelain --untracked-files=all -- $(DOOR))" || { echo "refused: $(DOOR) in this clone differs from its commit, so the door in $(DOOR_SHIPPED)/ cannot be said to be built from it" >&2; exit 2; }; \
	test "$$(cat $(DOOR_SHIPPED)/tree)" = "$$(git rev-parse HEAD:$(DOOR))" || { echo "refused: the door in $(DOOR_SHIPPED)/ was built from $(DOOR) at $$(cat $(DOOR_SHIPPED)/tree), and this clone holds $$(git rev-parse HEAD:$(DOOR))" >&2; exit 2; }; \
	cp $(DOOR_SHIPPED)/linux-arm64.door $(DOOR_SHIPPED)/linux-arm64.door.sha256 $(DOOR_BUILT)/; \
fi
endef

guest-programs: bun door ## Build the guest's own program, the command line, for Linux and macOS on arm64, check it, and pack it beside its sum into .artifacts/guest-programs, which make darwin then embeds in the engine; on a Mac, with the Linux door a bench linked in .artifacts/door/shipped
	$(linux-door)
	rm -rf $(GUEST_FOLDER)
	$(call guest,linux-arm64)
	$(call guest,darwin-arm64)

darwin: bun door ## Build each program for macOS on arm64 from whatever host runs it, the guest programs packed in .artifacts/guest-programs embedded in the engine, and check what each was built from
	mkdir -p .artifacts/bun/darwin-arm64
	$(STRIKE) bun-darwin-arm64 .artifacts/bun/darwin-arm64/runtime
	$(call door-signed,.artifacts/door/darwin-arm64.door)
	$(call guard-signed,.artifacts/door/darwin-arm64.supervise)
	$(call shipped,bun-darwin-arm64,.artifacts/bun/darwin-arm64,engine:app/engine/engine.bin.ts,$(GUESTS))
	$(call shipped,bun-darwin-arm64,.artifacts/bun/darwin-arm64,spwn:app/cli/spwn.bin.ts)
	$(GUARD) .artifacts/door/darwin-arm64.supervise .artifacts/bun/darwin-arm64
	$(call signed,.artifacts/bun/darwin-arm64/engine)
	$(call cli-signed,.artifacts/bun/darwin-arm64/spwn)

# invariant: an engine built on a Mac is signed by the identity SPWN_SIGNING_IDENTITY names, with the one identifier
# `<id>.engine`, the channel's id, when it names a code-signing identity of the keychain search list: "Spwn Dev", whose key lives
# in a keychain of the macOS build VM alone (PLAN-TS amendments 90 and 93). A keychain item holds a read to its keeper's
# designated requirement, that identifier and that certificate, so each later build of the identity opens what an
# earlier one kept, and another program cannot read the item directly. The signature asks for the hardened runtime
# with the engine's entitlements, `app/engine/engine.entitlements`: its JIT alone, never memory that runs unsigned, a
# library of another signer, so the door it embeds is signed by the same identity first (`door-signed`), nor the
# variables of dyld, so a library a program of the same user names in DYLD_INSERT_LIBRARIES is not loaded into the engine (PLAN-TS
# amendment 94; what is left open is the README's "Known security limits"). A program that still names a switch of Bun
# is refused before any signature, since the identity is what an item trusts. Otherwise, and on any other host, the
# build stays ad hoc and says so in one line, and what it keeps answers every other build `keychain.untrusted`. With no
# SPWN_SIGNING_IDENTITY, a Mac whose HOME holds the build VM's signing keychain, where the owner deposits the Developer
# ID, signs by its Developer ID Application identity (`specs/shipped/__setup__/keychain.ts`).
#
# invariant: a Mac whose HOME holds that keychain never signs ad hoc: whatever SPWN_SIGNING_IDENTITY says, an identity
# that resolves to none the keychain search list holds stops the build, so no part of a bundle is left ad hoc beside the
# Developer ID, nor by a stale name left in the environment (plan amendments 128 (b) and 132).
define identity
identity="$$SPWN_SIGNING_IDENTITY"; held=; if [ "$$(uname -s)" = Darwin ] && [ -s "$$HOME/Library/Keychains/spwn-signing.keychain-db" ]; then held="$$HOME/Library/Keychains/spwn-signing.keychain-db"; fi; if [ "$$(uname -s)" = Darwin ] && [ -z "$$identity" ]; then identity=$$(bun specs/shipped/__setup__/keychain.ts "$$HOME") || exit 1; fi; if [ "$$(uname -s)" != Darwin ] || [ -z "$$identity" ] || ! /usr/bin/security find-identity -p codesigning | grep -qF -e "\"$$identity\"" -e ") $$identity "; then if [ -n "$$held" ]; then echo "refused: $$held is held, and the identity resolves to none the keychain search list holds, whatever SPWN_SIGNING_IDENTITY says, so nothing is signed rather than signed ad hoc" >&2; exit 1; fi; identity=; fi
endef

define signed
@bun specs/shipped/__setup__/sealed.ts $(1)
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.engine" --options runtime --entitlements app/engine/engine.entitlements $(1); else echo "ad hoc: $(1) is signed by no identity, so no other build opens what it keeps in the keychain, nor it theirs; SPWN_SIGNING_IDENTITY names one of the keychain search list, \"Spwn Dev\""; fi
endef

# invariant: the command line the bundle ships beside its engine, `Resources/bin/spwn`, the program the window's
# terminal and command run, is signed by the engine's identity under the hardened runtime, with its JIT alone
# (`app/cli/spwn.entitlements`) and an identifier of its own, `<id>.cli`, so a keychain item the engine keeps,
# which trusts the engine's identifier, never opens to it. A command line that still names a switch of Bun is refused
# before any signature, as the engine is (QA-FINAL's N1).
define cli-signed
@bun specs/shipped/__setup__/sealed.ts $(1)
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.cli" --options runtime --entitlements app/cli/spwn.entitlements $(1); else echo "ad hoc: $(1) is signed by no identity; SPWN_SIGNING_IDENTITY names one of the keychain search list, \"Spwn Dev\""; fi
endef

# invariant: the door an engine embeds is signed by the engine's own identity before the engine is built from it, and
# its sum written again, since the engine carries that sum: under the hardened runtime, library validation loads no
# library of another Team ID than the program's, the door included, and the engine asks no entitlement that would let
# one in (PLAN-TS amendment 118, SMOKE-REAL's second run, S1). With no identity the door stays as its linker signed it,
# ad hoc, as the engine then is.
define door-signed
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.door" --options runtime $(1) && $(call door-sum,$(1)); fi
endef

# invariant: the guard the engine ships beside it, `spwn-supervise`, is signed by the same identity before the engine
# is built, and its sum written again, since the engine carries that sum and holds the guard's bytes to it: a bundle
# signed by the Developer ID carries no ad hoc program inside it (plan amendment 128 (b), QA-REAL's N4).
define guard-signed
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.supervise" --options runtime $(1) && $(call door-sum,$(1)); fi
endef

# invariant: the desktop's application is signed whole by the engine's identity, under the hardened runtime and the
# identifier its Info.plist names, once the engine inside it is signed: with no `--deep`, so each program inside keeps
# its own signature and the bundle's seals them (plan amendments 111 and 125). With no identity it is signed whole ad
# hoc, the same way with no `--deep`, after the last edit a build made to the bundle (its Info.plist's sentence, plan
# amendment 191): Tauri's ad hoc signature seals the bundle as Tauri wrote it, so a bundle edited after it is one
# `codesign --verify` refuses. Signed by an identity, the bundle, its engine, its guard and its command line are read
# back and each must carry a TeamIdentifier, or the build stops (plan amendment 128 (b), QA-FINAL's N1).
define app-signed
@$(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --options runtime $(1) || exit 1; for part in $(1) $(1)/Contents/Resources/bin/spwn-engine $(1)/Contents/Resources/bin/spwn-supervise $(1)/Contents/Resources/bin/spwn; do team=$$(/usr/bin/codesign -dv "$$part" 2>&1 | sed -n 's/^TeamIdentifier=//p'); if [ -z "$$team" ] || [ "$$team" = "not set" ]; then echo "refused: $$part carries no TeamIdentifier inside an application signed by $$identity" >&2; exit 1; fi; echo "TeamIdentifier=$$team $$part"; done; else /usr/bin/codesign --force -s - $(1) || exit 1; echo "ad hoc: $(1) is signed whole ad hoc, by no identity; SPWN_SIGNING_IDENTITY names one of the keychain search list"; fi
endef

sign: ## Sign PROGRAM=<engine built>, as make darwin signs its engine, and DOOR=<door> before an engine embeds it, as make darwin signs its door: by SPWN_SIGNING_IDENTITY on a Mac whose keychain search list holds it, ad hoc otherwise
	@test -n "$(PROGRAM)$(DOOR)$(CLI)" || { echo "refused: make sign is given PROGRAM=<the engine built>, DOOR=<the door an engine embeds>, or CLI=<the command line built>" >&2; exit 2; }
	$(if $(DOOR),$(call door-signed,$(DOOR)))
	$(if $(PROGRAM),$(call signed,$(PROGRAM)))
	$(if $(CLI),$(call cli-signed,$(CLI)))

sign-app: ## Sign APP=<the desktop's .app> whole, by the identity make darwin signs its engine with, ad hoc where the Mac holds none
	@test -n "$(APP)" || { echo "refused: make sign-app is given APP=<the desktop's .app>" >&2; exit 2; }
	$(call app-signed,"$(APP)")

# invariant: what no Linux bench runs, on a Mac alone: bun test of the members on Bun, the oracle's Go tests on darwin
# (the tests of macOS alone among them, until the Go goes), the stories of the command line, the Rust of the door and
# of the desktop's native part, the stories of its menu bar, and the system brick's tests through the door that ships.
# Each suite is its own target, so `make -k mac` runs all six and fails when one is red; what a run builds goes under
# .artifacts. It runs in a virtual Mac alone, which the kernel says by `kern.hv_vmm_present`: never on a Mac a person
# uses, whose account the keychain's test and the system's own programs would reach. The six run one after the other:
# `mac-door` puts the shipped door where `mac-test` reads the Mac's own.
.NOTPARALLEL: mac
mac: mac-test oracle-mac-go mac-door mac-stories mac-native mac-menubar ## In a macOS VM only, the macOS build VM: bun test, the oracle's darwin Go tests, the door that ships, the CLI stories, cargo test of the door and of the native part, the menu bar's stories

mac-host:
	@test "$$(uname -s)" = Darwin || { echo "refused: make mac runs on macOS, and this host is $$(uname -s)" >&2; exit 2; }
	@test "$$(sysctl -n kern.hv_vmm_present 2>/dev/null)" = 1 || { echo "refused: make mac runs in a virtual Mac, and this Mac is no virtual machine" >&2; exit 2; }

mac-test: mac-host bun door ## On a Mac: bun test of the members on Bun, through the door built there
	$(ROUTE) test $(VITEST_ONLY) $(BUN_TESTS)

mac-door: mac-host bun door ## On a Mac: the system brick's bun test through the door that ships, linked on a Linux bench and copied to .artifacts/door/shipped
	@test -f $(DOOR_SHIPPED)/darwin-arm64.door && test -f $(DOOR_SHIPPED)/darwin-arm64.door.sha256 && test -f $(DOOR_SHIPPED)/tree || { echo "refused: $(DOOR_SHIPPED)/ holds no door: copy that folder from the Linux bench where make door ran, at this commit" >&2; exit 2; }
	@test -z "$$(git status --porcelain --untracked-files=all -- $(DOOR))" || { echo "refused: $(DOOR) in this clone differs from its commit, so the door in $(DOOR_SHIPPED)/ cannot be said to be built from it" >&2; exit 2; }
	@test "$$(cat $(DOOR_SHIPPED)/tree)" = "$$(git rev-parse HEAD:$(DOOR))" || { echo "refused: the door in $(DOOR_SHIPPED)/ was built from $(DOOR) at $$(cat $(DOOR_SHIPPED)/tree), and this clone holds $$(git rev-parse HEAD:$(DOOR))" >&2; exit 2; }
	@! cmp -s $(DOOR_SHIPPED)/darwin-arm64.door $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib || { echo "refused: the door in $(DOOR_SHIPPED)/ is the one this Mac linked, not the one a Linux bench did" >&2; exit 2; }
	cp $(DOOR_SHIPPED)/darwin-arm64.door $(DOOR_SHIPPED)/darwin-arm64.door.sha256 $(DOOR_BUILT)/
	$(ROUTE) test ./core/engine/system; ran=$$?; cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib $(DOOR_BUILT)/darwin-arm64.door; $(call door-sum,$(DOOR_BUILT)/darwin-arm64.door); exit $$ran

oracle-world: bun ## In tmp-bench3 or tmp-desktop1-build alone: the Go oracle built as it ships, its engine on a bin of emulated programs, and the device's fingerprints against the real ssh-keygen
	bun test $(GUEST_TESTS)

# invariant: the cell tier on Linux: every suite of a cell specification and the cell's own rules, each test in a cell
# of its own on a marked Linux guest, by `packages/test/cell/src/linux/real.sh`, which builds the init, begins a run and
# ends it however the run ends; PATHS narrows it to a brick, WORKERS and SOAK say how many cells at once and rounds.
# Every other target leaves the cell's rules by their path above, and the router names the cell suites.
real: bun door ## On a marked Linux guest alone: every test of a cell specification, each in a cell of its own, PATHS=<paths> WORKERS=<n> SOAK=<n> REPORT=<JUnit file of the cells that passed>
	bash packages/test/cell/src/linux/real.sh $(PATHS)
# invariant: the contract tier on macOS: every suite of a contract specification, in a virtual Mac alone, between two
# sweeps that remove every folder and launchd label of the contract tier, so a run killed even by kill -9 leaves nothing
# to the next; the door is built first, since a suite of the system brick runs the guard it builds.
mac-real: mac-host bun door ## In a macOS VM only: every contract suite, each chain with a folder, a keychain file and a launchd label of its own under the run's token
	bash packages/test/cell/src/macos/mac-real.sh

kernel-cases: bun door ## In tmp-bench3, tmp-bench4 or tmp-desktop1-build alone: every kernel case and the system brick's tests on the real kernel, the door built here
	$(ROUTE) test $(KERNEL_CASES)

kernel-fuzz-long: bun door ## On demand, in a marked guest alone: the kernel fuzz over COUNT=<n> seeds (10000) from SEED=<first> (100001)
	mkdir -p .artifacts/kernel-fuzz
	echo "$(or $(COUNT),10000) $(or $(SEED),100001)" > .artifacts/kernel-fuzz/long
	bun test --timeout 86400000 ./specs/port/kernel/fuzz.guest.test.ts; status=$$?; rm -rf .artifacts/kernel-fuzz; exit $$status

# invariant: the owner's target fleet, the setup college's part 4, is judged on demand alone and red on purpose: validated
# and planned through the program on the fake Ubuntu and the fake macOS, every run printed, each refusal with what it
# said; that list is the backlog of the setup lots. No test reads the fixture, so `make test` never runs it.
fleet-target: bun door ## On demand: the owner's target fleet validated and planned on both fake systems; what refuses it is the setup backlog
	bun app/engine/specs/whole/fleet/__setup__/target.ts

library-target: bun door ## On demand: the Library's five launch jobs validated and planned on both fake systems; what refuses them is the setup backlog
	bun app/engine/specs/whole/fleet/__setup__/target.ts library

# invariant: the differential holds the port's engine, built for the system it runs on, to the oracle's: both in a
# world of their own, in a marked guest alone, asked the same lines. ORACLE says how the oracle is had: `built` (the
# Go as it ships), `record` (built, its answers frozen into the fixture and `specs/port/compared.txt` written again),
# or `frozen` (the fixture alone, once the Go is gone). The word is handed to the test in a file, removed after.
port-differential: bun door oracle-shared ## In tmp-bench3 or tmp-desktop1-build alone: the port's engine and the oracle's asked the same lines, ORACLE=built|record|frozen
	@case "$(or $(ORACLE),built)" in built|record|frozen) ;; *) echo "refused: ORACLE is built, record or frozen, not $(ORACLE)" >&2; exit 2;; esac
	mkdir -p .artifacts/port
	$(STRIKE) host .artifacts/port/runtime
	$(call door-signed,.artifacts/door/$(HOST_DOOR).door)
	@$(CHANNELED)
	bun build --compile $(SEALED) $(BAKED) --compile-executable-path=.artifacts/port/runtime --outfile=.artifacts/port/engine app/engine/engine.bin.ts
	$(GUARD) .artifacts/door/$(HOST_DOOR).supervise .artifacts/port
	$(call signed,.artifacts/port/engine)
	echo "$(or $(ORACLE),built)" > .artifacts/port/oracle
	bun test $(PORT_GUEST); ran=$$?; rm -f .artifacts/port/oracle; exit $$ran

# invariant: the proofs that the link's ssh transport, `ssh2` on Bun, meets the Go link's own door, dial and agent, and a
# real sshd, run in a marked guest alone, on Linux and on macOS, and on every change of `ssh2` or of Bun (the record
# 028's condition 2): `run.sh` asks first whether the guest is marked, makes the throwaway keys, the Go door, the sshd and
# the world file the tests read, and removes them however the run ends. Its tests are `*.guest.test.ts`, which no other
# target runs; a guest with no Go is handed the driver built elsewhere, by ORACLE_PROGRAM.
port-ssh: bun oracle-shared ## In tmp-bench3, tmp-bench4 or tmp-desktop1-build alone: ssh2 on Bun against the Go link's door, dial and agent and a real sshd
	mkdir -p .artifacts/port/ssh-settle
	bash specs/port/ssh-settle/run.sh $(SSH_DRIVER) $(CURDIR)/.artifacts/port/ssh-settle/world.json bun test ./specs/port/ssh-settle

# invariant: the stories of the command line, unchanged, run against the TypeScript program: a marker under
# .artifacts/port tells the stories' global setup to build `app/cli/spwn.bin.ts` for the length of the run, and is
# removed by a trap when the run ends, however it ends; the targets that run the stories as the Go ships them remove
# it first, so a run that was killed leaves no marker to build the TypeScript program under them. The runner's failures
# are the stories' own and never this target's; the report names each story, and `specs/port/stories-passing.txt` lists
# the story files that pass and tell more than `not-open`, which the target fails to find different from the run. The
# list's line count is a floor of `specs/architecture/ceilings.txt`.
port-stories: bun ## The stories of the command line run against the TypeScript program: pass or fail of each, and the list of the passing story files
	mkdir -p .artifacts/port
	rm -f .artifacts/port/stories.json
	trap 'rm -f .artifacts/port/stories-build' EXIT INT TERM; echo typescript > .artifacts/port/stories-build; pnpm --filter @spwn/cli exec vitest --run --reporter=json --outputFile=$(CURDIR)/.artifacts/port/stories.json || true
	bun specs/port/__setup__/stories-run.ts .artifacts/port/stories.json specs/port/stories-passing.txt $(CURDIR)

# invariant: a zone meets the gate of a layer when each of its Go tests has a twin that ran, passed and asserted in a test
# file of its brick (read from the JUnit report of `bun test` of the zone, never from the text of a test), or a line of
# untranslated.txt, or a row of divergences.md; its bun test is green, each of its calls is declared by the port or owed,
# the differential is green for the calls it compares, each asked an input the oracle answered, the replay of the recordings against
# the port's engine is green, and no ceiling is raised. It answers `matches` and exits 0, or `does not match` naming
# what is missing and exits 1 (make reports it as 2).
port-layer: bun door ## Whether a zone meets the gate of a layer, LAYER=<zone> as core/kernel; MACOS=<JUnit report of bun test ./<zone> run from the root of a clone in the macOS VM> counts the twins of Go tests of macOS alone
	@test -n "$(LAYER)" || { echo "refused: LAYER is the zone to judge, as make port-layer LAYER=core/kernel" >&2; exit 2; }
	bun specs/port/__setup__/layer-run.ts $(LAYER) $(if $(MACOS),--macos=$(MACOS)) $(VITEST_ONLY)

port-lots: bun ## The lots a ledger of the port may name, written from the plan and its merges: PLAN=<PLAN-TS file> MERGED=<MERGED.md>
	@test -f "$(PLAN)" && test -f "$(MERGED)" || { echo "refused: PLAN and MERGED name the plan and the list of its merges" >&2; exit 2; }
	bun specs/port/__setup__/plan.ts "$(PLAN)" "$(MERGED)"

kit-fuzz-long: bun oracle-shared ## On demand: the fake systems kit against the Go kit over 300,000 seeded sequences, SEED=<first seed>
	mkdir -p .artifacts/kit-fuzz
	cd $(LEGACY_GO)/specs/port/kit-fuzz/driver && go run -mod=mod . -seed $(or $(SEED),100001) -n 300000 -kit $(CURDIR)/$(SYSTEMS_HOME) -out $(CURDIR)/.artifacts/kit-fuzz/long.jsonl
	bun test ./packages/test/specs/oracle/fuzz; status=$$?; rm -rf .artifacts/kit-fuzz; exit $$status

mac-stories: mac-host ## On a Mac: the stories of the command line
	rm -f .artifacts/port/stories-build
	pnpm --filter @spwn/cli run test

mac-native: mac-host door-test ## On a Mac: cargo test of the door, then of the desktop's native part, the menu bar's Swift built with it
	pnpm --filter @spwn/desktop run build:next
	$(NAMED) && cd app/desktop/native && CARGO_TARGET_DIR=$(CURDIR)/.artifacts/desktop/target cargo test; ran=$$?; rm -rf gen; exit $$ran
	$(RELEASED_DEV)

# invariant: a release never carries the features of development, proved by a run and not by its words: the desktop's
# native part is built as the release with `dev`, and its build script must stop it, saying why.
RELEASED_DEV = mkdir -p .artifacts/desktop && words=$$(bun specs/shipped/__setup__/words.ts release) && eval "$$words" && (cd app/desktop/native && CARGO_TARGET_DIR=$(CURDIR)/.artifacts/desktop/target cargo build --features dev > $(CURDIR)/.artifacts/desktop/release-dev.log 2>&1; ran=$$?; rm -rf gen; exit $$ran) && { echo "refused: a release was built with the features of development (.artifacts/desktop/release-dev.log)" >&2; exit 2; }; grep -q 'a release never carries the features of development' .artifacts/desktop/release-dev.log || { echo "refused: the release with dev failed for another reason than its refusal (.artifacts/desktop/release-dev.log)" >&2; exit 2; }; echo "a release with dev was refused by build.rs"

mac-menubar: mac-host ## On a Mac: the menu bar's stories and the placements of its panel
	cd app/desktop/native/macos/menubar && swift run -c release --scratch-path $(CURDIR)/.artifacts/desktop/menubar-stories menubar-stories

mac-bundle: mac-host bun ## On a Mac, QA-REAL and SWITCH-REHEARSAL's, never mac-test's: build-next.sh and build-release.sh build and sign each channel's app, then the plist case reads both bundles and fails if one is missing
	sh app/desktop/specs/bench/build-next.sh
	sh app/desktop/specs/bench/build-release.sh
	bun test specs/shipped/plist/bundle.test.ts

# invariant: what the program weighs is a gate, on the programs built to ship, each measure held to its line of
# `specs/shipped/weight/budgets.txt`, whose numbers only fall (design/RESOURCES.md section 6): on Linux, the engine
# built for a marked guest's own system with both guests' programs embedded, and the command line, as `make darwin`
# builds them for macOS; on macOS, the programs inside the app of CHANNEL `build-app.sh` builds and signs, and the app.
# A measure above its budget, one that read nothing, and a budget no line names are red; the measures are written
# under .artifacts/weight.
WEIGHED := .artifacts/weight
WEIGHT  := bun specs/shipped/weight/__setup__/weight.ts
APP_BUILT = .artifacts/desktop/target/release/bundle/macos/$$SPWN_APP.app

weight-host:
	@test "$$(uname -s)" = Linux && test -f /var/tmp/spwn-proof-guest || { echo "refused: make weight runs on a marked throwaway Linux guest alone" >&2; exit 2; }

weight: weight-host bun door guest-programs ## On a marked Linux guest alone: the engine with the guests' programs embedded and the command line, built for this guest, weighed against specs/shipped/weight/budgets.txt
	mkdir -p $(WEIGHED)/linux-arm64
	$(STRIKE) bun-linux-arm64 $(WEIGHED)/linux-arm64/runtime
	$(call shipped,bun-linux-arm64,$(WEIGHED)/linux-arm64,engine:app/engine/engine.bin.ts,$(GUEST_FOLDER)/*.program.zst $(GUEST_FOLDER)/*.sha256)
	$(call shipped,bun-linux-arm64,$(WEIGHED)/linux-arm64,spwn:app/cli/spwn.bin.ts)
	$(GUARD) .artifacts/door/linux-arm64.supervise $(WEIGHED)/linux-arm64
	$(WEIGHT) linux $(WEIGHED)/linux-arm64/engine $(WEIGHED)/linux-arm64/spwn

mac-weight: mac-host bun ## In a macOS VM only: the app of CHANNEL built and signed by build-app.sh, the guests' programs a Linux bench packed into .artifacts/guest-programs embedded, its engine, command line and bundle weighed against specs/shipped/weight/budgets.txt
	@test -s $(GUEST_FOLDER)/linux-arm64.program.zst && test -s $(GUEST_FOLDER)/darwin-arm64.program.zst || { echo "refused: $(GUEST_FOLDER)/ holds no guests' programs: copy that folder from the Linux bench where make guest-programs ran, at this commit" >&2; exit 2; }
	sh app/desktop/specs/bench/build-app.sh $(CHANNEL)
	$(NAMED) && $(WEIGHT) macos "$(APP_BUILT)/Contents/Resources/bin/spwn-engine" "$(APP_BUILT)/Contents/Resources/bin/spwn" "$(APP_BUILT)"

build: guests skeleton-build ## The oracle: build the Go program, the guest's own programs embedded in it

# invariant: each guest's program is this program built for the system of a guest and the arm64 of Apple silicon,
# with no guest's program inside it, and is laid beside the sum of its bytes, which the program it is embedded in holds
# it to before it ships it.
guests: oracle-shared ## The oracle: build the guest's own Go programs, linux and macOS on arm64, each beside its sum, into __legacy__/go/app/engine/guests
	find $(LEGACY_GO)/app/engine/guests -mindepth 1 ! -name .gitkeep -delete
	mkdir -p .artifacts/guests
	cd $(LEGACY_GO) && GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -o $(CURDIR)/.artifacts/guests/linux-arm64 ./app/cli
	sh $(UNPROVED) $(CURDIR)/.artifacts/guests/linux-arm64
	cd $(LEGACY_GO) && GOOS=darwin GOARCH=arm64 go build -o $(CURDIR)/.artifacts/guests/darwin-arm64 ./app/cli
	sh $(UNPROVED) $(CURDIR)/.artifacts/guests/darwin-arm64
	for guest in linux-arm64 darwin-arm64; do cp .artifacts/guests/$$guest $(LEGACY_GO)/app/engine/guests/$$guest && shasum -a 256 $(LEGACY_GO)/app/engine/guests/$$guest | cut -d' ' -f1 > $(LEGACY_GO)/app/engine/guests/$$guest.sha256; done

skeleton-build: oracle-shared ## The oracle: build the specimen Go binary into .artifacts/go/spwn
	cd $(LEGACY_GO) && go build -o $(CURDIR)/.artifacts/go/spwn ./app/cli
	sh $(UNPROVED) $(CURDIR)/.artifacts/go/spwn

# invariant: a real run writes what it attested where the oracle reads it, under $(LEGACY_GO); the cases, the rows and the
# pending list are the root's, so what the run left there is written back to the root by `oracle-back`, pass or fail.
systems-real: oracle-shared ## The oracle: attest the fake systems on a real one, in a throwaway guest deleted pass or fail: SYSTEM=ubuntu-24.04|macos [ONLY=<program>] MACHINES=<today's engine> [NAME=<guest>]
	cd $(LEGACY_GO) && go run ./specs/systems/real run -system "$(SYSTEM)" -only "$(ONLY)" -machines "$(MACHINES)" -name "$(NAME)"; ran=$$?; \
	cd $(CURDIR) && $(MAKE) --no-print-directory oracle-back || exit 1; exit $$ran

# invariant: what a real run left of the systems' data under $(LEGACY_GO), its Go aside, is the root's again: a file it
# wrote or changed is copied to the same path at the root, and a file of the root it removed is removed. A copy that
# holds no rows of attestation is no run's, and is refused before the root loses anything.
SYSTEMS := programs attested pending.txt

oracle-back: ## The oracle: write back to the package's data the systems' data a real run left under __legacy__/go, removals included
	@test -d $(LEGACY_GO)/specs/systems/attested || { echo "refused: $(LEGACY_GO)/specs/systems/attested holds no copy of the rows, so no run left anything to write back" >&2; exit 2; }
	(cd $(LEGACY_GO)/specs/systems && find $(SYSTEMS) -type f ! -name '*.go') | while read -r one; do mkdir -p "$$(dirname "$(SYSTEMS_HOME)/$$one")" && cp "$(LEGACY_GO)/specs/systems/$$one" "$(SYSTEMS_HOME)/$$one" || exit 1; done
	(cd $(SYSTEMS_HOME) && find $(SYSTEMS) -type f ! -name '*.go') | while read -r one; do test -e "$(LEGACY_GO)/specs/systems/$$one" || rm "$(SYSTEMS_HOME)/$$one" || exit 1; done

sshd-story: oracle-shared ## A guest reached under its pinned host key, its program kept, and the owner's OpenSSH let in through Spwn's agent to a pinned host alone, against a real sshd in a throwaway container removed pass or fail: a Linux bench with docker, no ssh agent
	bash specs/adapters/sshd/story.sh

# invariant: the clean before the copy names each path it removes, and each under $(LEGACY_GO): a list read empty, or one
# path that climbs out, is refused before git runs, since `git clean -X` with no path removes every ignored file of the
# checkout. The effects the store keeps in TypeScript beside its manifests are the port's, so the copy leaves them out:
# the oracle embeds the same bytes it embedded when it was frozen. The ground `git/identified` is the port's too: the
# Go proofs name every ground a case lays, and none of its cases lays that one. A file of the data the port changed
# after the freeze is kept in git under $(LEGACY_GO) at its frozen bytes, and set back after the copy, so the oracle
# still embeds what it embedded when it was frozen (the store's Ubuntu 24.04 image, pinned by plan amendment 112).
oracle-shared: ## The oracle: copy the data it reads from the root, each path of __legacy__/go/.gitignore, to the same path under it
	$(if $(strip $(SHARED)),,$(error refused: no path to share was read from $(LEGACY_GO)/.gitignore, and git clean runs only on the paths it names))
	$(if $(findstring ..,$(SHARED)),$(error refused: a path to share climbs out of $(LEGACY_GO): $(SHARED)))
	mkdir -p $(dir $(FROZEN_STORE))
	git ls-tree -r --name-only $(FROZEN_AT) -- store/plugins/ store/images/ | LC_ALL=C sort > $(FROZEN_STORE)
	test -s $(FROZEN_STORE) || { echo "refused: the store at the frozen commit $(FROZEN_AT) was not read" >&2; exit 2; }
	git clean -fdqX -- $(addprefix $(LEGACY_GO)/,$(SHARED))
	$(foreach one,$(SHARED),mkdir -p $(LEGACY_GO)/$(dir $(one)) && cp -R $(call sharedfrom,$(one)) $(LEGACY_GO)/$(dir $(one)) &&) true
	git show $(FROZEN_AT):$(FROZEN_INSTALL) > $(LEGACY_GO)/$(FROZEN_INSTALL)
	find $(LEGACY_GO)/store -name '*.ts' -delete
	cd $(LEGACY_GO) && find store/plugins store/images -type f | LC_ALL=C sort | LC_ALL=C comm -23 - $(FROZEN_STORE) | tr '\n' '\0' | xargs -0r rm -f --
	find $(LEGACY_GO)/store/plugins -type d -empty -delete
	rm -f $(FROZEN_STORE)
	rm -rf $(LEGACY_GO)/specs/systems/programs/git/cases/__fixtures__/identified
	git ls-files -z -- $(addprefix $(LEGACY_GO)/,$(SHARED)) | xargs -0r git checkout --

oracle-fix: ## The oracle: gofmt
	cd $(LEGACY_GO) && gofmt -w $(FOLDERS)

oracle-lint: oracle-darwin ## The oracle: gofmt, go vet, the build for macOS
	@cd $(LEGACY_GO) && { test -z "$$(gofmt -l $(FOLDERS))" || { gofmt -l $(FOLDERS); exit 1; }; }
	cd $(LEGACY_GO) && go vet $(GO)

oracle-test: oracle-shared ## The oracle: every test of the Go module but the retired structural rules
	cd $(LEGACY_GO) && go test -count=1 -skip '$(RETIRED)' $(call tested,$(GO))

oracle-check: oracle-lint oracle-test ## The oracle: the Go half of what `make check` was before the port

oracle-skeleton: oracle-darwin ## The oracle: gofmt, vet, the build for macOS, every test but the retired structural rules
	@cd $(LEGACY_GO) && { test -z "$$(gofmt -l $(FOLDERS))" || { gofmt -l $(FOLDERS); exit 1; }; }
	cd $(LEGACY_GO) && go vet $(GO)
	cd $(LEGACY_GO) && go test -count=1 -skip '$(RETIRED)' $(call tested,$(GO))

oracle-darwin: oracle-shared ## The oracle: build and vet the module for macOS on arm64, from whatever host runs it
	cd $(LEGACY_GO) && $(DARWIN) go build $(GO)
	cd $(LEGACY_GO) && $(DARWIN) go vet $(GO)

oracle-mac-go: mac-host oracle-shared ## The oracle, on a Mac: every Go test of the module but the retired structural rules, the darwin-only ones among them
	cd $(LEGACY_GO) && go test -count=1 -skip '$(RETIRED)' $(call tested,./...)
