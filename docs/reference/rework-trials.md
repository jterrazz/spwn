# The trials of the rework

Ten questions the architecture panel left as hypotheses, each settled by a run on a Linux bench (linux/arm64, Go 1.27.3, Node 24.22.2, git 2.43.0) against `main` at `a1cacdffe`, on 2026-11-29. Each section gives the question, the command, the lines of its output that decide, the verdict and what it changes in the plan. The scripts that a later lot runs again are [`specs/architecture/trials/`](../../specs/architecture/trials/README.md).

| #   | Question                                                         | Settled | Verdict                                                                                                           |
| --- | ---------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| 1   | Go and a module under `__legacy__/`                              | yes     | A nested module builds as today; a root module's `./...` never descends into the folder                           |
| 2   | A root Go module beside `node_modules`                           | yes     | Clean beside pnpm's; one dependency's `.go` file becomes a package of the root module beside npm's                |
| 3   | A no-kind suite member outside the root `specs/`                 | yes     | Refused by `config/project-declared`                                                                              |
| 4   | A `cli` project whose `literate.include` leaves its member       | yes     | Collected by vitest, and the check passes                                                                         |
| 5   | A react `library` importing a CSS module                         | yes     | No stylesheet: the build fails; with `@tsdown/css` installed it emits one `dist/style.css`                        |
| 6   | A Go-only workspace member                                       | yes     | Passes as a private `cli`, under `packages/` or any other workspace folder                                        |
| 7   | `x.port.go`, and `contract/` beside the three hexagonal folders  | yes     | Accepted by the Go tool, the names and the hexagonal map; `contract/` is a layer the map does not know            |
| 8   | Go mutation killed by a rebuilt binary and the story documents   | yes     | 4.6 s per mutant; no tool takes the killer as a command, so a driver applies what gremlins finds                  |
| 9   | `merge.directoryRenames` on one real branch                      | yes     | With `true`, the branch crosses the move with one stop; unset, eleven; `false` leaves its new files at old paths |
| 10a | World files local to one story folder                            | yes     | False for most: 15 of 42 are named by one folder, 26 by two or more                                               |
| 10b | `go mod why` for `activity` and `dependency`                     | yes     | Both are imported, through `packages/agent`, `packages/runtimes` and `packages/project`                           |
| 10c | A gallery image byte-stable across captures                      | yes     | No: 34 of 133 images differ between two captures, 7 or 8 of the gallery's 53 components                           |

One hypothesis of the panel's list was not in this lot and stays open: the `ports` family converted with byte-identical stories.

## 1. The Go tool and the underscore folder

**Question.** Does a nested module whose root sits under `__legacy__/` build, and does a root module's `./...` stay out of it?

**Command.** `bash specs/architecture/trials/go-tool.sh <work dir>` lays a root module, a nested module at `__legacy__/packages/old/` and a package of the root module at `__legacy__/inroot/`. The same questions were then asked of the real tree after `legacy-move.sh`.

**Deciding output.**

```text
--- from the root module, no go.work
$ go list ./...
example.test/root
example.test/root/kept
$ go list ./__legacy__/inroot
example.test/root/__legacy__/inroot
$ go list ./__legacy__/...
go: warning: "./__legacy__/..." matched no packages

--- from inside the nested module under __legacy__/
$ go list ./...
example.test/old
example.test/old/sub
$ go test -count=1 ./...
ok  	example.test/old	0.001s
--- a go.work at the root naming only the nested module
$ go list ./...
pattern ./...: directory prefix . does not contain modules listed in go.work or their selected dependencies
```

On the real tree, moved: `go list ./...`, `go build ./...` and `go vet ./...` exit 0 in `__legacy__/packages/platform` (1 package), `__legacy__/apps/cli` (13) and `__legacy__/machines/apps/engine` (359). A root module `spwn.sh` beside them lists `spwn.sh/core/call` alone, with 2,264 Go files under `__legacy__/`.

**Verdict.** Settled, as hoped. The folder keeps its name; `legacy/` is not needed.

**Consequence.**

- The underscore prunes wildcards only: a package of the root module under `__legacy__/` still resolves by its explicit path, so "new never imports old" needs its own check, not the folder's name.
- The day the root `go.mod` exists, `go.work` names it (`use .`), or every `go` command at the root fails with the line above.
- `go work use -r .` does find a module under the underscore folder, so the `use` lines can be regenerated.

