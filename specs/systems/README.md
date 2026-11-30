# systems

The systems a machine runs, as models that answer for their programs in proofs, each answer attested by a run on the real system.

## Owns

- The models of the programs spwn runs on a machine, their cases, the fake systems made of them, and what a real run attested.
- Imports nothing of the product: the standard library, and the YAML reader of a case.
- Imported by proofs alone, a `_test.go` file or a `specs/` folder of any unit; never product code.

## Never

- Answers a run no claim covers: that is an error naming the run, never a silent exit status.
- Names a system where a capability belongs: a case needs the program its folder names, a system has that program or not, and a model is never told which system it runs on.
- Lets a model import another: two programs meet in the state.

## What is here

```text
specs/systems/
  program/                               a state, an answer, a claim, a model: what every model is written with
  programs/<program>/model.go            one program, as a function: (state, argv, stdin) -> (answer, new state)
  programs/<program>/cases/*.spec.yaml   one behaviour each, a spec document of the shared test framework:
                                         its fixture laid as the home, runs with their exit and exact streams
  systems.go                             Ubuntu(), MacOS(): a ground and capabilities; the fake machine a proof boots;
                                         Grounds(), every fixture a case lays, for a proof that starts from one
  case.go                                the reader of a case, and the checks that hold each model to its cases

  real/                                  the real run, `make systems-real`: the cases run in a throwaway guest, by
                                         hand, never by the gate
  attested/<system>.yaml                 the rows a real run wrote, one per case it ran on that system
  pending.txt                            the cases no real run attested yet on each system that has their program
  typed.txt                              the proofs that still type what a program answers, each with the lot
                                         that owes the models it waits for (rule F-08); it only shrinks
  released/                              the released Spwn's whole tree in a home, the one place that names it:
                                         the ground the footprint story of `app/specs/engine_test.go` lays
```

Twelve programs are modelled: `git config`, a key of the global file, of a section or a subsection, set, added, read back, listed with or without what it includes and unset, and a key set in a file of its own, refused when its folder is not there; `mkdir -p`, a folder made with its parents; `rm -f`, a file removed; `tart`, on the Mac alone: its machines listed, in names or in JSON, cloned, renamed, deleted and stopped, and what it says to a machine that is stopped, running or not there; `defaults read` of the login window, on the Mac alone: the account it logs in at its start, held in the state; `brew list --cask`, the read of the store's `cask` methods, on the Mac alone; `tailscale status`, `serve status` and `funnel status`, on both systems, a node signed in to no tailnet that is served nothing; and on Ubuntu, `getent passwd`, an account the state knows, GNU `stat -c`, the mode of a path and the owner of one the state names, `dpkg-query --show`, the version of a package the state holds, and `apt-get install`, the way of the store's `apt` methods, as far as a case runs it: as the machine's user, refused on the lock of dpkg, and as root, silent for a package the system holds at its archive's newest; and `systemctl is-active` and `is-enabled`, a service the state knows or a unit the system does not. Ubuntu is its image with Tailscale installed from Tailscale's own archive, as a guest of a real run is prepared before its cases.

The state holds, besides files, folders and locks, the accounts a system knows (name, number, shell, home) and the owner and mode of each path that is not laid as the machine's user lays it: a path no owner is named for is that user's, whose name no case says, since a guest names its user after the account that made it; and a path no mode is named for has the mode that user's umask 0002 leaves, 0664 for a file and 0775 for a folder. It holds the packages of the system's package manager too, by name and version: the ground of a system names those the store installs, so a package it does not name is one the system does not hold; and the services of its service manager, each by its unit, with whether it runs and whether it starts with the system, each a word of a closed set; and the ports its tailnet is served on, each with the loopback port it reaches. A path's owner is an `Owner`, `MachineUser` or an account by name, never an empty name. A plugin's effect is proved on these systems by `effecttest.Run`, the kit of the plugin API (`core/plugin/specs/effecttest`), which the gate hands each case of a manifest that claims an effect. A machine of the kit of extensions is put on one by `extensiontest.NewMachine(name, extension).On(systems.Ubuntu())`: each command it runs is answered by these models, from the state the runs before it left. A program a proof makes up, as `say` for a key of its own, is a model the proof declares in its own folder with `program`, handed to the system by `System.With`; the system has it beside these, and it never stands for a program modelled here, a run of which is then an error.

## What holds in it

