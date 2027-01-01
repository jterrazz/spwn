.DEFAULT_GOAL := help

# invariant: the repository is one pnpm workspace whose zones are its members, the program's on the one Bun of
# `.bun-version`, written in TypeScript with the native corner's Rust and Swift.

# invariant: every Bun target runs the Bun `.bun-version` pins and refuses any other before it runs anything; a
# program it builds is refused, before anything else reads it, when the metafile of its build names a file of a
# `specs/` folder or a `fake/` among its inputs, or cannot be read.
BUN_VERSION := $(shell cat .bun-version)
SHIPPED     := bun specs/shipped/__setup__/check.ts
PROGRAMS    := engine:apps/engine/engine.bin.ts spwn:apps/cli/spwn.bin.ts

# invariant: `bun test` runs the members on Bun, each named here; the members vitest runs are left to `pnpm -r --no-sort run test`,
# among them the ones nested in a zone of Bun, which `bun test` leaves by their paths, each as pnpm-workspace.yaml lists it.
# They run unsorted: the core and the extensions need each other to test, and a sorted run refuses that cycle.
BUN_TESTS   := ./packages/core ./packages/primitives ./packages/extensions ./store ./apps/engine ./apps/cli ./packages/test ./specs
VITEST_ONLY := --path-ignore-patterns='packages/test/specs/oracle/attest/*.guest.test.ts' --path-ignore-patterns='packages/test/cell/src/linux/__tests__/**' --path-ignore-patterns='specs/shipped/hardened/**' --path-ignore-patterns='specs/adapters/ssh2/*.guest.test.ts' --path-ignore-patterns='specs/emulated/kernel/*.guest.test.ts' --path-ignore-patterns='specs/adapters/ssh-keygen/**' --path-ignore-patterns='specs/adapters/security/**' --path-ignore-patterns='specs/adapters/store/**' --path-ignore-patterns='specs/shipped/plist/bundle.test.ts' --path-ignore-patterns='apps/cli/specs/stand-in/ended/bounded.test.ts'

# invariant: the door is the one native code the engine loads, `packages/native/door`, a Rust library built into an addon of
# Node-API per system, which a program built by Bun embeds for its target alone. A Linux bench builds both: its own,
# and the one for macOS, linked by the `rust-lld` rustup ships against the list of the system's calls the door may
# make, `packages/native/door/darwin/libSystem.tbd`, with no SDK of macOS. A Mac builds its own with the system's linker.
#
# invariant: the door that ships is the one a Linux bench linked, so a Mac must load that one and not only its own.
# No Mac can link it and no VM reaches a bench: `make door` on the bench leaves it in `.artifacts/door/shipped/`
# beside `tree`, the name git gives `packages/native/door` at the commit it was built from, `make guest-programs` leaves the
# guest's program for Linux there too, and that folder is copied to the
# same path of the clone in the macOS VM, by scp, as the bundle of the tree is. `make mac-door` refuses a folder
# that is missing, a door that is the Mac's own, and one built from another `packages/native/door` than the clone holds, a
# change not committed on either side included: `tree` says `uncommitted` when the bench built from one.
#
# invariant: each door is written with its sha256 beside it, `<door>.sha256`, which the program embeds with the door
# and holds the door's bytes to before it writes them anywhere to load them (`packages/core/engine/system`'s `placed.ts`).
#
# invariant: the crate's one program, the guard each confirmed step runs under as root, is built beside the door for
# the same systems, `<system>.supervise` with its sha256, which the program carries and holds the guard's bytes to
# before each step (`packages/core/engine/system`'s real `kernel.ts`). It ships beside the engine, as `spwn-supervise` in the
# engine's folder, where the child of a plan resolves it from its own program's real path: `make darwin` and
# `make host-engine` place it there by `$(GUARD)`, read back and held to the sum the engine carries.
GUARD       := bun specs/shipped/__setup__/guard.ts
HOST_DOOR   := $(if $(filter Darwin,$(shell uname -s)),darwin-arm64,linux-arm64)
DOOR_CRATE  := packages/native/door
DOOR_SUM    := $(if $(filter Darwin,$(shell uname -s)),shasum -a 256,sha256sum)
door-sum     = $(DOOR_SUM) $(1) | cut -c1-64 > $(1).sha256
DOOR_BUILT  := .artifacts/door
DOOR_SHIPPED := $(DOOR_BUILT)/shipped
DOOR_CARGO  := CARGO_TARGET_DIR=$(CURDIR)/$(DOOR_BUILT)/target cargo
DOOR_LINUX  := aarch64-unknown-linux-gnu
DOOR_DARWIN := aarch64-apple-darwin
DOOR_CROSS  := CARGO_TARGET_AARCH64_APPLE_DARWIN_LINKER=rust-lld CARGO_TARGET_AARCH64_APPLE_DARWIN_RUSTFLAGS="-C linker-flavor=ld64.lld"

# invariant: the proofs held to a real program of the system run in a marked throwaway guest alone (tmp-bench4,
# tmp-desktop1-build), by their own target: the device's fingerprints held to the real ssh-keygen, and the vault's
# keychain held to the real keychain through the door in keychains of the run's own home, which only such a guest may
# reach. Every other target leaves them by their path above.
GUEST_TESTS := ./specs/adapters/ssh-keygen ./specs/adapters/security