## 2. One root Go module beside `node_modules`

**Question.** After an install, does `go list ./...` at the root meet `.go` files a dependency ships?

**Command.** On `main`: `pnpm install --frozen-lockfile` at the root, `npm ci` in `machines/`, a root `go.mod` (`module spwn.sh`) and one package, then `GOWORK=off go list ./...` and the same with the root module added to `go.work`.

**Deciding output.**

```text
./machines/node_modules: 1 .go files, 0 go.mod files
./node_modules: 1 .go files, 0 go.mod files
      1 ./node_modules/.pnpm/flatted@3.4.4/node_modules/flatted
      1 ./machines/node_modules/flatted
$ GOWORK=off go list ./...
  -> rc=0 packages 2 stderr lines 0
packages under a node_modules: 1
spwn.sh/machines/node_modules/flatted/golang/pkg/flatted
$ GOWORK=off go build ./...
  -> rc=0
```

**Verdict.** Settled. One dependency, `flatted@3.4.4`, ships a Go file. pnpm's layout hides it twice: its real folder is under `.pnpm`, a dot folder, and the names beside it are symbolic links, which `./...` does not follow. npm's hoisted layout in `machines/` does not: the file becomes a package of the root module. It builds, so nothing breaks, but `./...` then lints, vets and mutates a dependency.

**Consequence.** A root module is safe beside pnpm. A tree installed by npm must not sit inside the root module's walk: `machines/` goes under `__legacy__/` (pruned, trial 1) before the root module's `./...` is used by a gate, or moves to the pnpm workspace.

## 3. A no-kind suite member outside the root `specs/`

**Question.** Is a suite member that declares a platform and no kind accepted at `primitives/x/specs/`?

**Command.** `bash specs/architecture/trials/typescript-workspace.sh <package-typescript> <work dir> t3c t3a t3b`, on `@jterrazz/typescript` 12.4.0 and `@jterrazz/test` 19.2.0. `t3c` is the control, the same member at the root `specs/`.

**Deciding output.**

```text
=== t3c: CONTROL of trial 3: the no-kind suite member at the root specs/
  $ npx typescript check -> rc=0
   ✓ All checks passed
=== t3a: trial 3: the same no-kind suite member at primitives/x/specs/
  $ npx typescript check -> rc=1
    RUN  Config (one file)
      primitives/x/specs/studio.config.ts:1:1: error config(project-declared): found: primitives/x/specs/studio.config.ts
      declares a platform and no kind, which only a monorepo's own suite at `specs/` may
  $ (primitives/x/specs) npx vitest --run -> rc=0
           Tests  2 passed (2)
```

The rule is `declarationFindings`, in the consumer checks of `@jterrazz/typescript`'s Config pass: a declaration with no kind passes only when the unit is the monorepo root's own `specs/`.

**Verdict.** Settled: refused, by `config/project-declared`. The suite itself runs; only the declaration is refused.

**Consequence.** A brick cannot keep a no-kind suite member today. Either the toolchain's rule is widened first (a member whose folder is named `specs`, the framework seat's proposal), or a brick's stories are collected by the root suite (trial 4), or the brick is a private `cli` member with its `specs/` inside (trial 6). The second and third need no toolchain change.

## 4. A `cli` project whose `literate.include` reaches outside its member

**Question.** Does the root suite's `cli` project collect story documents kept in a brick, and what does the check say?

**Command.** Specimen `t4` of the same script: the root `specs/` member with `literate: { include: ['cli/**/*.spec.yaml', '../primitives/x/specs/**/*.spec.yaml'] }` and one document at `primitives/x/specs/say/outside.spec.yaml`.

**Deciding output.**

```text
  $ npx typescript check -> rc=0
   ✓ All checks passed
  $ (specs) npx vitest list -> rc=0
     [cli] cli/hello/say.spec.ts > say > says the word it is given
     [cli] cli/say/twice.spec.yaml > says two words in the order given
     [cli] ../primitives/x/specs/say/outside.spec.yaml > a document kept in the brick, outside the member that collects it
```

