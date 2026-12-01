.DEFAULT_GOAL := help

# invariant: the repository is one Go module, `spwn.sh`, and one pnpm workspace of the members that hold TypeScript.
FOLDERS := core primitives extensions store app specs
GO      := $(FOLDERS:%=./%/...)

# invariant: the program ships to macOS on arm64 and is proved on Linux benches, so every gate builds and vets the
# module for darwin too: code that compiles only on Linux is red on the bench that never runs a Mac.
DARWIN  := GOOS=darwin GOARCH=arm64

# invariant: a program a target builds to ship is refused when a seam of a proof reached its build, or when the
# check cannot read it, before anything else reads it.
UNPROVED := app/desktop/specs/bench/unproved.sh

.PHONY: help install build guests fix lint test stories check rules skeleton skeleton-borders skeleton-generate skeleton-build systems-real sshd-story darwin mac mac-host mac-go mac-stories mac-native mac-menubar

help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n\n"} /^[a-zA-Z_-]+:.*##/ {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

install: ## Install the dependencies of the TypeScript members
	pnpm install --frozen-lockfile

build: guests skeleton-build ## Build the program, the guest's own programs embedded in it

# invariant: each guest's program is this program built for the system of a guest and the arm64 of Apple silicon,
# with no guest's program inside it, and is laid beside the sum of its bytes, which the program it is embedded in holds
# it to before it ships it.
guests: ## Build the guest's own programs, linux and macOS on arm64, each beside its sum, into app/engine/guests
	find app/engine/guests -mindepth 1 ! -name .gitkeep -delete
	mkdir -p .artifacts/guests
	GOOS=linux GOARCH=arm64 CGO_ENABLED=0 go build -o .artifacts/guests/linux-arm64 ./app/cli
	sh $(UNPROVED) .artifacts/guests/linux-arm64
	GOOS=darwin GOARCH=arm64 go build -o .artifacts/guests/darwin-arm64 ./app/cli
	sh $(UNPROVED) .artifacts/guests/darwin-arm64
	for guest in linux-arm64 darwin-arm64; do cp .artifacts/guests/$$guest app/engine/guests/$$guest && shasum -a 256 app/engine/guests/$$guest | cut -d' ' -f1 > app/engine/guests/$$guest.sha256; done

fix: ## Repair what a fixer can: gofmt, and every fixer of the TypeScript toolchain
	gofmt -w $(FOLDERS)
	pnpm run lint:fix

lint: darwin ## gofmt, go vet, the build for macOS, and every gate of the TypeScript toolchain
	@test -z "$$(gofmt -l $(FOLDERS))" || { gofmt -l $(FOLDERS); exit 1; }
	go vet $(GO)
	pnpm run lint

test: ## Every test: the Go module, then each TypeScript member
	go test -count=1 $(GO)
	pnpm -r run test

stories: ## The desktop as a visitor meets it, in a real browser: its stories, and each built state measured against the reference
	pnpm --filter @spwn/desktop run test:stories

check: lint test stories ## Everything

skeleton: darwin ## The Go of the tree: gofmt, vet, the build for macOS, the rules with their fixtures, every test, the deletion of each extension
	@test -z "$$(gofmt -l $(FOLDERS))" || { gofmt -l $(FOLDERS); exit 1; }
	go vet $(GO)
	go test -count=1 $(GO)

# invariant: what no Linux bench runs, on a Mac alone: the module's tests built for it, those of macOS among them,
# the stories of the command line, the Rust of the desktop's native part and the stories of its menu bar. Each suite is
# its own target, so `make -k mac` runs all four and fails when one is red; what a run builds goes under .artifacts.
# It runs in a virtual Mac alone, which the kernel says by `kern.hv_vmm_present`: never on a Mac a person uses, whose
# account the keychain's test and the system's own programs would reach.
mac: mac-go mac-stories mac-native mac-menubar ## In a macOS VM only, the macOS build VM: darwin go test, the CLI stories, cargo test of the native part, the menu bar's stories

mac-host:
	@test "$$(uname -s)" = Darwin || { echo "refused: make mac runs on macOS, and this host is $$(uname -s)" >&2; exit 2; }
	@test "$$(sysctl -n kern.hv_vmm_present 2>/dev/null)" = 1 || { echo "refused: make mac runs in a virtual Mac, and this Mac is no virtual machine" >&2; exit 2; }

mac-go: mac-host ## On a Mac: every Go test of the module, the darwin-only ones among them
	go test -count=1 ./...

mac-stories: mac-host ## On a Mac: the stories of the command line
	pnpm --filter @spwn/cli run test

mac-native: mac-host ## On a Mac: cargo test of the desktop's native part, the menu bar's Swift built with it
	pnpm --filter @spwn/desktop run build:next
	cd app/desktop/native && CARGO_TARGET_DIR=$(CURDIR)/.artifacts/desktop/target cargo test; ran=$$?; rm -rf gen; exit $$ran

mac-menubar: mac-host ## On a Mac: the menu bar's stories and the placements of its panel
	cd app/desktop/native/macos/menubar && swift run -c release --scratch-path $(CURDIR)/.artifacts/desktop/menubar-stories menubar-stories

darwin: ## Build and vet the module for macOS on arm64, from whatever host runs it
	$(DARWIN) go build $(GO)
	$(DARWIN) go vet $(GO)

skeleton-borders: ## Print every border: its verdict, its fixtures, what it protects; then run the proofs that build the program
	@go run ./specs/architecture/skeleton/borders

skeleton-generate: ## Rewrite what is generated: manifests, skills, types, the displays of the window, the reference of the configuration, the surface and the page of each of the two APIs, their coverage, the page of the borders, the reports of the rules, the map of every unit
	go test -count=1 -run 'TestWhatIsGeneratedIsFresh|TestEveryRuleBites' ./specs/architecture/skeleton -update

skeleton-build: ## Build the specimen binary into .artifacts/go/spwn
	go build -o .artifacts/go/spwn ./app/cli
	sh $(UNPROVED) .artifacts/go/spwn

systems-real: ## Attest the fake systems on a real one, in a throwaway guest deleted pass or fail: SYSTEM=ubuntu-24.04|macos [ONLY=<program>] MACHINES=<today's engine> [NAME=<guest>]
	go run ./specs/systems/real run -system "$(SYSTEM)" -only "$(ONLY)" -machines "$(MACHINES)" -name "$(NAME)"

sshd-story: ## A guest reached under its pinned host key, its program kept, and the owner's OpenSSH let in through Spwn's agent to a pinned host alone, against a real sshd in a throwaway container removed pass or fail: a Linux bench with docker, no ssh agent
	bash specs/adapters/sshd/story.sh

rules: ## The rules of the tree as tests, the history of the branch for the goldens it rewrote, then the code rules in golangci-lint built with them as a module plugin
	go test -count=1 ./specs/architecture/skeleton
	go run ./specs/architecture/skeleton/rewrites
	golangci-lint custom
	.artifacts/go/spwn-lint run ./...