# invariant: the kernel cases are tier C: each behaviour of a verb of the kernel, run on the real kernel in a temporary
# folder of its own, in a marked throwaway guest alone (tmp-bench3, tmp-bench4, tmp-desktop1-build), by their own
# target, and on the emulated kernel of the guest's system beside it, with the differential kernel fuzz; their tests are
# `*.guest.test.ts`, which every other target leaves by their path above, and it runs `cases.test.ts` and `fuzz.test.ts`,
# the same cases on the emulated kernels of both systems. It runs the system brick's own tests too, through the router:
# its suites of a cell or a contract are named and left to `make real` and `make mac-real`.
KERNEL_CASES := ./specs/emulated/kernel ./packages/core/engine/system
UNSEEN := packages/core/engine/system/specs/system/unseen/unseen.test.ts
# value: the router: it runs the emulated suites with bun test and names each other suite with the target that runs it.
ROUTE        := bun packages/test/route/route.ts


.PHONY: help install build bun door door-test native-test guest-programs fix lint test test-bun test-members test-cli test-ran stories stories-played stories-ran check generate licenses bun-parts skeleton darwin sign sign-app mac mac-host mac-test mac-door mac-stories mac-native mac-menubar mac-bundle weight-host weight mac-weight guest-adapters guest-engine kernel-cases guest-unseen guest-sheet kernel-fuzz-long real mac-real host-engine hardened attest attest-mac attest-linux store-installs guest-ssh cli-stories memory-released channeled readiness fleet-target library-target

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
		(cd $(DOOR_CRATE) && $(DOOR_CARGO) build --quiet --release --locked --target $(DOOR_LINUX)) || exit 1; \
		(cd $(DOOR_CRATE) && $(DOOR_CROSS) $(DOOR_CARGO) build --quiet --release --locked --target $(DOOR_DARWIN)) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_LINUX)/release/libdoor.so $(DOOR_BUILT)/linux-arm64.door || exit 1; \
		$(call door-sum,$(DOOR_BUILT)/linux-arm64.door) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_LINUX)/release/spwn-supervise $(DOOR_BUILT)/linux-arm64.supervise || exit 1; \
		$(call door-sum,$(DOOR_BUILT)/linux-arm64.supervise) || exit 1; \
		mkdir -p $(DOOR_SHIPPED) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib $(DOOR_SHIPPED)/darwin-arm64.door || exit 1; \
		$(call door-sum,$(DOOR_SHIPPED)/darwin-arm64.door) || exit 1; \
		cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/spwn-supervise $(DOOR_SHIPPED)/darwin-arm64.supervise || exit 1; \
		$(call door-sum,$(DOOR_SHIPPED)/darwin-arm64.supervise) || exit 1; \
		{ test -z "$$(git status --porcelain --untracked-files=all -- $(DOOR_CRATE))" && git rev-parse HEAD:$(DOOR_CRATE) || echo uncommitted; } > $(DOOR_SHIPPED)/tree || exit 1;; \
	Darwin) \
		echo "cargo build --release --locked --target $(DOOR_DARWIN)"; \
		(cd $(DOOR_CRATE) && $(DOOR_CARGO) build --quiet --release --locked --target $(DOOR_DARWIN)) || exit 1;; \
	*) echo "refused: the door is built on Linux or on macOS, and this host is $$(uname -s)" >&2; exit 2;; \
	esac
	cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib $(DOOR_BUILT)/darwin-arm64.door
	$(call door-sum,$(DOOR_BUILT)/darwin-arm64.door)
	cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/spwn-supervise $(DOOR_BUILT)/darwin-arm64.supervise
	$(call door-sum,$(DOOR_BUILT)/darwin-arm64.supervise)

door-test: ## cargo test of the door, on the system that runs it: its verbs on real sockets and real folders of a temporary one
	$(NAMED) && cd $(DOOR_CRATE) && $(DOOR_CARGO) test --locked

fix: ## Repair what a fixer can: every fixer of the TypeScript toolchain
	pnpm run lint:fix

generate: bun ## Write what is generated by a script of the TypeScript: the emulator's reference, a page for each program and state, from its cases, its attested rows and its descriptions; the surface of each API, and the mark of the extension surface, its sha256, a build is told from another by; the command line's completion templates as one module; the store the engine carries as one module, a link refused; the acts the desktop's process lets through, from the pages of the program; the questions and the contributions the window imports, from the program's declarations; the `extension.yaml` of each extension, from its value
	bun packages/test/specs/__setup__/generate.ts
	bun specs/architecture/surface/__setup__/generate.ts
	bun specs/extensions/adapters/__setup__/generate.ts
	bun specs/extensions/manifest/__setup__/generate.ts
	pnpm --filter @spwn/cli run generate
	pnpm --filter @spwn/engine run generate
	bun packages/core/specs/core/marks/__setup__/marks.ts

licenses: bun ## The licenses of others the app carries, and the tables of their page, written from the lockfiles: needs cargo and the packages installed
	bun specs/shipped/licenses/__setup__/generate.ts
	pnpm run lint:fix

bun-parts: bun ## The licenses of the parts inside Bun, read from the sources of the version it pins, then `make licenses`: needs the network, git and cargo
	bun specs/shipped/licenses/__setup__/inside.ts
	$(MAKE) licenses

lint: bun darwin ## Every gate of the TypeScript toolchain, and the programs built for macOS
	pnpm run lint

test: door-test test-bun test-members test-cli ## Every test: cargo test of the door, bun test of the members on Bun, then each member vitest runs

# value: one part of a target's files, PART=2/4 the second of four, dealt by the seconds of `packages/test/route/seconds.txt`;
# with none the target runs them all. `make test-ran` and `make stories-ran` hold the parts of a run to be the whole.
DEALT = $(if $(PART),--part=$(PART))

test-bun: bun door ## bun test of the members on Bun, whole or PART=<i>/<n>
	$(ROUTE) test $(DEALT) $(VITEST_ONLY) $(BUN_TESTS)

test-members: ## The test script of each member vitest runs: every suite of theirs but the stories
	pnpm -r --no-sort run test