**Verdict.** Settled: collected and run by vitest, and no pass objects.

**Consequence.** Story documents can live in their brick from the first migration, bound to the one runner of the root suite, with one `include` line per zone. The folder that holds them is declared in the root's `typescript.roots`, and that declaration is accepted because the folder holds a swept file (see trial 6 for the case where it does not).

## 5. A react `library` importing a CSS module

**Question.** Does `typescript build` emit a stylesheet in `dist/`?

**Command.** Specimens `t5a`, `t5b` and `t5c` of the same script: a `library` on `react` whose component imports `./panel.module.css` and `./reset.css`; then with `vite` among its devDependencies; then with `@tsdown/css` too.

**Deciding output.**

```text
=== t5a (no bundler declared)
      packages/panel/src/panel.tsx(4,20): error TS2307: Cannot find module './panel.module.css' or its corresponding type declarations.
=== t5b (vite declared: the types resolve)
  $ (packages/panel) npx typescript build -> rc=1
     [plugin tsdown:css-guard] t5b/packages/panel/src/panel.module.css
     Error: CSS file "..." was encountered but `@tsdown/css` is not installed. Please install it: `npm install @tsdown/css`
  stylesheets in dist: 0

=== t5c (@tsdown/css 0.23.1 installed by the member)
  $ (packages/panel) npx typescript build -> rc=0
     dist/index.d.ts
     dist/index.js
     dist/index.js.map
     dist/style.css
  $ npx typescript check -> rc=1
    Unused devDependencies (2)
    @tsdown/css  packages/panel/package.json
    vite         packages/panel/package.json
```

`dist/style.css` holds both sheets, the module's class renamed (`.qOWnLq_panel`); `dist/index.js` carries the class map and imports no stylesheet.

**Verdict.** Settled: no. At 12.4.0 a library that imports a stylesheet does not build, and its imports do not type-check unless `vite` is declared.

**Consequence.** `ui/components` as a built react library waits on the toolchain: `@tsdown/css` shipped with the build, the stylesheet types given to a react library, knip told what loads both, and the package's `exports` publishing `./style.css`, since the built module does not import it. Until then the components are consumed as source by the app's own bundler.

## 6. A Go-only workspace member

**Question.** Does `typescript check` pass on a member that is a `package.json`, a `studio.config.ts` and Go files, with no `src/`?

**Command.** Specimens `t6a` to `t6d` of the same script.

**Deciding output.**

```text
=== t6a: a Go-only member under packages/ (a private cli)        $ npx typescript check -> rc=0   ✓ All checks passed
=== t6b: the same member under primitives/, nothing declared     $ npx typescript check -> rc=0   ✓ All checks passed
=== t6c: the same, the root declaring primitives/                $ npx typescript check -> rc=1
      primitives/:1:1: error names(declared-root-holds-files): found: `primitives/` is declared in studio.config.ts's
      `typescript.roots` and holds no swept file
=== t6d: the Go-only member declaring no kind                    $ npx typescript check -> rc=1
      packages/gobrick/studio.config.ts:1:1: error config(project-declared): ... declares a platform and no kind
```

**Verdict.** Settled: it passes, declared as a private `cli` on `node`, wherever the workspace lists it.

**Consequence.** A Go brick is a member with two small files and nothing else in TypeScript. A zone folder that the workspace globs name (`primitives/*`) is not declared as a root: declaring it is refused while it holds only members.

## 7. `x.port.go`, and `contract/` beside the hexagon

**Question.** Are a Go file named `board.port.go` and a `contract/` folder beside `domain/`, `application/` and `infrastructure/` accepted by the Go tool and by the toolchain?

**Command.** `go-tool.sh` for the Go half; specimens `t7a` to `t7g` of `typescript-workspace.sh` for the toolchain: the Go brick as a member, then a hexagonal TypeScript library with `src/contract/`.

**Deciding output.**

