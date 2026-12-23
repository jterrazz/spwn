# Test

Choose the smallest proof that can detect the mistake, then run the checks for the surfaces you changed.

| What changed                       | Start with                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------ |
| A rule, call or adapter            | [The nearest spec](#how-do-i-prove-one-change)                                 |
| A command people type              | [A terminal story](#how-do-i-prove-one-change)                                 |
| A plugin or document field         | [A case against the reader or fake systems](#what-does-an-effect-case-prove)   |
| The manual or a generated page     | [The documentation checks](#how-do-i-check-the-manual)                         |
| Several units or a shipped program | [Linux checks](#what-runs-on-linux) and [the macOS VM](#what-needs-a-macos-vm) |

## How do I prove one change?

[Prepare the checkout](develop.md#what-do-i-need-in-a-fresh-checkout) first.
Use a disposable home and the doubles supplied by the spec. Keep tests away from
a person's keychain, SSH files, system permissions and machines.

- Put a unit test beside its module in `__tests__/` and shared proofs or fakes
  under the owner's `specs/`. Use the root `specs/` for work across units.
- Keep [test helpers](../../packages/test/double/README.md) and doubles out of product imports.
  [Shipped programs](../../specs/architecture/__setup__/rules/composed.ts) must have no path to them.
- Mark the setup with `// Given -` and the expected outcome with `// Then -`.
  Break a new guard once and check that it fails for the intended reason.
- Keep expected output exact. Change it when the words themselves are part of the change.

Run a Bun spec by its path. Run a CLI story through the CLI project.
These examples check a generated flag and a refusal that must leave the disk alone.

```sh
bun test app/cli/specs/command/reference
pnpm --filter @spwn/cli run test specs/stories/machines/rebuild-unavailable.spec.yaml
```

The [CLI project](../../app/cli/studio.config.ts) normally selects the
[passing stories](../../specs/port/stories-passing.txt). Include a new passing story there.
The [coverage checks](../../specs/architecture/ceilings/) keep gaps from growing.
Run `make port-stories` on Linux only. It compares all passing paths against the
full list, including `*-linux.spec.yaml` stories that the CLI project excludes on macOS
to keep the host out of the test fleet.
Check that the intended stories ran. An empty selection proves nothing.
`make test` runs the CLI project. `make skeleton` omits it.

Use the `-linux.spec.yaml` suffix for stories that need a fleet without
This Mac. The passing list and full discovery both leave them out on a Mac.
A story whose fixture holds `replies.json` must carry it. When its guest has
no matching reply, the call can fall back to the host, and a disposable home
cannot prevent that.

The [story rule](../../app/cli/specs/runner/stories/stories.test.ts)
refuses a story's own `env` or `serve` and code beside the runner.
The [runner](../../app/cli/specs/stories/cli.specification.ts) provides
a separate home. With `spwn-next-open` in the working directory, its
[stand-in](../../app/cli/specs/__setup__/stand-in.ts) opens the built
engine for a command using a short copy of that home.

## What must a change to the program preserve?

- Exercise the declared outcomes of a call in its unit, including exact
  output and error streams. For an extension, also run the
  [host contract](../../core/engine/specs/extensiontest/) and check
  [the emitted manifest](../../specs/extensions/manifest/manifest.test.ts).
- Compare the [core wire declarations](../../app/engine/__tests__/extensions.test.ts)
  with and without the shipped extensions. That comparison does not delete
  source files. For a removal, drop the registration too, regenerate,
  build, run the core suites and check what else changed.
- Follow the [whole story](../../app/engine/specs/whole/story/story.test.ts)
  through the fleet, pages and menu bar. The
  [demo document test](../../app/engine/specs/whole/documents/documents.test.ts)
  expects specific refusals on listed pages. It cannot prove that each
  button, page and gateway method is wired to a live call. Check the
  action and its handler as well.
- Use [architecture fixtures](../../specs/architecture/README.md)
  to check exact diagnostics, import direction, layer rules and the
  repository baseline. The [usage tables](../reference/api-coverage.md)
  inventory declarations. They do not prove every concept is used.

### What can a restart or a read change?

Run the [lifecycle tests](../../app/engine/specs/whole/life/) with the
[engine tests](../../app/engine/__tests__/). Check stdin closure and
signals, refusal of a second instance, ownership, locks, stale sockets,
private modes and [failure after files are created](../../app/engine/README.md).
A successful quit can leave machines running.

The [footprint test](../../app/engine/specs/whole/footprint/footprint.test.ts)
seeds another program's files and socket, makes reads, kills and restarts
the engine and compares the home. It checks that Tart did not run.
The [path exceptions](../../app/engine/specs/whole/__setup__/footprint.ts)
allow the `gh` state directory and device ID and an empty `.npm`
directory. They do not excuse other files under those directories.

The [Mac test](../../app/engine/specs/whole/footprint/mac.test.ts)
runs the binary check only in a marked macOS guest. Its separate
recorder checks page reads and a beat against the
[allowed commands](../../app/engine/specs/whole/footprint/reads-on-a-mac.txt),
including `du` on one folder. It omits the real keychain, devices
and prompt. It cannot establish every process and write on a live Mac.

## What does an effect case prove?

A [schema case](../../core/plugin/specs/schema/manifest.cases.yaml) gives the reader a
small document, expected refusals and the claims the example exercises.
An `effect` claim of a manifest belongs in the
[provisioning cases](../../core/plugin/specs/schema/provision.cases.yaml) alone. There the
[engine's own bricks](../../specs/architecture/__setup__/rules/provisioning.ts) read the file
against [fake systems](../../packages/test/systems/README.md). A claim anywhere else fails,
because no run is handed its document.

| Case                                                                            | What the proof checks                                                                                      |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [Apps and files](../../core/plugin/specs/schema/provision/__setup__/install.ts) | The installer plans and runs the exact steps, a plugin's own script by its exact bytes.                    |
| [Defaults](../../core/plugin/specs/schema/provision/__setup__/bricks.ts)        | The installer writes the key in a disposable home and plans the restart. The restart is recorded, not run. |
| [Checks](../../core/plugin/specs/schema/provision/__setup__/bricks.ts)          | A read of the machine finds the check in the Library and answers the value of each state of the tool.      |
| [Settings](../../core/plugin/specs/schema/provision/__setup__/bricks.ts)        | A command and a Machinefile keep each listed value and refuse any other.                                   |

Never read a field in the proof and hand its value on. The product could stop reading
it and the proof would still pass. The [set and undo proof](../../core/plugin/specs/effecttest/proof/__setup__/effecttest.ts)
covers the code of a store plugin's setting, which the engine finds by name. For a setting that
accepts arbitrary text, `proves` exercises values supplied by its own case. A pack has no effect runner.
A [property proof](../../core/kernel/schema/proof.ts) must pass with the
property present and fail when removed. It must also fail when a boolean
or a choice with another allowed value is swapped.
[Schema coverage](../reference/schema-coverage.md) gives each check one state.

- **Proved** requires a case. Alongside the manifest cases, the rule reads
  [contributions](../../core/plugin/specs/schema/contributions.cases.yaml)
  and [provisioning cases](../../core/plugin/specs/schema/provision.cases.yaml).
- **Declared without a consumer** requires a [reason](../../core/plugin/specs/schema/no-consumer.yaml).
  The reader accepts the field. A [source check](../../specs/architecture/surface/consumers.test.ts)
  watches for new reads, including a value handed on whole or as another type. The installer
  proof observes reads during install, update and `spwn settings set`. When a consumer appears, replace the declaration with an effect case.
- **Pending** records a missing proof. Delete the pending line when a case covers it.

Duplicate and obsolete claims can fail the checks. Regeneration alone does not establish
agreement between an independent JSON Schema validator and the reader.

The [effect tests](../../core/plugin/specs/effecttest/proof/__setup__/check.ts)
run on fake systems that have the required programs. They start fresh
and from the relevant preloaded cases. Set and undo must restore what
the programs read and what the files hold. A real undo can still fail.

Use the [emulator](../../packages/test/double/README.md) for Ubuntu and
macOS and a fake hypervisor for the fleet. Model a new program. Avoid
writing canned replies to real commands. Keep the
[existing exceptions](../../packages/test/systems/typed.txt) within their
[limit](../../specs/architecture/ceilings.txt).

In [simulated runs](../../specs/architecture/__setup__/rules/schedule.ts), product code
must reach time, randomness, processes, files and sockets through the kernel.
Only the real kernel adapter may reach the system directly.
A passing fake establishes behavior against that model. Use the [system cases](../../packages/test/systems/README.md)
to check where a real run has attested the model.

## How do I check the manual?

Use a Linux checkout with full history. The [ledger test](../../specs/port/ledger/ledger.test.ts)
reads past merges. A limit is compared with the one `origin/main` had where
this branch last took it, so fetch `main` before you run them.

Run these checks from the root of the checkout.

```sh
bun test specs/architecture/rules/repository.test.ts specs/port/ledger
make generate
bun test specs/architecture/surface app/cli/specs/command/reference
make lint
```

Inspect `git status --short`. Regeneration can repair a stale page before the test reads it.
To detect drift in a checkout, run the surface test before regenerating as well.
The lint target checks layout, links, Markdown, types and other repository rules.
It also builds the macOS programs.

## What runs on Linux?

Use the bench's shared wrapper for light runs and its full gate for `make check`.
Keep the full run out of a shared session.

| Target             | Scope                                                                      |
| ------------------ | -------------------------------------------------------------------------- |
| `make test`        | The door and its Cargo tests, the Bun suites and the members' test scripts |
| `make native-test` | The native desktop's Cargo tests, with the Next frontend built             |
| `make stories`     | Desktop stories and visual comparisons in a browser                        |
| `make check`       | Lint, test and stories                                                     |
| `make skeleton`    | The Darwin build, lint, door tests and Bun suites                          |
| `make build`       | The Darwin build for arm64                                                 |

The [Check workflow](../../.github/workflows/check.yaml) runs lint, test, build, the native
desktop's Cargo tests, the desktop stories and `make port-hardened` on pushes and pull requests
to `main`. The stories run in Chromium and WebKit on the system the references were recorded on,
Ubuntu 24.04 for arm64. `make port-hardened` builds the port's engine and tries to make a
stranger's file run through it.

Two more workflows run on every push to `main` that changes more than Markdown, and on a pull
request that changes what they prove.
[Real](../../.github/workflows/real.yaml) marks its own throwaway runners. It runs `make real` on
Linux, `make mac-real` on macOS, and the suites of a marked guest on both.
[Mac](../../.github/workflows/mac.yaml) runs `make mac-bundle` and the five targets of `make mac`
on virtual Macs, with no signing identity. `mac-door` takes the door a Linux job linked at the same commit.

GitHub cancels a job after about fifteen minutes when it finds no Mac for it. The jobs on a Mac
therefore wait for each other, one at a time across both workflows. A pull request from a fork
asks for no Mac, and `main` proves it after the merge. Both workflows run again on `main`
[each day](../../specs/architecture/played/macs.test.ts), which makes up for a Mac nobody found.

A file of tests that no job runs, or a target that runs tests and that no job makes, turns the [architecture checks](../../specs/architecture/played/played.test.ts)
red. Give it a job. When none can hold it, add it to the
[list](../../specs/architecture/played/unplayed.txt) under who runs it and why no job does.
A line of that list turns red once a job runs its file.

The Native job holds [the gate](../../app/desktop/native/src/next.rs) that decides which acts a
page of the window may ask of the engine. A change that opens it to one more act turns the job
red until [its tests](../../app/desktop/native/src/next_test.rs) say so too. `make native-test`
needs the `libwebkit2gtk-4.1-dev` package. The tests that read a real Mac appear in its output as
`ignored, runs on a Mac alone, by make mac-native`. The Mac workflow runs them.

A red story leaves its picture and its reasons in `.artifacts/desktop/stories/red/`. The workflow
keeps them as the artifact `red-stories`. A measured part that differs is outlined: dashed where the
reference has it, solid where it is drawn. The run is also red when a story file ran no test, when a
recorded reference was not measured or when a test was skipped.

The [bundle check](../../specs/shipped/__setup__/unproved.ts) refuses
unreadable metadata or a `specs/` or `fake/` input. For the native
door, run `make door-test` for the Rust verbs on temporary files and
sockets. Build with `make door` before the [addon tests](../../core/engine/system/internal/infrastructure/local/__tests__/door.test.ts).
The [placement test](../../core/engine/system/specs/files/placed/placed.spec.ts)
also loads it from a compiled program.

### When do I need another environment?

- Use `make real` for cell specs in a marked Linux guest. `make mac-real` covers the
  contract suites in a macOS VM. See [the cell](../../packages/test/cell/README.md).
- `make kernel-cases` and the [guest checks below](#what-can-reach-a-real-system)
  have separate restrictions. Read the [targets](../../Makefile) and the
  test's guard before choosing a runner.
- `make fleet-target` and `make library-target` report refusals on the fake systems.
  They can be red by design. Compare the refusal lists and counts with the
  same targets on the base commit.
- Use `make weight` on a marked Linux guest and `make mac-weight` in a macOS VM
  to check the [budgets](../../specs/shipped/weight/budgets.txt) of the shipped
  programs. Inspect `.artifacts/weight/`. A missing measurement or an exceeded
  budget fails the check. Compare measurements on the same kind of guest.

Run `bun specs/shipped/weight/__setup__/idle.ts` from the root on Linux
with procfs and 100 clock ticks per second. It starts the source engine
in a disposable home with one stopped guest and a 73 MiB emulated Tart.
Three readers follow devices and operations alongside the status and notice
watches and two Activity charts for the same machine. Each devices reader
must receive a fresh list on both visits. After settling, each state gets a minute. Hidden allows no new
window calls and at most two Tart launches. Visible allows six calls and
seven launches. CPU is reported as a percentage of one core, separately
for the engine and its children. The test drives the desktop adapter
directly. It excludes WebKit, the native panel and real guest workloads.
The [notice reader test](../../core/engine/engine/internal/application/__tests__/notices.test.ts)
advances a simulated clock across two five-minute intervals.

Run `bun specs/shipped/weight/__setup__/idle.ts --fresh` to check a quiet
watch after backoff. A second client renames a guest. After another quiet
period the test changes the emulated Tart state directly and checks that
the same watch reports the start within five seconds and then the stop.

### What can reach a real system?

Run guest tests only on the designated disposable guests. A PATH double
cannot intercept absolute paths such as `/usr/bin/ssh`, `/usr/bin/sudo`,
`/usr/bin/security` or `/bin/sh`. The [bin guard](../../packages/test/double/src/bin.ts)
checks `/var/tmp/spwn-proof-guest` before supplying a bin to a built
engine. The scripted exception is only for a test's own scripts.

Some target descriptions name `tmp-bench4`. The guard checks marker
contents, currently accepting the label `tmp-bench3`,
`tmp-desktop1-build` or `tour-mac` in its prescribed format. Since 2026-12-23 it also accepts
`github-actions throwaway runner`, so that these suites run on every change. Those words count only
on a runner that GitHub hosts, and only [Real](../../.github/workflows/real.yaml) writes them. On a
person's machine or a self-hosted runner they mark nothing. The guard keeps an accident out, not an
intent: a person who writes the marker and sets `GITHUB_ACTIONS` and `RUNNER_ENVIRONMENT` by hand
has marked that machine. `make real` reads the words alone, on Linux. A hostname alone cannot
authorize a run. Leave the marker in place and stop on refusal.

- `make guest-adapters` uses the real fingerprint tool. Only the macOS
  guest exercises the [keychain service](../../specs/adapters/README.md).
- `make guest-engine` runs the engine's proofs on a guest's files, some laid by `sudo`,
  and on macOS checks what the engine leaves on the Mac.
- `make guest-sheet` checks on a marked macOS guest that nobody is waited for where no finger can be read.
- `make guest-unseen` asks for Touch ID on a Mac where no session is open
  on the screen. GitHub's Macs have one open, so only `tour-mac` runs it.
- `make port-ssh` uses a real SSH server and client and checks the guest
  connection and agent as well as both ends against library peers.
  [Setup](../../specs/port/ssh-settle/run.sh) uses temporary keys and,
  on Linux, Docker and network downloads. Cleanup runs on exit but can
  fail. Check for leftovers after interruption. The default suite runs
  only the [capability test](../../specs/port/ssh-settle/capabilities.test.ts)
  in this folder. It asserts the expected missing algorithms.
- `make attest` runs the named cases on the real programs of the guest.
  It [refuses](../../packages/test/systems/README.md#when-does-a-real-run-refuse-to-start)
  before any program starts when something is missing.
- `make attest-linux` asks the real programs of an Ubuntu container it
  makes itself. It needs Docker and no marked guest. Check the
  [pending cases](../../packages/test/systems/pending.txt) before
  relying on the model for another program or platform.
- `make store-installs` installs one plugin of the store by each way it
  installs on Linux (APT, a script, mise, uv, Bun) from its real source, in an
  Ubuntu container it makes itself, starts its command and removes it. It needs
  Docker and the network, so a source that is down makes it red.

### Which measurements count?

The [weight checks](../../specs/shipped/weight/__setup__/weight.ts)
measure program sizes, CLI startup and status, and engine memory at
startup, idle, after load and again 30 seconds later. Linux uses resident
size. macOS uses physical footprint and also checks its peak. Retained
load is the lowest reading in the two seconds after load. The highest
sample during load is informational. Unanswered calls can invalidate
the measurement.

The [budget test](../../specs/shipped/weight/weight.test.ts) refuses
increases from the base branch. `OWED` records an unavailable measure
with a reason. For `make mac-weight`, copy the Linux build's
`.artifacts/guest-programs/` to the same location in the VM. The
default channel is Next.

## What needs a macOS VM?

Use a disposable build VM with the same revision and dependencies as the Linux checkout.
Changing `HOME` alone cannot isolate the desktop. WebKit can still write in the
signed-in user's Library. The [footprint tests](../../app/desktop/native/src/footprint_test.rs)
inspect the host's own source and cannot account for everything its dependencies write.
Use Node, Corepack, the pinned Bun, Rust and the Xcode command line
tools. Put the pinned Bun first on PATH. Use the project's pnpm
version through Corepack. A different major can rewrite the lockfile.
For an offline guest, transfer the commit in a Git bundle and supply the
verified package archives and dependency cache. Install with
`pnpm install --frozen-lockfile`.

Supply the Linux build's `.artifacts/door/shipped/` at the same path.
`mac-door` requires the addon, its checksum and the recorded tree.
It rejects a dirty `native/door`, a different tree or a copy identical
to the Mac's own build. Run `make -k mac` in the VM. The guard
requires `kern.hv_vmm_present` to return `1`. Inspect all five
targets. Continuing after a failure does not clear it.

| Target        | What it exercises                                                                |
| ------------- | -------------------------------------------------------------------------------- |
| `mac-test`    | The Bun suites with a door built on macOS                                        |
| `mac-door`    | The system brick through the door linked on Linux, then restores the local build |
| `mac-stories` | The CLI project, through a door built on macOS                                   |
| `mac-native`  | Cargo tests of the door and native desktop with the Next frontend built          |
| `mac-menubar` | Swift menu bar stories and panel placement                                       |

A Linux cross-build alone leaves these behaviors untested. Inspect
`.artifacts/` and any leftovers after failures. The native test step
tries to remove Tauri's `gen/` folder. Use a throwaway checkout and
home even when the tests clean up their own files.
Record the revision, environment, commands, results and any checks still outstanding.
