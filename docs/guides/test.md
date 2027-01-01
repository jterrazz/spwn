# Test

Choose the smallest proof that would catch your mistake, run it, then run the checks for what you
touched. This page stays on Linux, with invented machines. For the few proofs that need a real system,
see [Test on a real system](test-on-a-real-system.md).

| You changed                          | Start with                                                                                                                 |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| A rule, a call or an adapter         | [The nearest spec](#how-do-i-prove-one-change)                                                                             |
| A command people type                | [A terminal story](#prove-a-command-with-a-story)                                                                          |
| A plugin or a field of its file      | [An effect case](#what-does-an-effect-case-prove)                                                                          |
| A page, or something it is made from | [The manual's checks](#how-do-i-check-the-manual)                                                                          |
| Several units, or a whole program    | [What the program must keep](#what-must-a-change-to-the-program-preserve), then [everything on Linux](#what-runs-on-linux) |

## How do I prove one change?

[Prepare the checkout](develop.md#what-do-i-need-in-a-fresh-checkout) first. Then run one spec by its path:

```sh
bun test apps/cli/specs/command/reference
```

- **Put a unit test beside its module**, in `__tests__/`. What a unit's tests share goes in its `specs/`.
  Work across units goes in the `specs/` of the root.
- **Tell the story where it runs.** Put `// Given -` above the setup and `// Then -` above the checks that prove
  the outcome. Use `// When -` for a distinct action. A named callback carries its own markers. An inline table
  can describe the shared setup once. Shell tests print each step with `echo`.
- **Watch a new guard fail once.** Break what it guards, and check that it fails for the right reason.
- **Compare the whole output, word for word.** Change the expected text only when the words are part of your
  change.
- **Never reach a real person's things.** Use a throwaway home and the [doubles](../../packages/test/double/README.md)
  the spec gives you: no keychain, SSH file, permission or machine of anyone. What ships
  [has no path to a double](../../specs/architecture/__setup__/rules/composed.ts).

### Which boundary proves it?

Run the [built CLI](#prove-a-command-with-a-story). After a [rename](../../apps/cli/specs/stories/machines/rename-running-linux.spec.yaml),
read the logs by the new name and verify the original id. Check each [port](../../packages/extensions/machines/ports/specs/ports/page/page.test.ts)
against its audience and Share action.

Follow [first launch](../../apps/desktop/specs/website/window/guide.spec.ts) in both browsers.
Open [jobs](../../apps/desktop/specs/website/window/jobs.spec.ts) by keyboard and reload each address.
Check the [visit list](../../apps/desktop/specs/website/window/checks-cr.spec.ts) independently.
The [Tauri stand-in](../../apps/desktop/specs/website/window/policy.spec.ts) records requests.
Only a native run proves window placement.

Keep a unit test when you need to choose a condition the public path cannot reproduce. Explain which one.

- Supply a [release stamp](../../apps/cli/infrastructure/outbound/terminal/__tests__/version.test.ts) absent from the [development build](../../apps/cli/specs/stories/help/version.spec.yaml).
- Enumerate [override combinations](../../packages/core/machine/setting/internal/domain/__tests__/level.test.ts), then [reopen stored settings](../../packages/core/machine/setting/specs/setting/levels/).
- Interrupt [concurrent reads](../../packages/core/machine/plugin/internal/application/__tests__/managed.test.ts) and check [imported files](../../packages/core/machine/plugin/specs/plugin/imported/imported.test.ts) separately.
- Reverse [chart replies](../../apps/desktop/src/infrastructure/outbound/engine/__tests__/visible.test.ts) or [wake the window](../../apps/desktop/src/infrastructure/outbound/engine/fleet/__tests__/series.test.ts).
- Supply [saved switch names](../../apps/desktop/native/src/chosen_test.rs) without changing system preferences. A [Swift story](../../apps/desktop/native/macos/menubar/sources/stories/Choices.swift) toggles each switch in a temporary domain.
- Read the [journal](../../apps/engine/__tests__/program.test.ts) during notification. A later read can hide an early signal.

Check [wiring](../../specs/architecture/rules/composition.test.ts) and [packaged permissions](../../specs/shipped/plist/capabilities.test.ts)
as static contracts.

### Prove a command with a story

A story is a YAML file: a command, its exit code, and exactly what it prints. This one shows that a rebuild is
refused and leaves the disk alone:

```sh
pnpm --filter @spwn/cli run test:stories specs/stories/machines/rebuild-unavailable.spec.yaml
```

- **Add a new passing story to [the list](../../specs/stories/passing.txt)**, or the project does not run it.
  [Checks](../../specs/architecture/ceilings/) keep the gaps from growing.
- **End its name in `-linux.spec.yaml` when it needs a fleet without This Mac, or its device key or login keychain.**
  Those stories run on Linux only, so that a Mac running the tests never joins the fleet or opens its own keychain.
- **A story that uses `replies.json` must carry it.** Without a matching reply, the call can reach the host, and a
  throwaway home cannot stop that.
- **A story cannot bring its own `env`, `serve` or code.** [A rule](../../apps/cli/specs/runner/stories/stories.test.ts)
  refuses it. The [runner](../../apps/cli/specs/stories/cli.specification.ts) gives each story a home. Put
  `spwn-next-open` in its folder, and a [stand-in](../../apps/cli/specs/__setup__/stand-in.ts) opens the built
  engine for it.

`make test` runs the CLI stories in the [passing list](../../specs/stories/passing.txt).
On Linux, `make cli-stories` runs the whole collection and compares the report to that list.
Check the report for the commands and outcomes you meant to exercise. A closed-app response proves
the refusal alone.
`make skeleton` leaves the CLI project out.

## What must a change to the program preserve?

**A call keeps its word.** Prove each declared outcome in its unit, with the exact output and errors. For an
extension, also run the [host contract](../../packages/core/engine/__tests__/extensiontest/) and the check of its
[manifest](../../specs/extensions/manifest/manifest.test.ts).

**The core works without the extensions.** [One test](../../apps/engine/__tests__/extensions.test.ts) compares what
the core declares with and without them. It deletes no file. When you remove an extension, drop its line,
regenerate, build, run the core suites and look at what else moved.

**The whole story still holds.** [It](../../apps/engine/specs/whole/story/story.test.ts) crosses the fleet, the
pages and the menu bar. The [demo documents](../../apps/engine/specs/whole/documents/documents.test.ts) expect certain
refusals on listed pages. Neither proves that each button reaches a live call, so check the action and its handler.

**The borders hold.** The [architecture fixtures](../../specs/architecture/README.md) check imports, layers and exact
refusals. [API coverage](../reference/api-coverage.md) counts declarations. It does not prove that each is used.

### Starting, stopping and reading

A read should leave nothing behind. The [footprint test](../../apps/engine/specs/whole/footprint/footprint.test.ts)
puts another program's files in a home, reads, kills the engine, restarts it, and compares the home. It also
checks that Tart, which runs the virtual machines, never started.
[The exceptions](../../apps/engine/specs/whole/__setup__/footprint.ts) are the state folder and device ID of `gh`, and
an empty `.npm`.

The [lifecycle tests](../../apps/engine/specs/whole/life/) and the [engine tests](../../apps/engine/__tests__/) cover a
closed input, signals, a second engine, locks, stale sockets, private modes and
[a failure after files exist](../../apps/engine/README.md). A clean quit can leave machines running.

A [separate test](../../apps/engine/specs/whole/footprint/mac.test.ts) runs the binary in a marked macOS guest, and
holds page reads to [the commands allowed](../../apps/engine/specs/whole/footprint/reads-on-a-mac.txt). It leaves out
the real keychain, devices and prompts.

## What does an effect case prove?

That a field of a plugin's file does something, not only that it can be read. A
[schema case](../../packages/core/plugin/specs/schema/manifest.cases.yaml) gives the reader a small document and the refusals to
expect. An [effect case](../../packages/core/plugin/specs/schema/provision.cases.yaml) hands the document to
[the engine's own bricks](../../specs/architecture/__setup__/rules/provisioning.ts), on
[invented systems](../../packages/test/systems/README.md). An `effect` claim anywhere else fails, because no run
receives its document.

| Case                                                                               | What it checks                                                                                           |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [Apps and files](../../packages/core/plugin/__tests__/schema/provision/install.ts) | The installer plans and runs the exact steps, a plugin's own script by its exact bytes                   |
| [Defaults](../../packages/core/plugin/__tests__/schema/provision/bricks.ts)        | The installer writes the key in a throwaway home and plans the restart. The restart is recorded, not run |
| [Checks](../../packages/core/plugin/__tests__/schema/provision/bricks.ts)          | A read of the machine finds the check in the Library and answers each state of the tool                  |
| [Settings](../../packages/core/plugin/__tests__/schema/provision/bricks.ts)        | A command and a Machinefile keep each listed value and refuse any other                                  |

**Never read a field in the test and pass its value on.** The product could stop reading it, and the test would still be
green. The code of a store plugin's setting has [its own proof](../../packages/core/plugin/__tests__/effecttest/proof/effecttest.ts),
which sets it, undoes it, and compares what programs read and files hold. A real undo can still fail. A setting that accepts
any text lists its trial values under `proves`. A pack has no effect runner.

A [property proof](../../packages/core/kernel/schema/proof.ts) passes with the property and fails without it. It also fails when a
boolean or a choice takes another allowed value.

[Schema coverage](../reference/schema-coverage.md) gives each field one state:

- **Proved**: a case covers it, in the manifest cases, the
  [contributions](../../packages/core/plugin/specs/schema/contributions.cases.yaml) or the effect cases.
- **Declared without a consumer**: the reader accepts it and nothing uses it, for
  [a written reason](../../packages/core/plugin/specs/schema/no-consumer.yaml). A
  [check](../../specs/architecture/surface/consumers.test.ts) watches for the day something reads it. Then write an effect
  case instead.
- **Pending**: the proof is missing. Delete the line when a case covers it.

Claims that repeat or no longer apply can fail too. None of this proves that another JSON Schema validator agrees with our
reader.

### Write to the model, not to the answer

When a case needs a program the [emulator](../../packages/test/double/README.md) does not know, teach it the program. Do not
write a canned reply to a real command. The [existing exceptions](../../packages/test/systems/typed.txt) stay under
[a limit](../../specs/architecture/ceilings.txt).

Product code reaches time, randomness, processes, files and sockets through the kernel, so that a
[simulated run](../../specs/architecture/__setup__/rules/schedule.ts) can replace them all. Only the kernel's real adapter
touches the system. A green fake proves the behavior against the model. The
[system cases](../../packages/test/systems/README.md) say where a real run agreed with it.

### How many tests rest on simulated programs?

About 37 in 100 test files. `bun specs/architecture/ceilings/__setup__/simulated.ts` counts them again, part by part:
every file named `.test.ts`, `.test.tsx` or `.spec.ts`.

A file counts when it, or a file it loads, holds the emulator or writes a program that stands in for a real one, such as
`tart` or `apt-get`. When such a file is green, Spwn does the right thing if the real program answers as the simulated one
does. The other files need no such program: they prove rules, texts and files alone. The number leaves out the tests of the
emulator itself, the desktop app's Swift tests and the [stories](../../apps/cli/specs/stories/). It is no target: a higher
number says that more of the behavior waits for a [real system](test-on-a-real-system.md) to agree.

[A check](../../specs/architecture/ceilings/simulated.test.ts) goes red when the number above is more than five away from
the count.

## How do I check the manual?

Use a Linux checkout with its full history, and fetch `main`: limits are compared with
`origin/main`.

```sh
bun test specs/architecture/rules/repository.test.ts
make generate
bun test specs/architecture/surface apps/cli/specs/command/reference
make lint
```

Then read `git status --short`. To learn whether a page had gone stale, run the surface tests before `make generate`
too: regenerating repairs the page before the test reads it. `make lint` checks layout, links, Markdown and types, and
builds the macOS programs.

## What runs on Linux?

| Target             | What it runs                                                               |
| ------------------ | -------------------------------------------------------------------------- |
| `make test`        | The door and its Cargo tests, the Bun suites and the members' test scripts |
| `make native-test` | The native desktop's Cargo tests, with the Next window built               |
| `make stories`     | The desktop's stories, measured in a browser                               |
| `make check`       | Lint, test and stories                                                     |
| `make skeleton`    | The macOS build, lint, door tests and Bun suites                           |
| `make build`       | The macOS build for arm64                                                  |

`make check` is long and heavy. Do not run it on a machine other people are using. For the door alone, `make door-test`
runs the Rust on throwaway files and sockets. Run `make door` before the
[addon tests](../../packages/core/engine/system/internal/infrastructure/local/__tests__/door.test.ts); the
[placement test](../../packages/core/engine/system/specs/files/placed/placed.spec.ts) also loads it from a compiled program.

### What CI runs for you

| Workflow                                    | When                                                                                          | What                                                                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [Check](../../.github/workflows/check.yaml) | Pushes and pull requests to `main`                                                            | Lint, test and the desktop stories, each in parts, build, the native desktop's tests, `make hardened`                        |
| [Real](../../.github/workflows/real.yaml)   | Each day, pushes to `main`, pull requests that touch what it proves; never for Markdown alone | `make real` on Linux, `make mac-real` on macOS, the suites of a marked guest on both, and `make store-installs`              |
| [Mac](../../.github/workflows/mac.yaml)     | The same                                                                                      | `make mac-bundle` and the targets of `make mac` on virtual Macs, `mac-test` on `main` and each day, with no signing identity |

`make hardened` builds the engine and tries to make a stranger's file run through it.

**A Mac can be missing.** GitHub cancels a job after about fifteen minutes when it finds no Mac for it. The jobs on a Mac
wait for each other, one at a time across both workflows, in two lines: one for pull requests, one for `main`. A pull request from a fork asks for no Mac, and `main` proves it
after the merge. `make mac-test` takes half an hour there, so only `main` and the day run it. The [daily run](../../specs/architecture/played/macs.test.ts) makes up for a Mac nobody found.

**A draft asks for no Mac.** Mark the pull request ready and its Mac jobs start on the head as it is, without a push.
Until each has passed, the checks Macs and Guest Mac are red on a pull request that needs them, because GitHub counts a
job left out as passed. A new push ends the runs of the head before it.

**On `main`, a run that started always finishes.** GitHub has few Macs, so a newer run of the workflow Mac takes
the place of the one still waiting to start. A commit merged just before another can then have no Mac run of its own:
the next one proves both.

**Every test file is played by a job, and so is every target that runs tests.** One that no job runs turns the
[architecture checks](../../specs/architecture/played/played.test.ts) red. Give it a job, or add it to
[the list](../../specs/architecture/played/unplayed.txt) with who runs it and why no job can. The line turns red once a
job does.

**Test and Stories each stand for several jobs.** Their files are dealt out so that the parts take about as long, by
[what each file took](../../packages/test/route/seconds.txt); a file that list does not name is dealt all the same. Run
one part yourself with `make test-bun PART=2/4`, and read the red part, not Test, for what broke. Test then compares the
reports of its parts with the files on the disk: one that ran nowhere, or twice, turns it red. When a part grows much
longer than the others, download its run's `test-*` reports into `.artifacts/parts/`, run `make test-ran`, and copy the
`seconds.txt` it leaves there over the list.

### When a desktop job is red

- **Native.** This job holds [the gate](../../apps/desktop/native/src/next.rs) that decides what a page of the window may
  ask of the engine. Open it to one more act, and it stays red until
  [its tests](../../apps/desktop/native/src/next_test.rs) say so too. To run it yourself, install `libwebkit2gtk-4.1-dev`.
  Tests that read a real Mac show as `ignored, runs on a Mac alone, by make mac-native`.
- **Stories.** They run in Chromium and WebKit on Ubuntu 24.04 for arm64, where the references were recorded. A red one
  leaves its picture and reasons in `.artifacts/desktop/stories/red/`, and CI keeps them as `red-stories-<part>`. A part that
  moved is outlined: dashed where the reference has it, solid where it is now. The run is also red when a story file ran
  no test, a reference was not measured, or a test was skipped.

## Next

- [Test on a real system](test-on-a-real-system.md) covers throwaway guests, a macOS VM, and what the programs weigh.
- [The repository's rules](../../specs/architecture/README.md) explain a refusal of the architecture checks.
- [Release](release.md) picks up when the proofs are green.
