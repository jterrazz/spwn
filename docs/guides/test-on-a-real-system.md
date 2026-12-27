# Test on a real system

Some mistakes hide until a real kernel, keychain or window is there. Run these proofs only on a guest you can throw
away, and record what you ran.

[Test](test.md) comes first: almost everything is proved on Linux with invented machines.

| You want to know                                | Go to                                           |
| ----------------------------------------------- | ----------------------------------------------- |
| Does the real program answer as our model says? | [A marked guest](#what-can-reach-a-real-system) |
| Does it work on a Mac?                          | [A macOS VM](#what-needs-a-macos-vm)            |
| Is it heavier than before?                      | [The measurements](#which-measurements-count)   |

## What can reach a real system?

A fake program on the `PATH` cannot catch a call to `/usr/bin/ssh`, `/usr/bin/sudo`, `/usr/bin/security` or `/bin/sh`: they
are called by their full path. So these suites really touch the machine they run on.

**A guard looks for a mark before it starts.** The [guard](../../packages/test/double/src/bin.ts) reads
`/var/tmp/spwn-proof-guest` and accepts only the throwaway guests it names, and a runner GitHub hosts, marked by the
[Real](../../.github/workflows/real.yaml) workflow. A host name is not enough. The guard prevents an accident. It does not
stop someone who means to get past it, so never write the mark on a machine you care about. If it refuses, stop there.

### On a marked Linux guest

| Target                | What it runs                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make real`           | Each test of a [cell](../../packages/test/cell/README.md) specification, in a cell of its own                                                                             |
| `make guest-adapters` | The real fingerprint tool. Only a macOS guest reaches the [keychain](../../specs/adapters/README.md)                                                                      |
| `make guest-engine`   | The engine on a guest's files, some of them laid by `sudo`. On macOS, also what the engine leaves on the Mac                                                              |
| `make attest`         | The named cases on the guest's real programs. It [refuses to start](../../packages/test/systems/README.md#when-does-a-real-run-refuse-to-start) when something is missing |
| `make kernel-cases`   | Every kernel case and the system brick's tests. Read the [target](../../Makefile) and its guard first                                                                     |

### On a marked macOS guest

| Target              | What it runs                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `make mac-real`     | The contract suites                                                                                         |
| `make attest-mac`   | The answers only their [shape](../../packages/test/systems/shaped.txt) can be compared by, beside the model |
| `make guest-sheet`  | Where no finger can be read, Spwn answers at once and nobody is waited for                                  |
| `make guest-unseen` | Touch ID asked where no session is open on the screen. GitHub's Macs have one open, so no job can run it    |

### With other needs

- **`make guest-ssh`** talks to a real SSH server and client, and checks the connection to a guest and the agent. Its
  [setup](../../specs/adapters/ssh2/run.sh) uses temporary keys and, on Linux, Docker and downloads. The cleanup can fail,
  so look for leftovers after an interruption. The everyday suite runs only its
  [capability test](../../specs/adapters/ssh2/capabilities.test.ts), which expects the missing algorithms by name.
- **`make attest-linux`** asks the programs of an Ubuntu container it makes itself. It needs Docker and no mark. Check the
  [pending cases](../../packages/test/systems/pending.txt) before you rely on the model for another program or system.
- **`make store-installs`** installs one plugin of the store by each way it installs on Linux (APT, a script, mise, uv, Bun)
  from its real source, starts its command and removes it, in an Ubuntu container it makes itself. In another, on Arm, it
  installs what the customer support job asks for and opens a page in its Chromium. It needs Docker and the network, so a
  source that is down makes it red. It loads no AppArmor profile, which stays unproved there.
- **`make fleet-target` and `make library-target`** run on invented systems and report refusals. They can be red by design:
  compare the lists and counts with the same target on the commit you started from.

## What needs a macOS VM?

The window, the menu bar, the keychain and signing. Use a throwaway VM: changing `HOME` is not enough, because WebKit can
still write in the Library of the person signed in. The [footprint tests](../../apps/desktop/native/src/footprint_test.rs) read
our own source, and cannot answer for everything our dependencies write.

1. **Prepare the VM** at the same revision as your Linux checkout. It needs Node, Corepack, Rust, the Xcode command line tools
   and the pinned Bun, first on the `PATH`. Take pnpm through Corepack: another major version can rewrite the lockfile.
2. **Bring what Linux built.** On Linux, run `make guest-programs CHANNEL=next`, then the same with `CHANNEL=release`. Copy
   `.artifacts/door/shipped/` to the same path: it holds the door, and the guest's Linux program that the apps embed.
   `mac-door` wants the addon, its sum and the tree it came from. It refuses changes in `packages/native/door`, another tree, or a
   copy identical to the Mac's own build. The apps refuse a program from another commit or channel.
3. **Install**, with `pnpm install --frozen-lockfile`. With no network, bring the commit as a Git bundle, with the verified
   archives and the dependency cache.
4. **Run `make -k mac`.** It starts only where `kern.hv_vmm_present` is `1`, which means a VM. `-k` goes on after a failure, so
   read all five results.

| Target        | What it runs                                                                      |
| ------------- | --------------------------------------------------------------------------------- |
| `mac-test`    | The Bun suites, with a door built on macOS                                        |
| `mac-door`    | The system brick through the door linked on Linux, then puts the local build back |
| `mac-stories` | The CLI project, through a door built on macOS                                    |
| `mac-native`  | Cargo tests of the door and native desktop, with the Next window built            |
| `mac-menubar` | Swift menu bar stories and panel placement                                        |

After a failure, look in `.artifacts/` and for leftovers. The native tests try to remove Tauri's `gen/` folder, so use a
throwaway checkout too.

## Which measurements count?

An engine that stays open all day must stay light. `make weight` on a marked Linux guest and `make mac-weight` in a macOS VM
measure the shipped programs against [their budgets](../../specs/shipped/weight/budgets.txt).

- [What is measured](../../specs/shipped/weight/__setup__/weight.ts): the size of the programs, the start and `status` of the
  command line, and the engine's memory at start, idle, after load, and 30 seconds later.
- Linux counts resident memory. macOS counts physical footprint, and its peak. Compare only runs on the same kind of guest.
- The opening of the app is measured on a full home: a day of history, a journal, images, eight machines. Its highest reading has
  a budget of its own on both systems.
- Memory kept after load is the lowest reading of the two seconds that follow. The highest during load is only for information.
- A missing measurement, a call with no answer or a budget passed fails the run. `OWED` marks a measure nobody can take yet, with
  a reason. A [test](../../specs/shipped/weight/weight.test.ts) refuses a budget raised above the base branch.
- Results are in `.artifacts/weight/`. For `make mac-weight`, first copy the Linux build's `.artifacts/door/shipped/` to the
  same place in the VM, as above. It measures Next unless you say otherwise.

### What does Spwn cost at rest?

Each `make test` on Linux runs the engine for a minute in four states: window closed with no machine, closed with one, the
page of machines open with one, and the page of this computer open with one and a clone of yours followed. It holds what an hour would take to [budgets](../../specs/shipped/energy/budgets.txt)
that only fall: programs started, bytes written, processor time, waits ended, wakeups. Tart is a stand-in, so nothing is said of the
machine itself, of the app's window or of a battery.

### Does a hidden window stay quiet?

```sh
bun specs/shipped/weight/__setup__/idle.ts
```

Run it from the root, on Linux with procfs and 100 clock ticks per second. It opens the engine from source in a throwaway home,
with one stopped guest and an emulated 73 MiB Tart. Three readers and two Activity charts play the window, then each state
gets a minute:

| Window  | Calls allowed | Tart launches allowed |
| ------- | ------------- | --------------------- |
| Hidden  | 0             | 2                     |
| Visible | 6             | 7                     |

On both visits, each reader of the devices must get a fresh list. Processor use is a percentage of one core, for the engine and
its children apart. It drives the desktop's adapter directly, so WebKit, the native panel and real guests are left out.

Add `--fresh` to check a watch that has slowed down. Another client renames a guest. Then Tart's state changes behind the engine,
and the same watch must report the start within five seconds, then the stop. A
[separate test](../../packages/core/engine/engine/internal/application/__tests__/notices.test.ts) moves a simulated clock across two
five-minute waits.

## Record what you ran

Write down the revision, the environment, the commands, the results and what is still unproved. "Green on Linux" and "green in a
macOS VM" are two different facts, and the next person needs to know which one they have.

## Next

- [Release](release.md) uses these proofs before a version goes out.
- [Test](test.md) goes back to the everyday loop.