test-cli: bun door ## The stories of the command line that `specs/stories/passing.txt` lists, whole or PART=<i>/<n>
	rm -f .artifacts/cli-stories/whole
	$(if $(PART),dealt=$$($(ROUTE) deal $(DEALT) specs/stories/passing.txt) && )pnpm --filter @spwn/cli run test:stories --reporter=default --reporter=json --outputFile.json=$(CURDIR)/.artifacts/cli-stories/ran.json$(if $(PART), $$dealt)

test-ran: bun ## After the parts of `make test-bun` and `make test-cli`: refuse a file none of them ran, or two did, from their reports, .artifacts/parts/<part>/
	$(ROUTE) gathered .artifacts/parts specs/stories/passing.txt $(VITEST_ONLY) $(BUN_TESTS)

stories: stories-played stories-ran ## The desktop as a visitor meets it, in both browsers: its stories, each built state measured against the reference, and none left out

stories-played: ## The desktop's stories, whole or PART=<i>/<n>
	rm -rf .artifacts/desktop/stories
	$(if $(PART),dealt=$$($(ROUTE) deal $(DEALT) apps/desktop/specs/website) && )pnpm --filter @spwn/desktop run test:stories --reporter=default --reporter=json --outputFile.json=../../.artifacts/desktop/stories/$(if $(PART),part-$(subst /,-of-,$(PART)),whole).json$(if $(PART), $$dealt)

stories-ran: ## After `make stories-played`, whole or in parts: refuse a story, a reference or a test no report says passed
	pnpm --filter @spwn/desktop run test:stories:ran

check: lint test stories ## Everything of the TypeScript

memory-released: bun ## Refuse a release whose memory moved with no step: the stamp of this build must head the ledger of releases
	bun specs/architecture/memory/__setup__/released.ts

readiness: bun door ## What still stands between this tree and a release: every line owed, case only a closed Spwn answers, story counted nowhere, proof not run, failed or skipped (REPORTS=<JUnit files of make test and make real>) and generated file that drifted; red while one is left
	bun specs/architecture/readiness/__setup__/run.ts $(REPORTS)

skeleton: bun darwin door-test ## The TypeScript of the tree: the toolchain's gates, the programs built for macOS, the door's cargo test, the rules with their fixtures, every bun test
	pnpm run lint
	$(ROUTE) test $(VITEST_ONLY) $(BUN_TESTS)

# invariant: a program runs no code but its own. It reads no `bunfig.toml`, `.env`, `tsconfig.json` or `package.json` of
# the folder it is started in, which Bun would preload a file from. No module is left out of its bundle, since the
# program would ask its working folder and NODE_PATH for one as it runs: the patch of ssh2 takes away its `require` of
# `cpu-features`, asked only to order ciphers the link fixes itself. And it is built from a copy of the pinned Bun's
# runtime struck of the switches that run or write a file or open a debugger inside any program Bun built
# (`specs/shipped/__setup__/struck.ts` names them), and of the options of its JavaScript core: Bun reads them too early
# for the program to refuse, so the copy no longer asks its environment for one, and the check after each build refuses
# a program that does. Text is never made code as the program runs: `eval` and `new Function` throw.
SEALED = --no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig --no-compile-autoload-package-json --disallow-code-generation-from-strings
STRIKE := bun specs/shipped/__setup__/strike.ts

# value: the flags of a program built for the system the build runs on: its code compiled ahead to the processor's own,
# with no compiler left in it, and the parts of Bun it never uses taken out. Bun fails such a build rather than leave a
# module to its source. The struck runtime compiles it itself, since the compiler writes its own built-in modules into
# the program and another Bun's would name the switches again. It compiles for no system but its own, so a program for
# another keeps its source and the whole of Bun, since Bun reports what it takes out of a program compiled ahead alone:
# what a Linux bench builds for macOS proves that it builds, and never ships. Each program that ships is built on its
# own system, the guest's for Linux too (`guest-programs`, below).
AHEAD := --aot --trim
compiled = $(if $(filter bun-$(HOST_DOOR),$(1)),$(AHEAD))

# invariant: a build that takes parts of Bun out writes what it took beside the program, and the check after it refuses
# a part `specs/shipped/ahead/removed.txt` does not list, so a part Spwn could still ask for is read by a person at the
# build and is never found missing on somebody's Mac. A program that lacks a part and comes with no such report is
# refused by the same check, whoever built it. A build that fails says why without that list.
explained = $(if $(filter --aot,$(1)), --explain=trim > $(2).trim 2>&1 || { grep -v '^aot: trim: ' $(2).trim >&2; exit 1; })

# invariant: every program is built as one channel, CHANNEL=release or next (next unless named), baked in by the
# bundler, and every name it owns on a Mac is drawn from that word (`packages/core/kernel/program/channels.ts`); a word of
# no channel is refused before anything is built. The word is named on the command line of make alone: one a shell
# or a pipeline exported is refused, or a build of next would live in the release's space. A release is refused while
# a file of the tree still names a channel outside the table (`OWED`), so it never says a word of another's space.
ifneq ($(filter environment%,$(origin CHANNEL)),)
$(error refused: CHANNEL came from the environment, as $(CHANNEL); name it on the command line of make, CHANNEL=release or CHANNEL=next)
endif
CHANNEL ?= next
OWED = specs/architecture/channels/owed.txt
BAKED = --define 'SPWN_CHANNEL="$(CHANNEL)"'
# value: the commit and its day a program is built from, said by its --version; both are the commit's, so a build
# made again from it is the same.
BUILT = --define 'SPWN_BUILD="$(shell git rev-parse --short=10 HEAD 2>/dev/null) $(shell git log -1 --format=%cs 2>/dev/null)"'
ifneq ($(filter refs/tags/v%,$(value GITHUB_REF)),)
BUILT += --define "SPWN_VERSION=\"$${GITHUB_REF\#refs/tags/v}\""
endif
# value: what the program laid in a machine alone is built with: it asks the Mac through the door of its machine.
IN_GUEST = --define SPWN_GUEST=true
CHANNELED = case "$(CHANNEL)" in next) ;; release) if grep -q . $(OWED) 2>/dev/null; then echo "refused: a release is built once no file names a channel outside the table, and $(OWED) lists $$(grep -c . $(OWED))" >&2; exit 2; fi;; *) echo "refused: CHANNEL is release or next, not $(CHANNEL)" >&2; exit 2;; esac