- A case is one program and one behaviour, in the grammar the shared test framework owns, so the same document runs on the model and, behind a wrapper, on a real system. A run is the words after the program; `env: [HOME=$WORKDIR]` makes the working directory the home, followed by the variables its model sets for a program that finds its files by one of its own (`tart` reads `TART_HOME`, never the home), and the ground is a `fixture:` folder beside the case, never laid by running another program first.
- A run as root is a case of `sudo`, in `programs/sudo/cases/`, whose command is `-n` and the run it stands for: the fake answers it by the claim of that program's model marked `As: program.AsRoot`, named behind `sudo -n`, and a `sudo` that may ask for a password is unproven. A real run reaches root by `sudo -n` alone, and only inside a guest the runner marked.
- A case may start a process its model names before its first run, in the framework's mapping form of `serve:`: `- held: { MACHINE: zeta }` holds the lock of that `tart` machine's configuration, as `tart run` does, so the machine is running, and no machine boots.
- A stream is byte for byte, but where a case says `{{iso8601}}`, a moment to the second; and the output of a claim marked `Keyed`, JSON whose members the real program writes in an order it draws each run, is read with each object's members in order (`program.Keyed`), from the model and from the real program alike.
- An expected result is written by the real run alone: a model that disagrees with it is wrong, and a case no real run attested is a line of `pending.txt`. A rule of the tree holds that list, and a line a real run attested leaves it.
- A real run is `make systems-real SYSTEM=<system> [ONLY=<program>] MACHINES=<today's engine>`, by hand on a Mac whose engine of today makes guests: it makes one throwaway guest of the system's image, NAT only, named `spwn-proof-<system>-<moment>` unless `NAME=` says otherwise; hands it the cases and the runner built for it; deletes it, pass or fail; and prints what each step cost. The runner marks the guest it made, writing its name and a word drawn for the run into `/var/tmp/spwn-proof-guest`, and starts its half there with `HOME` a folder it made under the temporary folder; that half refuses before any case runs unless the marker holds that word, the platform and release are the system's, and `HOME` is no person's home, so the cases, `rm` among them, never run on a Mac of his. Only that admitted half holds the `sudo -n` a run as root starts behind, so on any host a case of `sudo` and the guest's preparation are refused before `sudo` is called. Admitted, it prepares the guest as root (on Ubuntu, Tailscale from its own archive; nothing signs in to a tailnet and no key is handed), then each case runs from a folder of its own the runner made, its fixture laid there as its home (and as `TART_HOME`'s parent for `tart`), each `held` lock held by a process of the runner's own, so no run reaches the guest's own home. Back on the Mac, a case the guest agreed with keeps its bytes; one it disagreed with gets each run's exit and streams as the guest said them, a moment as `{{iso8601}}` and a `Keyed` claim's output in order, and the run exits red; every case it ran gets its row in `attested/<system>.yaml` (its path and the hash of its bytes, and for a reader the image, the release, the program's version, the host, the runner's commit and the moment); and `pending.txt` becomes the cases still unattested on some system that has their program.
- The fast checks, none of which needs a guest or reads a clock: each model answers each of its cases on every system that has what the case needs; every claim is run by a case; a run no claim covers is an error; a model imports no other model.

## Not here yet

- A real run on macOS: the new Mac mini runs two macOS guests at most, a limit of its hypervisor ("The number of VMs exceeds the system limit", 2026-11-30), and both were taken when the first run was made, so the cases of `git`, `mkdir` and `rm`, attested on Ubuntu 24.04, and those of `tart`, a program of the Mac alone, wait in `pending.txt` for a run with `SYSTEM=macos`, which needs `tart` on the guest's `PATH`.
- The Mac's own cases of `defaults` and `brew`, and `tailscale`'s on the Mac, wait in `pending.txt` for the same macOS run, and `tailscale`'s need a guest that has it on its `PATH`, which no macOS image of today holds.
- An install as root of a package the system does not hold, or holds an older version of than its archive (git, once the guest's preparation read the archive again): its streams carry dpkg's progress, which no case can say byte for byte, and a name its archive lacks needs the archive in the state, so the fake answers it as unproven; `brew` as the administrator is unproven too.
- A share of a port set or taken back by `tailscale`, and a node signed in: each needs a node signed in to a tailnet, which no proof does, since no proof is handed a tailnet's key, so the fake answers them as unproven.
- The ways of the store with no program of their own: `bun`, the name asked of Bun, needs a guest that has Bun; `script` runs a line of the store's own, which is no program a model can answer for; and `path` reads folders the state already holds.
- A real run that makes its own guests: today's engine makes them, so `MACHINES=` names its command, until the new engine's own guests run in an account of their own (the REAL lot).
- The silent refusals of git (a key read or unset that the file does not hold exits 1 or 5 and prints nothing): the case grammar refuses a non-zero exit with no stream, so until a `system` kind of the framework takes them, the model answers those runs as unproven.
- The real side of `Keyed`: the fake reads a keyed claim's output in order (`systems.go`, `Machine.Run`), so the real adapter that reads `tart list --format json`, written in S4-02 and S4-03, owes the same `program.Keyed` on what the real `tart` printed before it is held to a case.
- A booted `tart` machine: a case reaches a running one by `held`, a lock with no guest behind it, so booting a machine that is there, a command run inside one and an address one leased are unproven until a case boots a guest.
- `tart ip` of a bridged guest (S4-01's attack, the HYPOTHESIS of 2026-11-29 that only `--resolver arp` reads its address): a case cannot yet hold a guest's address, which no ground or `held` reaches and no token of the framework stands for, so the case is owed by S4-02 or S4-04.
- The models of the real programs the six proofs of `typed.txt` still answer by `Answer`, each line naming the lot that owes them: `uname`, `osascript`, `sh` and `open` (S3-05), `cat` of `/proc/loadavg` and `nproc` (S3-08), `gh`, `npm`, `df` and `sh` (S3-09). A load average changes from one read to the next, so its case needs a token of the framework or a ground fact the state names before it can be attested exactly. Until the last line leaves, `Answer` stays in the kit as that debt.
- `journeys/<system>/`, where programs meet; the shim on the `PATH` for a proof that runs the built binary, and with it the scripts it replaces: the `tart` of `core/machine/machine/internal/infrastructure/tart/host_test.go`, and the two programs of the released Spwn in `core/machine/machine/specs/replaced`.