```text
$ go list -f {{.ImportPath}} {{.GoFiles}} {{.TestGoFiles}} {{.IgnoredGoFiles}} ./...
example.test/board/internal/application [board.port.go post.go] [board.port_test.go] []
$ golangci-lint run --allow-parallel-runners -c .golangci.yml ./...
0 issues.
=== t7a: the Go brick as a member, nothing declared              $ npx typescript check -> rc=1
      packages/board/contract/:1:1: error names(no-undeclared-root-folder): found: `packages/board/contract/` is a root outside the spine
      packages/board/internal/:1:1: error names(no-undeclared-root-folder): found: `packages/board/internal/` is a root outside the spine
=== t7b: the member declaring contract/ and internal/            $ npx typescript check -> rc=0   ✓ All checks passed
=== t7d: CONTROL, one Go file under a grab-bag name              $ npx typescript check -> rc=1
      packages/board/internal/application/utils.go:1:1: error names(no-grab-bag-name)
=== t7c: src/contract/ beside the three, domain/ importing it    $ npx typescript check -> rc=0   ✓ All checks passed
     derived from the tree                               typescript.architecture.hexagonal = true
=== t7e: CONTROL, domain/ importing infrastructure/              $ npx typescript check -> rc=1
      error architecture(hexagonal-domain-is-pure): found: `packages/hex/src/domain/valid.ts` imports `.../infrastructure/outbound/memory-board.ts`
=== t7g: contract/ importing domain/                             Architecture (layer map): no finding
```

With `machines/.golangci.yml` the first run of the brick reported one `errcheck` finding on a deferred `Close`, a fault of the specimen and not of a name; the kept `go-brick.sh` closes the file explicitly.

**Verdict.** Settled: accepted everywhere. The names pass does read Go file names (its control bites), and `board.port.go` passes it. The hexagonal map still judges a tree that holds `contract/`, and knows nothing of that folder.

**Consequence.**

- Each Go brick declares `contract` and `internal` in its own `typescript.roots`, two lines with their reason; a scaffold writes them.
- Nothing the toolchain ships holds the rule "contract is the only door, and it imports nothing of the inside": imports to and from `contract/` pass in both directions. The rule is the brick's own check, the Go architecture tests for Go and a declared layer for TypeScript.

## 8. Go mutation with the story documents as the killer

**Question.** Can a Go mutation tool take "rebuild the spec binary, run this family's story documents" as its test command, at what cost per mutant, and what survives in one file?

**The tool.** Five candidates were read from the module proxy and from their own help on the bench.

| Tool                         | Latest               | Scoped by a diff                   | Custom test command    | On linux/arm64                                |
| ---------------------------- | -------------------- | ---------------------------------- | ---------------------- | --------------------------------------------- |
| `go-gremlins/gremlins`       | v0.6.0, 2025-12-05   | `--diff <ref>`                     | no, runs `go test`     | builds                                        |
| `sivchari/gomu`              | v0.3.0, 2026-10-17   | `--base-branch`, `--base-sha`      | no, a `go test` overlay | builds                                        |
| `avito-tech/go-mutesting`    | commit of 2026-10-02 | no, files are named                | `--exec`               | does not build (`undefined: syscall.Dup2`)    |
| `gtramontina/ooze`           | v0.2.0, 2023-02-13   | no                                 | yes, by its API        | not run                                       |
| `zimmski/go-mutesting`       | commit of 2021-06-10 | no                                 | `--exec`               | not run                                       |

No tool has the three properties. The trial took gremlins for what it does alone, finding mutants with their positions (and, for a lot, only those of a diff), and gave the killer to a driver, `go-mutation-by-stories.py`, which applies each mutant in place, rebuilds, runs the stories and restores the file. gremlins cannot judge by itself here for a second reason: it tests only the mutants its Go coverage reaches, and it marked 29 of the 33 below as not covered.

**Command.** `python3 specs/architecture/trials/go-mutation-by-stories.py machines <gremlins> settings/judge.go usecases/settings`, the 116 story documents of the family on 6 workers.

**Deciding output.**

