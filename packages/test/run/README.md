# Run folder

Every `bun test` started at the root gets one temporary folder of its own. The [preload](../specs/__setup__/preload.ts), named in
[`bunfig.toml`](../../../bunfig.toml), sets `TMPDIR` to it, removes it after the last file and fails the run when a
test left something in it.

## How does a proof clean up?

- Remove a folder in the test that made it: `onTestFinished`, or a hook of the test file itself.
- For a folder a shared setup keeps across files, call `lastingFolder` of `@spwn/test/run`. The run removes it.

Two habits look right and remove nothing. Bun ends a test run without the `exit` event, and a hook registered by a
shared module as it loads runs only for the first file that imports it. Rule
[R-08](../../../specs/architecture/__setup__/rules/leftovers.ts) refuses both.

## What if a run is killed?

The next run sweeps the folder of any run whose process is gone. It asks the mark a run writes inside, `.run`. A
folder that only bears such a name stays as it was. A folder closed by its mode, the run's own included, is opened
again first. What still cannot be removed is named on stderr and left. It never fails the run.

## What is not watched?

The check reads the folder of the run and nothing else. It does not see:

- a folder made anywhere else: `/var/tmp`, the home, the repository, or `/tmp` by a path that does not come from
  `tmpdir()`. R-08 refuses only a literal `/tmp` handed to `mkdtemp`;
- what a story of the command line leaves. Its [stand-in](../../../app/cli/specs/__setup__/stand-in.ts) removes its own
  short home and looks nowhere else;
- the suites of a cell, of a guest and of the desktop.

## Which programs of the computer may a proof start?

On Linux `make test` runs the Bun suites under a [guard](guard.c) that asks the kernel to be told of every start. Only
the programs of [`reach.txt`](../route/reach.txt) start, and the files the proofs write themselves. Any other one is
refused, and the run fails and names it, even when the proof hid the refusal. A script is judged with the program its
first line names. What a run leaves behind is judged for one more second, then killed. Each story of the command line runs
under the same guard with a [shorter list](../../../app/cli/specs/__setup__/bounded.ts).

- Put a double of the program on the PATH of the proof.
- Prove a real program in a [cell](../cell/README.md).
- The list holds for the whole run, never for one proof. `iconv` is on it for
  [`followed.test.ts`](../../../app/engine/specs/whole/fleet/followed.test.ts) alone. That proof follows each repair
  word for word, and `iconv` reads and writes only its scratch home.
- `test` is on it for [`shell.test.ts`](../../../core/machine/plugin/specs/plugin/budget/shell.test.ts) alone. A plan
  asks a machine whether a path is there with `test -e`, and that proof holds the answer of this computer's own `test`
  against the one its shell gives. `test` only looks.
- `stat` is on it for [`identity.test.ts`](../../../core/engine/engine/specs/engine/guest/identity.test.ts) and
  [`hostile.test.ts`](../../../core/engine/engine/specs/engine/guest/hostile.test.ts) alone. An erase in a guest asks
  `stat` which folder stands at a name, and these proofs run the guest's own words on a scratch home. `stat` only looks.
- `du` is on it for [`scripts.test.ts`](../../../core/machine/plugin/specs/plugin/agents/scripts.test.ts) alone. A skill
  is fetched under a size limit that its step measures with `du`, and that proof runs the whole step in its scratch
  home. `du` only reads sizes.
- A Mac offers no such guard. Nothing is held there.
- A throwaway guest that its [marker](../../../docs/guides/test.md) names runs `make kernel-cases` and
  `make guest-engine` without the guard: they use `sudo`, and the guard takes that right away. On any other computer
  the same commands stay under it.

## Why does a suite with a browser not hear of the network?

Chromium drops every load that is opening its connection when an address of the computer changes
(`net::ERR_NETWORK_CHANGED`), a load from localhost too. On Linux a container that lives two seconds changes one as it
starts and one as it ends. A spec file loaded at that moment fails with `Failed to fetch dynamically imported module`,
or its page never gets ready (`The iframe … did not become ready`), and none of its tests run. The suites and the
browser stories of the [window](../../../app/desktop/package.json), and the suite of the
[components](../../../ui/components/package/package.json), therefore start through [`unmoved.ts`](unmoved.ts), which
refuses their processes the one socket that brings this news. A file that does not load for another cause still fails
the run and is named.