channeled: ## Refuse a word of no channel, and a release while a file still names a channel outside the table
	@$(CHANNELED)

# invariant: the native parts take the channel's words from the build alone: every cargo build or test and every
# signature first evaluates them from the table (`specs/shipped/__setup__/words.ts`), which refuses a word of no
# channel, so the Rust's `env!` reads them and a build handed none fails; each part is signed under the channel's id.
NAMED = words=$$(bun specs/shipped/__setup__/words.ts $(CHANNEL)) && eval "$$words"

# invariant: a program carries the sums of the door and of the guard of its own system, read from beside them as it is
# built; a sum that is not there is baked as nothing, which no bytes match.
summed = --define "SPWN_DOOR=\"$$(cat .artifacts/door/$(1).door.sha256)\"" --define "SPWN_GUARD=\"$$(cat .artifacts/door/$(1).supervise.sha256)\""

# value: one program built for a target and checked at the line after, given the target, the folder, `<name>:<entry>`,
# the files it embeds by their own names, if any, and the defines it alone is built with, if any.
define shipped
@$(CHANNELED)
rm -f $(2)/$(word 1,$(subst :, ,$(3))) $(2)/$(word 1,$(subst :, ,$(3))).json $(2)/$(word 1,$(subst :, ,$(3))).trim
$(if $(filter --aot,$(call compiled,$(1))),$(2)/runtime,bun) build --compile $(if $(call compiled,$(1)),$(call compiled,$(1)) )$(SEALED) $(BAKED) $(BUILT) $(call summed,$(patsubst bun-%,%,$(1)))$(if $(5), $(5)) --compile-executable-path=$(2)/runtime --target=$(1) --metafile=$(2)/$(word 1,$(subst :, ,$(3))).json --outfile=$(2)/$(word 1,$(subst :, ,$(3))) $(word 2,$(subst :, ,$(3)))$(if $(strip $(4)), --asset-naming=[name].[ext] --loader=.zst:file --loader=.sha256:file $(strip $(4)))$(call explained,$(call compiled,$(1)),$(2)/$(word 1,$(subst :, ,$(3))))
$(SHIPPED) $(2)/$(word 1,$(subst :, ,$(3))) $(2)/$(word 1,$(subst :, ,$(3))).json$(if $(filter --aot,$(call compiled,$(1))), $(2)/$(word 1,$(subst :, ,$(3))).trim)

endef