```text
clean stories (usecases/settings): rc=0 in 3.5s
gremlins dry run: 33 mutants in settings/judge.go, 4 of them covered by the Go tests, listed in 28s
settings/judge.go:97:38 CONDITIONALS_NEGATION `==` -> `!=`: stories killed, go tests LIVED (not covered by them), 4.1s
...
mutants: 33; not viable (do not compile): 10; unapplied: 0; viable: 23
killed by the story documents: 18; by the family's Go tests: 12; by neither: 3
cost per viable mutant (rebuild + stories): mean 4.6s, max 6.5s, total 107s
surviving the story documents:
  settings/judge.go:180:14 CONDITIONALS_NEGATION (go tests: killed)  | if r.Group == Checked || r.Package.Name != "" {
  settings/judge.go:180:43 CONDITIONALS_NEGATION (go tests: killed)  | if r.Group == Checked || r.Package.Name != "" {
  settings/judge.go:230:27 CONDITIONALS_NEGATION (go tests: LIVED)  | return recorded || state == StateApplied || state == StateChangedSince || now.Kept != ""
  settings/judge.go:230:52 CONDITIONALS_NEGATION (go tests: LIVED)  | return recorded || state == StateApplied || state == StateChangedSince || now.Kept != ""
  settings/judge.go:230:85 CONDITIONALS_NEGATION (go tests: LIVED)  | return recorded || state == StateApplied || state == StateChangedSince || now.Kept != ""
```

**Verdict.** Settled. The cost is bearable: 4.6 s per mutant for a family of 116 documents with the bench at a load of 10, and 2.7 s on a second run at a load of 3, the same verdicts both times. The stories kill 18 of 23, the Go tests 12, and the two together leave 3, all on line 230. No baseline is committed.

**Consequence.** The per-brick mutation check of the test design is affordable on a diff, and needs a driver of about a hundred lines, not a tool's flag. The two killers are complementary, so the verdict is "killed by either". gremlins finds five kinds of mutant by default and none in strings or returns; a richer finder (gomu lists more) can replace it behind the same driver. The whole-family cost is unmeasured: `settings/*.go` holds 364 mutants by the same dry run, about 28 minutes at this rate on one checkout.

## 9. `merge.directoryRenames` on one real branch

**Question.** After the scripted move of today's trees under `__legacy__/`, what conflicts when `feat/fleet-packages` (30 commits, 15 files added in moved folders, 151 commits behind `main`) is rebased across it, and where do the files it adds land?

**Command.** `bash specs/architecture/trials/rebase-across-the-move.sh <clone> specs/architecture/trials/legacy-move.sh <log dir>`. The move is one commit of 10,024 exact renames and the `use` lines of `go.work`.

**Deciding output.**

```text
== A. the move alone, applied at the branch's merge-base
A-unset: finished, 11 stops, 30 commits replayed; added under __legacy__/ 15, added at an old path 0
  tree ef50d744e, expected ef50d744e: 0 paths differ
A-true: finished, 1 stops, 30 commits replayed; added under __legacy__/ 15, added at an old path 0
  stop 1 at commit 28/30 (feat(catalog): the owner drops caveman):  1 CONFLICT (rename/delete); unmerged 1
  tree ef50d744e, expected ef50d744e: 0 paths differ
A-false: finished, 0 stops, 30 commits replayed; added under __legacy__/ 0, added at an old path 15
  tree 25581c621, expected ef50d744e: 30 paths differ
== B. the branch as it is, against main and against main moved
B-control: 138 CONFLICT (content); unmerged 138
B-moved:    90 CONFLICT (content); 48 CONFLICT (modify/delete); unmerged 138
  machines/apps/desktop/src/fixtures/worlds/bare-mac/apps.list.json: 3 lines at the merge-base, 1/1 added/removed by main, similarity R019
```

**Verdict.** Settled.

- With `merge.directoryRenames=true`, the branch's 15 new files land under `__legacy__/` and the result is the branch's tree, moved, to the byte. One stop: a file the branch adds then deletes is a rename/delete conflict.
- Unset, which is git's default (`conflict`), git moves each new file and stops to ask: 11 stops of `CONFLICT (file location)`, each resolved by `git add`.
- With `false`, nothing stops and the 15 files are silently left at their old paths, outside `__legacy__/`.
- A branch behind `main` must not cross both at once: the same 138 paths conflict with or without the move, but across the move 48 of them stop being a content conflict and become modify/delete, because a small generated file `main` rewrote no longer pairs with its renamed self.

**Consequence.** The quiet window's recipe for each of the unmerged branches is two steps: rebase onto the commit before the move and resolve what it owes `main` there, then `git -c merge.directoryRenames=true rebase` across the move commit alone. `false` is never used. The script takes a branch name, so each branch is rehearsed before the window.

