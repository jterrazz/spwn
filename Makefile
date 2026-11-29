.DEFAULT_GOAL := help

# outside: Turborepo reads go.work and pnpm-workspace.yaml into one task graph, caches every result under
# .artifacts/turbo, and names the workspace as a whole `go-workspace`, a scope that owns no directory.
GOLANGCI_VERSION := v2.15.0
GOLANGCI         := $(shell go env GOPATH)/bin/golangci-lint
TURBO            := GOLANGCI_VERSION=$(GOLANGCI_VERSION) PATH="$(shell go env GOPATH)/bin:$$PATH" pnpm exec turbo
GO_PACKAGES      := 'go-workspace...'
# invariant: the skeleton of the target architecture is the root module `spwn.sh`, which no go.work lists: its
# commands run with GOWORK=off, over its own zones only, and no gate above runs them yet.
SKELETON_FOLDERS := core primitives spaces apps/spwn specs/architecture
SKELETON         := $(SKELETON_FOLDERS:%=./%/...)

.PHONY: help install build fix lint test mutation check
.PHONY: generate uninstall clean docs test-pkg test-image test-go-e2e test-compile-e2e test-smoke
.PHONY: machines-check machines-build
.PHONY: skeleton skeleton-borders skeleton-generate skeleton-build

help: ## Show this help
	@awk 'BEGIN {FS = ":.*##"; printf "\nUsage:\n  make \033[36m<target>\033[0m\n\n"} \
		/^[a-zA-Z0-9_-]+:.*?##/ { printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

install: ## Install both toolchains' dependencies
	go work sync
	pnpm install --frozen-lockfile

build: ## Build the spwn binary into .artifacts/go/spwn
	@$(TURBO) run build --filter=cli

generate: ## Run every //go:generate directive (refreshes the embedded catalog)
	@$(TURBO) run generate --filter=dependency

fix: ## Repair what a fixer can: every fixer of the TypeScript toolchain
	pnpm run lint:fix

lint: ## golangci-lint across go.work, every gate of the TypeScript toolchain, then the gate scripts' own test
	@$(GOLANGCI) --version 2>/dev/null | grep -q "$(GOLANGCI_VERSION:v%=%)" || \
		go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(GOLANGCI_VERSION)
	@$(TURBO) run lint --filter='!go-workspace'
	@scripts/gates/test.sh

test: build test-image ## Go unit tests, the gate module tests, the cli specs
	@$(TURBO) run test --filter='!go-workspace'

mutation: ## The mutation verdict over the change, member by member
	pnpm exec typescript mutation

check: lint test mutation ## Everything CI runs

test-pkg: generate ## Verbose go test for one package, e.g. make test-pkg PKG=agent
	@if [ -z "$(PKG)" ]; then echo "usage: make test-pkg PKG=<module-path-or-name>" >&2; exit 1; fi
	@if [ -d "packages/$(PKG)" ]; then cd packages/$(PKG) && go test -v ./...; \
	elif [ -d "$(PKG)" ]; then cd $(PKG) && go test -v ./...; \
	else echo "no such package: $(PKG)" >&2; exit 1; fi

test-image: ## Build spwn-test:latest, the base image holding the mock Claude and Codex runtimes
	docker build --quiet -t spwn-test:latest -f docker/spwn-test/Dockerfile docker/spwn-test

test-go-e2e: generate test-image ## Go world E2E (//go:build e2e), Docker required
	cd packages/world && go test -v -tags=e2e -timeout=30m ./tests/e2e/...
	cd packages/container && go test -v -tags=e2e -timeout=5m ./backend/...

test-compile-e2e: generate ## Go image-build E2E (compile and Dockerfile rendering), Docker required
	cd packages/compile && go test -v -tags=e2e -timeout=15m ./e2e/...

test-smoke: build ## Real image builds: the scaffold brought up, tool probe (~10 minutes cold)
	SPWN_SMOKE=1 pnpm -C specs exec vitest --run --project cli

install-binary: build ## Install the built binary into ~/.local/bin
	@scripts/install.sh

uninstall: ## Remove the installed binary
	@rm -f $${INSTALL_DIR:-$$HOME/.local/bin}/spwn

clean: ## Remove .artifacts/, the turbo cache included
	rm -rf .artifacts/

docs: generate ## Regenerate docs/reference/commands.md from the Cobra tree
	cd apps/cli && go run ./cmd/gen-docs ../../docs/reference/commands.md

skeleton: ## The skeleton of the target architecture: gofmt, vet, its rules and its tests
	@test -z "$$(gofmt -l $(SKELETON_FOLDERS))" || { gofmt -l $(SKELETON_FOLDERS); exit 1; }
	GOWORK=off go vet $(SKELETON)
	GOWORK=off go test -count=1 $(SKELETON)

skeleton-borders: ## Print every border of the skeleton: its verdict, its name, what it protects
	@GOWORK=off go run ./specs/architecture/skeleton/borders

skeleton-generate: ## Rewrite what is generated: the skills, the types of the displays, the page of the borders
	GOWORK=off go test -count=1 -run TestWhatIsGeneratedIsFresh ./specs/architecture/skeleton -update

skeleton-build: ## Build the specimen binary into .artifacts/go/spwn-next
	GOWORK=off go build -o .artifacts/go/spwn-next ./apps/spwn/spwn-next

machines-check: ## Machines' own `make check`, run inside machines/ with its toolchain
	@$(MAKE) -C machines check

machines-build: ## Machines' own `make build`, into machines/.artifacts/go/station
	@$(MAKE) -C machines build