# invariant: each guest's program is the command line built for the system of a guest and the arm64 of Apple silicon,
# from a runtime struck of its switches, checked at the line after its build like every program built to ship, then laid
# beside the sum of its bytes and compressed (`specs/shipped/__setup__/packed.ts`). The engine `make darwin` builds
# embeds what this folder holds, each file by its own name, and holds each program to its sum before it ships it
# (`apps/engine/guests.ts`); with nothing packed, the engine ships none. The command line embeds no guest. What is embedded is never read from the environment, only
# from that folder or a GUESTS given on the command line.
GUEST_FOLDER := .artifacts/guest-programs
GUESTS := $(wildcard $(GUEST_FOLDER)/*.program.zst $(GUEST_FOLDER)/*.sha256)
PACK := bun specs/shipped/__setup__/packed.ts

# value: one guest's program built for its system, checked, then packed beside its sum, given `<os>-<arch>`.
define guest
mkdir -p $(GUEST_FOLDER)/$(1)
$(STRIKE) bun-$(1) $(GUEST_FOLDER)/$(1)/runtime
$(call shipped,bun-$(1),$(GUEST_FOLDER)/$(1),spwn:apps/cli/spwn.bin.ts,,$(IN_GUEST))$(PACK) $(GUEST_FOLDER)/$(1)/spwn $(GUEST_FOLDER)/$(1)
endef

# invariant: the guest's program for Linux that ships is built on Linux, where it is compiled ahead and its check has a
# report to read, and never on a Mac. `make guest-programs` on Linux leaves it with what its check reads in
# `.artifacts/door/shipped/guest/<channel>/`, and on a Mac takes it from there, refused when missing, changed, or built
# from another commit, channel or tag (`specs/shipped/__setup__/handed.ts`), then checks it again before it is packed.
HANDED := $(DOOR_SHIPPED)/guest/$(CHANNEL)
HAND := bun specs/shipped/__setup__/handed.ts

define linux-guest-built
rm -rf $(HANDED)
$(call guest,linux-arm64)
$(HAND) lay $(HANDED) $(CHANNEL) $(GUEST_FOLDER)/linux-arm64/spwn
endef

define linux-guest-taken
$(HAND) take $(HANDED) $(CHANNEL) $(GUEST_FOLDER)/linux-arm64/spwn
$(SHIPPED) $(GUEST_FOLDER)/linux-arm64/spwn $(GUEST_FOLDER)/linux-arm64/spwn.json $(GUEST_FOLDER)/linux-arm64/spwn.trim
$(PACK) $(GUEST_FOLDER)/linux-arm64/spwn $(GUEST_FOLDER)/linux-arm64
endef

guest-programs: bun door ## Check and pack the guest's own program, the command line, for Linux and macOS on arm64, beside its sum into .artifacts/guest-programs, which make darwin then embeds in the engine; Linux builds both and leaves its own for a Mac in .artifacts/door/shipped, and a Mac builds its own and takes that one
	@$(CHANNELED)
	rm -rf $(GUEST_FOLDER)
	$(if $(filter linux-arm64,$(HOST_DOOR)),$(linux-guest-built),$(linux-guest-taken))
	$(call guest,darwin-arm64)

build: darwin ## Build the programs as they ship, as make darwin builds them: each for macOS on arm64, the door with it

darwin: bun door ## Build each program for macOS on arm64 from whatever host runs it, the guest programs packed in .artifacts/guest-programs embedded in the engine, and check what each was built from
	mkdir -p .artifacts/bun/darwin-arm64
	$(STRIKE) bun-darwin-arm64 .artifacts/bun/darwin-arm64/runtime
	$(call door-signed,.artifacts/door/darwin-arm64.door)
	$(call guard-signed,.artifacts/door/darwin-arm64.supervise)
	$(call shipped,bun-darwin-arm64,.artifacts/bun/darwin-arm64,engine:apps/engine/engine.bin.ts,$(GUESTS))
	$(call shipped,bun-darwin-arm64,.artifacts/bun/darwin-arm64,spwn:apps/cli/spwn.bin.ts)
	$(GUARD) .artifacts/door/darwin-arm64.supervise .artifacts/bun/darwin-arm64
	$(call signed,.artifacts/bun/darwin-arm64/engine)
	$(call cli-signed,.artifacts/bun/darwin-arm64/spwn)

# invariant: an engine built on a Mac is signed by the identity SPWN_SIGNING_IDENTITY names, with the one identifier
# `<id>.engine`, the channel's id, when it names a code-signing identity of the keychain search list: "Spwn Dev", whose key lives
# in a keychain of the macOS build VM alone. A keychain item holds a read to its keeper's designated requirement, that
# identifier and that certificate, so each later build of the identity opens what an earlier one kept, and another
# program cannot read the item directly. The signature asks for the hardened runtime with the engine's entitlements,
# `apps/engine/engine.entitlements`: its JIT alone, never memory that runs unsigned, a library of another signer, so the
# door it embeds is signed by the same identity first (`door-signed`), nor the variables of dyld, so a library a program
# of the same user names in DYLD_INSERT_LIBRARIES is not loaded into the engine (what is left open is the README's
# "Known security limits"). A program that still names a switch of Bun is refused before any signature, since the
# identity is what an item trusts. Otherwise, and on any other host, the build stays ad hoc and says so in one line, and
# what it keeps answers every other build `keychain.untrusted`. With no SPWN_SIGNING_IDENTITY, a Mac whose HOME holds
# the build VM's signing keychain, where the owner deposits the Developer ID, signs by its Developer ID Application
# identity (`specs/shipped/__setup__/keychain.ts`).
#
# invariant: a Mac whose HOME holds that keychain never signs ad hoc: whatever SPWN_SIGNING_IDENTITY says, an identity
# that resolves to none the keychain search list holds stops the build, so no part of a bundle is left ad hoc beside the
# Developer ID, nor by a stale name left in the environment.
define identity
identity="$$SPWN_SIGNING_IDENTITY"; held=; if [ "$$(uname -s)" = Darwin ] && [ -s "$$HOME/Library/Keychains/spwn-signing.keychain-db" ]; then held="$$HOME/Library/Keychains/spwn-signing.keychain-db"; fi; if [ "$$(uname -s)" = Darwin ] && [ -z "$$identity" ]; then identity=$$(bun specs/shipped/__setup__/keychain.ts "$$HOME") || exit 1; fi; if [ "$$(uname -s)" != Darwin ] || [ -z "$$identity" ] || ! /usr/bin/security find-identity -p codesigning | grep -qF -e "\"$$identity\"" -e ") $$identity "; then if [ -n "$$held" ]; then echo "refused: $$held is held, and the identity resolves to none the keychain search list holds, whatever SPWN_SIGNING_IDENTITY says, so nothing is signed rather than signed ad hoc" >&2; exit 1; fi; identity=; fi
endef

define signed
@bun specs/shipped/__setup__/sealed.ts $(1)
@$(NAMED) || exit 2; bun specs/shipped/__setup__/titled.ts $(1) "$$SPWN_APP"
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.engine" --options runtime --entitlements apps/engine/engine.entitlements $(1); else echo "ad hoc: $(1) is signed by no identity, so no other build opens what it keeps in the keychain, nor it theirs; SPWN_SIGNING_IDENTITY names one of the keychain search list, \"Spwn Dev\""; fi
endef

# invariant: the command line the bundle ships beside its engine, `Resources/bin/spwn`, the program the window's
# terminal and command run, is signed by the engine's identity under the hardened runtime, with its JIT alone
# (`apps/cli/spwn.entitlements`) and an identifier of its own, `<id>.cli`, so a keychain item the engine keeps,
# which trusts the engine's identifier, never opens to it. A command line that still names a switch of Bun is refused
# before any signature, as the engine is.
define cli-signed
@bun specs/shipped/__setup__/sealed.ts $(1)
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.cli" --options runtime --entitlements apps/cli/spwn.entitlements $(1); else echo "ad hoc: $(1) is signed by no identity; SPWN_SIGNING_IDENTITY names one of the keychain search list, \"Spwn Dev\""; fi
endef

# invariant: the door an engine embeds is signed by the engine's own identity before the engine is built from it, and
# its sum written again, since the engine carries that sum: under the hardened runtime, library validation loads no
# library of another Team ID than the program's, the door included, and the engine asks no entitlement that would let
# one in. With no identity the door stays as its linker signed it, ad hoc, as the engine then is.
define door-signed
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.door" --options runtime $(1) && $(call door-sum,$(1)); fi
endef

# invariant: the guard the engine ships beside it, `spwn-supervise`, is signed by the same identity before the engine
# is built, and its sum written again, since the engine carries that sum and holds the guard's bytes to it: a bundle
# signed by the Developer ID carries no ad hoc program inside it.
define guard-signed
@$(NAMED) || exit 2; $(identity); if [ -n "$$identity" ]; then /usr/bin/codesign --force -s "$$identity" --identifier "$$SPWN_ID.supervise" --options runtime $(1) && $(call door-sum,$(1)); fi
endef

# invariant: the desktop's application is signed whole by the engine's identity, under the hardened runtime and the
# identifier its Info.plist names, once the engine inside it is signed: with no `--deep`, so each program inside keeps
# its own signature and the bundle's seals them. With no identity it is signed whole ad hoc, the same way with no
# `--deep`, after the last edit a build made to the bundle (its Info.plist's sentence): Tauri's ad hoc signature seals
# the bundle as Tauri wrote it, so a bundle edited after it is one `codesign --verify` refuses. Signed by an identity,
# the bundle, its engine, its guard and its command line are read back and each must carry a TeamIdentifier, or the
# build stops.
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

# invariant: what no Linux bench runs, on a Mac alone: bun test of the members on Bun, the stories of the command line,
# the Rust of the door and of the desktop's native part, the stories of its menu bar, and the system brick's tests
# through the door that ships. Each suite is its own target, so `make -k mac` runs all five and fails when one is red;
# what a run builds goes under .artifacts. It runs in a virtual Mac alone, which the kernel says by
# `kern.hv_vmm_present`: never on a Mac a person uses, whose account the keychain's test and the system's own programs
# would reach. The five run one after the other:
# `mac-door` puts the shipped door where `mac-test` reads the Mac's own.
.NOTPARALLEL: mac
mac: mac-test mac-door mac-stories mac-native mac-menubar ## In a macOS VM only, the macOS build VM: bun test, the door that ships, the CLI stories, cargo test of the door and of the native part, the menu bar's stories

mac-host:
	@test "$$(uname -s)" = Darwin || { echo "refused: make mac runs on macOS, and this host is $$(uname -s)" >&2; exit 2; }
	@test "$$(sysctl -n kern.hv_vmm_present 2>/dev/null)" = 1 || { echo "refused: make mac runs in a virtual Mac, and this Mac is no virtual machine" >&2; exit 2; }

mac-test: mac-host darwin ## On a Mac: bun test of the members on Bun, through the door built there
	$(ROUTE) test $(VITEST_ONLY) --path-ignore-patterns='$(UNSEEN)' $(BUN_TESTS)

mac-door: mac-host bun door ## On a Mac: the system brick's bun test through the door that ships, linked on a Linux bench and copied to .artifacts/door/shipped
	@test -f $(DOOR_SHIPPED)/darwin-arm64.door && test -f $(DOOR_SHIPPED)/darwin-arm64.door.sha256 && test -f $(DOOR_SHIPPED)/tree || { echo "refused: $(DOOR_SHIPPED)/ holds no door: copy that folder from the Linux bench where make door ran, at this commit" >&2; exit 2; }
	@test -z "$$(git status --porcelain --untracked-files=all -- $(DOOR_CRATE))" || { echo "refused: $(DOOR_CRATE) in this clone differs from its commit, so the door in $(DOOR_SHIPPED)/ cannot be said to be built from it" >&2; exit 2; }
	@test "$$(cat $(DOOR_SHIPPED)/tree)" = "$$(git rev-parse HEAD:$(DOOR_CRATE))" || { echo "refused: the door in $(DOOR_SHIPPED)/ was built from $(DOOR_CRATE) at $$(cat $(DOOR_SHIPPED)/tree), and this clone holds $$(git rev-parse HEAD:$(DOOR_CRATE))" >&2; exit 2; }
	@! cmp -s $(DOOR_SHIPPED)/darwin-arm64.door $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib || { echo "refused: the door in $(DOOR_SHIPPED)/ is the one this Mac linked, not the one a Linux bench did" >&2; exit 2; }
	cp $(DOOR_SHIPPED)/darwin-arm64.door $(DOOR_SHIPPED)/darwin-arm64.door.sha256 $(DOOR_BUILT)/
	$(ROUTE) test --path-ignore-patterns='$(UNSEEN)' ./packages/core/engine/system; ran=$$?; cp $(DOOR_BUILT)/target/$(DOOR_DARWIN)/release/libdoor.dylib $(DOOR_BUILT)/darwin-arm64.door; $(call door-sum,$(DOOR_BUILT)/darwin-arm64.door); exit $$ran

guest-adapters: bun ## In tmp-bench4, tmp-desktop1-build or tour-mac alone: the device's fingerprints against the real ssh-keygen, and the vault's keychain against the real keychain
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

kernel-cases: bun door ## In tmp-bench3, tmp-bench4, tmp-desktop1-build or tour-mac alone: every kernel case and the system brick's tests on the real kernel, the door built here
	$(ROUTE) guest --path-ignore-patterns='$(UNSEEN)' $(KERNEL_CASES)

guest-unseen: bun door ## In tour-mac alone, with no session open on its screen: the sheet of Touch ID nobody can see
	$(ROUTE) guest ./$(UNSEEN)
	$(NAMED) && cd $(DOOR_CRATE) && $(DOOR_CARGO) test --locked unseen_test -- --ignored

guest-sheet: bun ## In a marked macOS guest alone: the door answers at once that nobody is there where no finger can be read
	$(NAMED) && cd $(DOOR_CRATE) && $(DOOR_CARGO) test --locked enclave_test -- --ignored

kernel-fuzz-long: bun door ## On demand, in a marked guest alone: the kernel fuzz over COUNT=<n> seeds (10000) from SEED=<first> (100001)
	mkdir -p .artifacts/kernel-fuzz
	echo "$(or $(COUNT),10000) $(or $(SEED),100001)" > .artifacts/kernel-fuzz/long
	bun test --timeout 86400000 ./specs/emulated/kernel/fuzz.guest.test.ts; status=$$?; rm -rf .artifacts/kernel-fuzz; exit $$status

# invariant: the owner's target fleet, the setup college's part 4, is judged on demand alone and red on purpose: validated
# and planned through the program on the fake Ubuntu and the fake macOS, every run printed, each refusal with what it
# said; that list is the backlog of the setup lots. No test reads the fixture, so `make test` never runs it.
fleet-target: bun door ## On demand: the owner's target fleet validated and planned on both fake systems; what refuses it is the setup backlog
	bun apps/engine/specs/whole/fleet/__setup__/target.ts

library-target: bun door ## On demand: the Library's five launch jobs validated and planned on both fake systems; what refuses them is the setup backlog
	bun apps/engine/specs/whole/fleet/__setup__/target.ts library

# invariant: the engine's own suites that ask for a marked guest: the files of a guest's home, whose proofs lay another
# account's file and another disk by sudo, and what the engine leaves on a Mac.
guest-engine: bun door ## In a marked guest alone: the engine's suites of a guest's files and of what it leaves on a Mac
	$(ROUTE) guest ./packages/core/engine/engine/specs/engine/guest ./apps/engine/specs/whole/footprint

# invariant: the engine built for the system it runs on, with its guard beside it, which `hardened` starts.
host-engine: bun door ## The engine, built for the system it runs on into .artifacts/host/engine, which hardened starts
	mkdir -p .artifacts/host
	$(STRIKE) host .artifacts/host/runtime
	$(call door-signed,.artifacts/door/$(HOST_DOOR).door)
	@$(CHANNELED)
	.artifacts/host/runtime build --compile $(AHEAD) $(SEALED) $(BAKED) $(BUILT) $(call summed,$(HOST_DOOR)) --compile-executable-path=.artifacts/host/runtime --metafile=.artifacts/host/engine.json --outfile=.artifacts/host/engine apps/engine/engine.bin.ts$(call explained,$(AHEAD),.artifacts/host/engine)
	$(SHIPPED) .artifacts/host/engine .artifacts/host/engine.json .artifacts/host/engine.trim
	$(GUARD) .artifacts/door/$(HOST_DOOR).supervise .artifacts/host
	$(call signed,.artifacts/host/engine)

hardened: host-engine ## The built engine started in every way a stranger's file could be run by it: any host, each world of its own under /tmp
	bun test ./specs/shipped/hardened

# invariant: the proofs that the link's ssh transport, `ssh2` on Bun, meets a real sshd as the production guest dial
# and agent, and ssh2's own peers at the production door and dial, run in a marked guest alone, on Linux and on macOS,
# and on every change of `ssh2` or of Bun (the record 028's condition 2): `run.sh` asks first whether the guest is
# marked, makes the throwaway keys, the sshd and the world file the tests read, and removes them however the run ends.
# Its tests are `*.guest.test.ts`, which no other target runs.
# invariant: a real run asked for by name never passes empty: it names what is missing and ends in failure before any
# program starts, and `make test` never makes one.
attest: bun ## In a marked throwaway guest alone: run the cases .artifacts/attest/ask.txt names on the real programs, and leave a row for each that agrees
	@bun packages/test/specs/oracle/attest/__setup__/supervised.ts bun packages/test/specs/oracle/attest/__setup__/run.ts

# invariant: an answer whose values are the machine's own is compared by its shape, beside the model, in a marked guest.
attest-mac: bun ## In a marked throwaway Mac guest alone: compare by shape what no case can hold byte for byte
	test "$$(uname -s)" = Darwin
	bun test ./packages/test/specs/oracle/attest/mac.guest.test.ts

# invariant: the container is made by the run itself, from a pinned image, with no network and nothing of its host in
# it, so any Linux with Docker may hold it, marked or not; it is removed however the run ends.
attest-linux: bun ## On any Linux with Docker: ask the real programs of an Ubuntu container the cases it can hold, and compare
	test "$$(uname -s)" = Linux
	bun packages/test/specs/oracle/attest/__setup__/image.ts
	bun test ./packages/test/specs/oracle/attest/linux.guest.test.ts

store-installs: bun door ## On an Arm Linux with Docker: install one plugin of the store by each way from its real source, start it, remove it, and open a page in the browser of a job
	test "$$(uname -s)" = Linux
	bun test ./specs/adapters/store/store.guest.test.ts ./specs/adapters/store/browser.guest.test.ts

guest-ssh: bun ## In tmp-bench4, tmp-desktop1-build or tour-mac alone: ssh2 on Bun as the link's guest dial and agent against a real sshd, and its door and dial against ssh2's peers
	mkdir -p .artifacts/ssh2
	bash specs/adapters/ssh2/run.sh $(CURDIR)/.artifacts/ssh2/world.json bun test ./specs/adapters/ssh2

# invariant: every story of the command line runs: a marker under .artifacts/cli-stories tells
# the cli project to run every story file, and not only those `specs/stories/passing.txt` lists, for the length of
# the run, and is removed by a trap when the run ends, however it ends; the targets that run the listed stories remove
# it first, so a run that was killed leaves no marker under them. The runner's failures
# are the stories' own and never this target's; the report names each story, and `specs/stories/passing.txt` lists
# the story files that pass, which the target fails to find different from the run. The
# list's line count is a floor of `specs/architecture/ceilings.txt`.
cli-stories: bun ## Every story of the command line: pass or fail of each, and the list of the passing story files
	mkdir -p .artifacts/cli-stories
	rm -f .artifacts/cli-stories/report.json
	trap 'rm -f .artifacts/cli-stories/whole' EXIT INT TERM; echo whole > .artifacts/cli-stories/whole; pnpm --filter @spwn/cli exec vitest --run --project cli --reporter=json --outputFile=$(CURDIR)/.artifacts/cli-stories/report.json || true
	bun specs/stories/__setup__/run.ts .artifacts/cli-stories/report.json specs/stories/passing.txt $(CURDIR)

mac-stories: mac-host bun door ## On a Mac: the stories of the command line, through the door built there
	rm -f .artifacts/cli-stories/whole
	pnpm --filter @spwn/cli run test
	pnpm --filter @spwn/cli run test:stories

native-test: bun ## cargo test of the desktop's native part, the gate that decides what a page may ask of the engine: on Linux the tests only a Mac runs are named as ignored
	pnpm --filter @spwn/desktop run build:next
	$(NAMED) && cd apps/desktop/native && CARGO_TARGET_DIR=$(CURDIR)/.artifacts/desktop/target cargo test --locked; ran=$$?; rm -rf gen; exit $$ran

mac-native: mac-host door-test native-test ## On a Mac: cargo test of the door, then of the desktop's native part, the menu bar's Swift built with it
	$(RELEASED_DEV)

# invariant: a release never carries the features of development, proved by a run and not by its words: the desktop's
# native part is built as the release with `dev`, and its build script must stop it, saying why.
RELEASED_DEV = mkdir -p .artifacts/desktop && words=$$(bun specs/shipped/__setup__/words.ts release) && eval "$$words" && (cd apps/desktop/native && CARGO_TARGET_DIR=$(CURDIR)/.artifacts/desktop/target cargo build --features dev > $(CURDIR)/.artifacts/desktop/release-dev.log 2>&1; ran=$$?; rm -rf gen; exit $$ran) && { echo "refused: a release was built with the features of development (.artifacts/desktop/release-dev.log)" >&2; exit 2; }; grep -q 'a release never carries the features of development' .artifacts/desktop/release-dev.log || { echo "refused: the release with dev failed for another reason than its refusal (.artifacts/desktop/release-dev.log)" >&2; exit 2; }; echo "a release with dev was refused by build.rs"

mac-menubar: mac-host ## On a Mac: the menu bar's stories and the placements of its panel
	cd apps/desktop/native/macos/menubar && swift run -c release --scratch-path $(CURDIR)/.artifacts/desktop/menubar-stories menubar-stories --pictures $(CURDIR)/.artifacts/desktop/panel

mac-bundle: mac-host bun ## On a Mac, for the checks on the built apps, never for mac-test: build-next.sh and build-release.sh build and sign each channel's app, then the plist case reads both bundles and fails if one is missing
	sh apps/desktop/specs/bench/build-next.sh
	sh apps/desktop/specs/bench/build-release.sh
	bun test specs/shipped/plist/bundle.test.ts specs/shipped/sign/sign.test.ts specs/shipped/titled/titled.test.ts

# invariant: what the program weighs is a gate, on the programs built to ship, each measure held to its line of
# `specs/shipped/weight/budgets.txt`, whose numbers only fall: on Linux, the engine built for a marked guest's own
# system with both guests' programs embedded, and the command line, as `make darwin` builds them for macOS; on macOS,
# the programs inside the app of CHANNEL `build-app.sh` builds and signs, and the app. A measure above its budget, one
# that read nothing, and a budget no line names are red; the measures are written under .artifacts/weight.
WEIGHED := .artifacts/weight
WEIGHT  := bun specs/shipped/weight/__setup__/weight.ts
APP_BUILT = .artifacts/desktop/target/release/bundle/macos/$$SPWN_APP.app

weight-host:
	@test "$$(uname -s)" = Linux && test -f /var/tmp/spwn-proof-guest || { echo "refused: make weight runs on a marked throwaway Linux guest alone" >&2; exit 2; }

weight: weight-host bun door guest-programs ## On a marked Linux guest alone: the engine with the guests' programs embedded and the command line, built for this guest, weighed against specs/shipped/weight/budgets.txt
	mkdir -p $(WEIGHED)/linux-arm64
	$(STRIKE) bun-linux-arm64 $(WEIGHED)/linux-arm64/runtime
	$(call shipped,bun-linux-arm64,$(WEIGHED)/linux-arm64,engine:apps/engine/engine.bin.ts,$(GUEST_FOLDER)/*.program.zst $(GUEST_FOLDER)/*.sha256)
	$(call shipped,bun-linux-arm64,$(WEIGHED)/linux-arm64,spwn:apps/cli/spwn.bin.ts)
	$(GUARD) .artifacts/door/linux-arm64.supervise $(WEIGHED)/linux-arm64
	$(WEIGHT) linux $(WEIGHED)/linux-arm64/engine $(WEIGHED)/linux-arm64/spwn

mac-weight: mac-host bun ## In a macOS VM only: the app of CHANNEL built and signed by build-app.sh, the guests' programs embedded, its engine, command line and bundle weighed against specs/shipped/weight/budgets.txt
	sh apps/desktop/specs/bench/build-app.sh $(CHANNEL)
	$(NAMED) && $(WEIGHT) macos "$(APP_BUILT)/Contents/Resources/bin/spwn-engine" "$(APP_BUILT)/Contents/Resources/bin/spwn" "$(APP_BUILT)"