## 10. Counts

### 10a. World files and the story folders that name them

**Command.** `python3 specs/architecture/trials/world-families.py machines/specs/usecases`, counting the bare words of each document's `env:` (the runner's three aliases of `two-macs` count for it).

**Deciding output.**

```text
42 world files, 1740 story documents, 12 of them naming no world
| `two-macs`     | 28 | 1322 | machines (228), engine (149), machinefile (119), apps (77), agents (73), settings (73), ...
| `in-server`    | 12 |   35 |
| `in-workspace` | 12 |   71 |
| `mini-offline` | 10 |   28 |
| `one-mac`      |  8 |   44 |
| `engine-stopped` | 7 |  29 |
| `stories`      |  7 |   45 |
named by no folder: 1; by exactly one: 15; by two to four: 17; by five or more: 9
named by no story document: review-bot
```

**Verdict.** Settled, against the hypothesis: 15 of 42 world files are named by one folder, 26 by two or more. `two-macs` carries 1,322 of the 1,740 documents across 28 folders.

**Consequence.** Worlds do not move into the families wholesale. The 15 local ones can follow their folder (`versions` with `machinefile`, the three `release-*` with `engine`); the 26 shared ones need a shared home that stories may depend on, and `two-macs` is that home's first tenant.

### 10b. `go mod why` for `activity` and `dependency`

**Command.** In `machines/apps/engine`: `go mod why -m spwn.sh/packages/activity`, `go mod why -m spwn.sh/packages/dependency`, the same without `-m`, and `go mod graph`.

**Deciding output.**

```text
# spwn.sh/packages/activity
github.com/jterrazz/studio-station/apps/engine/agents/adapter/mind
spwn.sh/packages/agent
spwn.sh/packages/activity
# spwn.sh/packages/dependency
github.com/jterrazz/studio-station/apps/engine/project/adapter/manifest
spwn.sh/packages/runtimes
spwn.sh/packages/dependency/tool
# spwn.sh/packages/dependency  (the package itself)
github.com/jterrazz/studio-station/apps/engine/automations/adapter/receipts
spwn.sh/packages/project
spwn.sh/packages/project/internal/scaffold
spwn.sh/packages/dependency
```

**Verdict.** Settled: neither is a leftover line. Both are compiled into the engine, `activity` through `packages/agent`, `dependency` through `packages/runtimes` and `packages/project`.

**Consequence.** The two packages are placed with what pulls them: they survive as long as the engine's `agents`, `project` and `automations` adapters read `packages/agent`, `packages/runtimes` and `packages/project`, and they leave with those three, not before.

### 10c. A gallery image across captures

**Command.** In `machines/apps/desktop`, three times: `node scripts/capture.ts <out dir> stories`, headless Chromium on the bench, then `cmp` file by file.

**Deciding output.**

```text
run 1 against run 2: 133 images, 99 byte-identical, 34 differing; gallery/<Component>.png: 46 identical, 7 differing: Button ProgressLine RowSkeleton StateMark Switch Verdict VerdictSkeleton
run 1 against run 3: 133 images, 99 byte-identical, 34 differing; gallery/<Component>.png: 45 identical, 8 differing: Bone Button ProgressLine RowSkeleton StateMark Switch Verdict VerdictSkeleton
run 2 against run 3: 133 images, 97 byte-identical, 36 differing; gallery/<Component>.png: 45 identical, 8 differing: Bone Button ProgressLine RowSkeleton StateMark Switch Verdict VerdictSkeleton
gallery.png (the gallery whole): f9b8dbe0123a9b88 f9b8dbe0123a9b88 f9b8dbe0123a9b88
```

**Verdict.** Settled: not byte-stable as the script captures today. About three images in four are identical, and the gallery's unstable components are the same ones in every pair. HYPOTHESIS 2026-11-29: they are the ones that draw a motion (their names say a spinner, a shimmer, a transition); one capture with animations frozen settles it.

**Consequence.** An image is not a golden yet: images stay captures for the eye and the frame golden stays the record, as the design-system seat wrote. Making them a record is a lot of its own, which freezes motion and the clock in the capture before it compares anything.
