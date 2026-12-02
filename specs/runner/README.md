# runner

The merger's gate as one command: its suites cut over the new Mac mini's guests by their load, at most one heavy suite at a time on the mini, each pass reused while nothing it read has changed.

| File                   | Holds                                                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `__setup__/suites.ts`  | the gate's suites: the merger's commands, one per exit code its gate writes, each with its host class, heavy or not, flaky or not |
| `__setup__/trace.ts`   | strace's lines read as accesses: each path a process read, listed, looked for, wrote or ran                                       |
| `__setup__/observe.ts` | the inputs of a run: every path of the tree it read before writing it, and what its git commands asked                            |
| `__setup__/tree.ts`    | the commit's tree as git holds it, each input valued from it, and the refusal of a run that read what git does not hold           |
| `__setup__/facts.ts`   | the fixed part of every key: the toolchain, the oracle, the runner's own tree and the epoch                                       |
| `__setup__/store.ts`   | the kept passes, by suite, fixed key and digest of the inputs, with the flaky rule                                                |
| `__setup__/shard.ts`   | the cut of the suites over the hosts: the heavy ones as one chain, the light ones in the gaps                                     |
| `__setup__/run.ts`     | the program: `plan`, `job`, `record`, `report`, and `local`, which `make run` runs                                                |
| `guest.sh`             | its half on one guest: the clone, its install, and one verb of the program                                                        |
| `hub.sh`               | its half on the mini's host: ssh, scp and the heavy-run lock, nothing installed                                                   |
| `epoch`                | the number to bump by hand to drop every kept pass at once                                                                        |

## What a key holds

A pass is kept under two keys:

- **The fixed key**: the suite and its command; the Bun that runs and the one `.bun-version` pins; Go, Node, cargo, the system and its release; the root `package.json`, which pins pnpm; the sha256 of each toolchain package in `.artifacts/packages`; the lockfile; the tree of `__legacy__/go` and of each root path the oracle reads (a superset of the oracle's sum); the runner's own tree; the epoch.
- **The inputs**: what the run read, measured rather than declared. Each suite runs under `strace -f`, and every path of the clone that a process opened, listed or looked for before writing it is an input. Each input is valued from git at the commit: what stands at the path (a file's blob id and mode, a folder, or nothing), the names a folder holds, or a subtree's id. A git command the run ran is keyed by what it asked: the tree at the paths it named, or the commit and every ref for one that can read history.

A later tree reuses the pass only when every input is valued exactly as before. A suite that reads a file is rerun when one byte of that file changes. It keeps its pass when a file it never read changes.

## Why a hit cannot hide a red

- A run is keyed only when it began in a clone equal to its commit, cleaned of every file git does not hold, under strace. A run on macOS, with no strace, or with the cache off still gives its exit, and is never kept.
- A run that fails under strace is run again plain in a clean clone, and the plain run's exit is the suite's: strace slows a suite and a clock inside it may fail (the oracle's memory test did, on bench 2). Such a run is kept, as a failure, only when the plain run fails too.
- The run is unkeyable when it reads a path git does not hold, which it did not write, outside what the fixed key holds another way. That covers pnpm's install, the toolchain packages and cargo's build of the door. The same goes for a path strace printed cut short.
- Only passes are kept. A failure is counted against its inputs, and against every pass whose inputs match the tree it failed on, and neither is reused again.
- A suite declared flaky (the stories, the differential, the worlds, the mac gate), or one that has both passed and failed on the same inputs, is reused only after two passes and no failure.

What the key cannot see is outside the clone: the host's own files, the network, the clock. The suites' own rules keep them out (a test never reads its HOME). Bumping `epoch` drops every kept pass.

## For the merger

`make check` and your gate scripts stay the verdict until the orchestrator rules on the cache in your path (design `TEST-SYSTEM.md` 7.3). The runner runs the same suites as your gate. Its guests are benches 2, 3 and 4 and `tmp-desktop1-build`, all reached through the mini, which is the hub.

From this Mac, with `<branch>` the branch to gate, `<sha>` its tip and `<base>` the `rework/skeleton` it was merged with, the bundle a full one of the branch (the guests clone from it):

```sh
M="ssh -o BatchMode=yes -o IdentitiesOnly=yes -i ~/.ssh/id_ed25519 jterrazz.ops@jterrazz-mac-mini-new"
git -C <clone> bundle create /tmp/runner-gate.bundle <branch>
$M 'mkdir -p /tmp/spwn-runner' && scp -o IdentitiesOnly=yes -i ~/.ssh/id_ed25519 /tmp/runner-gate.bundle jterrazz.ops@jterrazz-mac-mini-new:/tmp/spwn-runner/gate.bundle
git -C <clone> archive <sha> specs/runner/hub.sh specs/runner/guest.sh | $M 'tar -x -C /tmp/spwn-runner --strip-components=2'
$M 'bash /tmp/spwn-runner/hub.sh /tmp/spwn-runner/gate.bundle <sha> <base> on'
```

The last line is the one command. It prints the plan, a line as each suite starts and ends, and the report: one line per suite (host, exit, seconds, reused or run, keyed or why not), then `gate=<0|1>`. It exits with that gate. Logs stay in `/tmp/spwn-runner-logs/` on the mini. Give `off` for `on` to run every suite uncached, and a sixth argument `lint,test` to run those suites alone. The mac suite's exit is `make -k mac`'s own, so its known reds are still judged by your `merger-mac-verdict.sh` on `/tmp/spwn-runner-logs/mac.log`.

On one bench, in a clone equal to its commit, `make run [CACHE=off] [SUITES=lint,test]` runs the suites of that host's classes one after the other, with the same keys, its store in `~/.cache/spwn-tests`.
