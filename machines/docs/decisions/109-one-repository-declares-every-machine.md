# ADR-109: One repository declares every machine

**Status:** Proposed
**Date:** 2026-11-28

**Supersedes:** the line "Where they live: open. Not a git repository of their own (the owner declined, 2026-11-10)" of `TODO.md`'s "Blueprints".

**Amends:** [ADR-047](047-a-catalog-entry-is-a-package-a-machine-file-is-name-machine-yaml.md) (where a Machinefile lives in a shared source), [ADR-033](033-a-machine-is-declared-by-its-machinefile.md) (how the files of a chain merge).

The owner decided the repository, its tree and its kits on 2026-11-28; the naming rule, the merge rules and the security rule below were decided by the orchestrator on his delegation that day, each marked where it is the owner's to overturn. The record waits for his acceptance.

## Context

The owner wants every machine he runs, the agents and the OS declared in one repository, which he will show people (2026-11-28, verbatim):

```text
tout machine/agent/os sera gérable dans un repo unique et ça sera un argument à montrer aux gens.
```

```text
studio-fleet parfait je pense.
```

```text
3 Machinefile justement oui stp. Et à faire de manière composable. Par use case métier je pense, et avec ensuite mes machines nommées par nom qui extend/mergent ces configs.
```

He validated the tree ("oui parfait") and the kit names ("ok"), and answered where the folders sit, at the repository's root or under a `spwn/` folder as the Agents CLI reads a project today:

```text
1 ta reco, on peut supprimer entierement l'ancien mode
```

And he wants the same development machines on both of his computers:

```text
les machines de dev sont également sur macbook pour profiter de la puissance des 2 ordis combinés sans toucher aux host.
```

Four things of today's product stand against that. A shared source is a fixed layout, `catalog/<category>/<name>.yaml` beside a flat `machinefiles/` (`apps/engine/machinefile/adapter/git/git.go:55`, `contract/folders.go:26-64`). A machine has one name across every Mac, the one `--on`, the `~/.ssh/config` block and `preferences.json` use (`docs/reference/machines.md:21`): a VM's name is held by its record on any Mac, so a second Mac cannot make a VM another Mac's VM already bears (`apps/engine/machines/calls/names.go:24-26`), and a far VM's name is asked of every other Mac and the first that holds it answers (`apps/engine/wire/remote.go:147-177`, `remote/router.go:194-210`). A Machinefile's chain merged by "the last file wins", so two mixins that each said `run.boot` kept only the second's, silently (`apps/engine/machinefile/resolve.go:363-374` before this record). And a Mac bound to a Machinefile upgrades every night unattended from the shared source's newest commit ([Machinefiles](../reference/machinefiles.md), "Every night").

## Decision

### 1. The tree

A fleet is one git repository, named `studio-fleet` for the owner. Its folders sit at its root; the `spwn/` folder the Agents CLI reads a project from today is removed, with no second mode and no alias:

```text
studio-fleet/
├── spwn.yaml                       # the manifest: the project's name, the computers it holds
├── machines/
│   └── <computer>/
│       ├── host.machine.yaml       # the computer named <computer> (kind: computer)
│       └── <vm>.machine.yaml       # a workspace or a server that computer runs
├── kits/<name>.kit.yaml            # a mixin: only ever extended
├── packages/<category>/<name>.yaml # the fleet's catalog, `station.package/v1`
├── files/                          # what a `file` setting's `from` reads
├── agents/                         # the Agents CLI's agents, as `spwn/agents/` held them
├── skills/
├── workflows/                      # what runs with no human (the owner's "factory")
├── wiki/                           # the OS
└── docs/
```

- **A kit is a mixin and nothing else.** A `.kit.yaml` that says `machine:` or `vm:` is refused at its line: a kit composes what a machine carries (`apps`, `settings`, `accounts`, `ports`, `prefer`, `run`, `extends` of other kits), and only a file of `machines/` says what a machine is and how it runs.
- **A machine file says a machine.** `host.machine.yaml` says `kind: computer`; a `<vm>.machine.yaml` says `workspace` or `server`. A computer reads `kits/`, `packages/`, `files/` and its own folder `machines/<computer>/`, never another computer's: the Machinefiles of one library are those, so two computers' files of one name never meet in one resolution.
- **Names.** A file's `name:` equals the name its place derives, and another is refused naming both: `machines/<computer>/host.machine.yaml` is `<computer>`, `machines/<computer>/<vm>.machine.yaml` is `<vm>`, `kits/<name>.kit.yaml` is `<name>`, `packages/<category>/<name>.yaml` is `<name>`. `host` is no VM's name. A kit and a machine file of one name in one computer's library are refused, as two Machinefiles of one name in one source are; a fleet's file of a built-in's name replaces it whole, as any stronger source's does.
- **The fleet is the shared source.** Preferences name it as they name a shared source today, and it is read in this layout: the lot that reads it (the reader lot below) changes the source's reader and its folders, the same clone, the same forward-only pull, the same refusals.

### 2. One development machine on two computers

The owner's ask is `machines/jterrazz-macbook-pro/development-linux.machine.yaml` beside `machines/jterrazz-mac-mini/development-linux.machine.yaml`: one name, two VMs, one on each computer. Three rules were weighed.

- **A. One namespace, as today.** Every VM's name is unique across the owner's Macs; he writes `development-linux-macbook` and `development-linux-mini`, both extending one kit. Against it: it refuses what he asked, and every VM's name grows its computer's.
- **B. Always qualified.** Every VM's name is `<vm>.<computer>`, in tart, ssh and `--on`. Against it: it renames every VM there is, and `--on api` with it, for a long name where one Mac holds the VM, which is nearly always.
- **C. Scoped by its computer, short where it is one.** A VM's name is unique on its computer; its full address is `<vm>.<computer>`; the bare `<vm>` reaches it wherever it names one machine. Against it: a bare name two Macs hold has to be refused, never guessed.

**Rule C is decided.** _The owner's to overturn: one namespace (A) is the smaller change._

- **A VM's name is held on its own computer.** A create refuses a name that is a Mac's or that one of This Mac's VMs bears, `machines.name-taken`, which counts This Mac's VMs alone, and no longer one only a VM of another Mac bears. `machines.one-vm-name` is another rule, §3's: a VM made from a machine file bears that file's name.
- **`<vm>.<computer>` is a machine's full address**, everywhere a machine is named: `--on development-linux.jterrazz-mac-mini`, `station use`, `station machines ssh`. The dot is unambiguous: a machine's name is lower-case words joined by dashes, never a dot, and ssh reads `a.b` as one alias where `a@b` would be a login. On the wire nothing changes: the address is `machine.Ref{Name, On}` (`apps/engine/core/machine/machine.go:38`), which already carries the Mac a VM is on.
- **The bare name keeps reaching one machine.** This Mac's own VM of that name first, as today; else the one Mac that holds it; a bare name two other Macs hold is refused before anything is dialed, naming each full address (`development-linux is on jterrazz-mac-mini and jterrazz-macbook-pro: name one, development-linux.jterrazz-mac-mini`), where today the first Mac to answer wins. Every name in use now names one machine, so nothing reached today changes.
- **The ssh blocks follow.** A far VM's block is `Host <vm>.<computer>`, and also `Host <vm>` while no other Mac holds that name.

An address reaches the machine it names or it is refused, and one rule holds that for every surface. _Decided by the orchestrator on the owner's delegation, 2026-11-28, after two verifications found an address run on another machine than the one named._

- **One resolution.** Whatever takes an address (`--on`, `use`, `machines ssh`, the pipe, a call, a frame of the window) hands it to one function, `call.Resolver.Resolve`, which answers one of four rows (this machine, a VM it holds, another computer, a VM of another computer) or a refusal; the Router dials only what that answer names, and no caller splits an address itself. A page, a view and a listing read All machines and may not import `core/call`, so they find a machine through `machines.Find`, the same order written a second time: `machines/calls/order_test.go` runs both, as they are, over one table, and a link to another Mac's VM carries its address (`menubar.machine:<vm>.<mac>`), as does every command a page hands to a terminal or the clipboard for it (`pages/menubar/aim.go`).
- **A full address is a VM or is refused.** `<vm>.<computer>` is never read as the computer, nor as This Mac: typed on `<computer>` itself it is that Mac's own VM of that name, a VM it does not hold is `remote.no-such-vm`, a VM half that is a computer is `remote.not-a-vm`, and a computer half no Mac bears is refused with nothing dialed.
- **The serving side never guesses.** A computer that receives a frame runs it on itself or hands it to a VM it holds, and refuses a frame for anything else, `remote.no-such-vm`, nothing run: "unknown here, so run here" is no row of the rule. It is asked for itself by a frame with no address, since the connection already names it; the computer half of a VM's frame is the caller's name for it, which may differ from its own, so the VM half alone is judged, and a frame naming another computer of its records is refused.
- **`use` takes a name it could check.** A bare name two Macs hold, a name no Mac holds, and a VM its Mac does not list are refused at `use`, in the words `--on` would say, where the choice was kept and the next command refused. A machine whose Mac is silent is taken only if that Mac held it at its last answer, the rule a bare name already follows; one it never listed is refused as not checkable, naming the Mac that does not answer, since taking it would put the terminal on a name nothing vouches for.

Where this section is silent, the lot that builds it chose, each waiting for the owner's acceptance: the refusal is `remote.ambiguous-name`; a silent Mac that held the name at its last answer counts as a holder, and the refusal says which candidate did not answer (ruled by the orchestrator, 2026-11-28); a create that names no VM still takes a name no VM of any Mac bears, so it never makes a bare name ambiguous; a VM never bears a computer's name, which every Mac's name holds; every VM, This Mac's included, has its address block, and the bare block is This Mac's own VM of that name or the one VM that bears it (ruled by the orchestrator, 2026-11-28); `stop`, `start` and `delete` take the full address as `--on` would, and an `--on` naming another computer than the address is refused; `station machines` names a VM by its address only where its bare name is ambiguous. The code the reader lot touches: the claims a create checks (`apps/engine/machines/calls/names.go`), the router's resolve and the holder lookup, which gather every Mac that holds the name (`remote/router.go:194-210`, `wire/remote.go:147-177`), the parse of `--on` and `use`, the `~/.ssh/config` writer, a refusal code for a bare name that names two machines, `machines.md` ("Macs and VMs", "On another machine", "SSH") and the glossary's machine name.

### 3. A fleet's VM bears its own file's name

Today a VM is never named like a Machinefile its template's chain reads (`apps/engine/machines/template.go:103-108`), since that VM's own changes, `<vm>.local.yaml`, would change the file for every machine made from it. A fleet's `machines/<computer>/<vm>.machine.yaml` is one machine, not a template others are made from, so **the VM it makes bears its name**: its own changes and the file's overlay are one file, which the chain reads once (`chain` already skips the machine's own overlay when the machine names a file of the chain). The refusal stays for every other name of the chain (a kit's, the built-in base's), and a machine file is made into its one VM: `--from` naming it with another VM's name is refused, `machines.one-vm-name`.

### 4. Kits compose

The chain is the same walk: `extends`, in order and depth first, a file read once however many extend it, a cycle refused. What changes is the merge ([Machinefiles](../reference/machinefiles.md), "The resolution"):

- **`run` concatenates, and an empty phase clears.** Each file's `run.<phase>` is its own step, run in the chain's order, the step named by its file in the plan, the run and `explain`; no file's lines replace another's. A phase said empty (`upgrade: ""`; a phase is a block of lines, so the empty string is its empty form) clears what every file before it in the chain gave that phase, as `signins: []` clears a key: the top file, its overlay or the machine's overlay so drops a kit's lines, `explain` saying `cleared by <file>`, and an overlay may carry `run` with empty phases only, never lines. _Decided by the orchestrator on the owner's delegation, 2026-11-28._ A step that fails ends the phase there: the steps after it are not run, and say so. The phase's 20 minutes are shared by every file's step, and a step whose turn comes once they are spent fails the phase, naming the file that spent them: the apply exits non-zero, is not recorded as applied, and the bake or first boot fails, so a slow kit never leaves a later file's hardening unrun behind a green phase. No built-in Machinefile and no example of the repository relied on a child replacing its parent's `run` (read 2026-11-28: the built-in `base-ubuntu`, `base-debian` and `base-macos` say none).
- **`accounts` unite, under three rules of control.** `signins` and `grants` are the union over the chain, each program once, in the order the chain first lists it, so kits compose. (a) A file that gives a key as an explicit empty list (`signins: []`) clears what every file before it in the chain gave for that key, in a plain file as in an overlay; the decoder tells `[]` from a key not said, and an overlay still sets each key it says. (b) A later file naming a program under the other key than a file it extends moves it there, the most specific file winning: a base signs in to `wrangler`, its child grants it, and it is granted, with no refusal. (c) The sign-in and grant conflict is judged once, on the final merge, and only between siblings, two files neither extending the other; the refusal names both files, and the top file, its overlay or the machine's overlay settles it by (a) or (b); a kit's own overlay restates its kit's side and settles nothing, and reaches the sibling only where that sibling comes before it in the chain, by (a). Every `explain` line of an account names the file that gave it, and the plan says each key once per file, its programs and `granted by <file>`, `signed in by <file>` or `cleared by <file>`, in the chain's order, a `[]` that cleared nothing saying nothing, so the order (a) makes depend on `extends` is shown. _Decided by the orchestrator on the owner's delegation, 2026-11-28._ Migration: a child that narrowed its parent's accounts by restating them (`signins: [gh]` under a parent's `[gh, wrangler]`) now keeps the parent's too; since one key holds one list, a file cannot clear and restate it at once, so the narrowed list goes in the child's overlay (`accounts: { signins: [gh] }`, which replaces the key), or a file between the two clears the key with `signins: []` and the child, extending that file, lists `[gh]`.
- **`ports`, `prefer`, `vm`, `vm.mounts` and `vm.image.bake` are the last file's in the chain's order** that says them, as before: `ports`, `prefer`, `vm.mounts` and `vm.image.bake` whole (an overlay's `ports` key by key), every other key of `vm` by key. The last in the chain's order is not always the most specific: of `top` extending `b` and `c`, both extending `d`, the order is `d`, `b`, `c`, `top`, so when `b` and `c` both say `ports` and `top` says none, `c`'s stand and `b`'s are dropped with no refusal. Siblings are judged only for apps, settings and accounts; for these keys the file extending both says them to settle it.
- **Apps and settings by name.** A file still overrides what the files it extends say of a name. Two files of which neither extends the other (siblings) that give one app or setting different entries are refused, naming both files, each at its line, and the name. Entries compare by meaning, so the same entry twice is one: versions as ranges (`latest` is no version), a manager the package takes by default there as none, and two entries that differ only in `optional` are one, the app required if any file requires it; a built-in base and a kit follow the same rule, with no exception by source (`base-ubuntu`'s optional `git` beside a kit's bare `git` is one entry, required). _Decided by the orchestrator on the owner's delegation, 2026-11-28._ The entry merged is the most specific of them whatever the order of `extends`: a named manager over none, then required over optional, then the version that reads first, then the file's name, so `[a, b]` and `[b, a]` plan byte for byte the same. Sameness is judged per system, one for every surface that reads the chain (the plan, the template, what a VM is given, a mixin's values, a VM's ports): a machine's own where the chain says none, else the chain's declared system; `jq` with `manager: brew` beside a bare `jq` is one entry on macOS and refused on Ubuntu, and with no system known that difference is refused in one sentence asking for `machine.system.os` or the manager in both. The file that extends both settles it by saying the entry itself. Of a diamond (A extends B and C, both extend D), D is read once, and what B and C inherit from D is no conflict.
- **A chain is bounded**: 8 Machinefiles deep at most, the one resolved counted, and 32 in all, overlays not counted; past either it is refused with the bound, a chain too deep printed along its longest path, one with too many files naming the file past the bound. A cycle is judged first, so one longer than 8 is said as a cycle. The work is bounded too: a file that lists one Machinefile twice in `extends` is refused at its line, and the walk reads each file once, a file reached again deeper judged at that depth, in the resolution as in the rights a VM's Mac reads.
- **A mixin stays extend-only**: one that is planned or applied is refused, and `explain` reads its own chain.

### 5. Push rights are code execution

A Mac bound to a Machinefile of the fleet takes the fleet's newest commit every night at 03:00, unattended, and runs what changed there: a package's `script` method, a `run.upgrade` line. So **whoever can push to the fleet's default branch runs code on every bound Mac**, as its owner, with nobody present.

- The fleet's default branch takes the owner's pushes alone, through a protected branch, and never a force-push (the source moves forward only already, and refuses a rewritten branch).
- **No computer's chain carries `run.upgrade`**: the reader refuses it in `host.machine.yaml` and in any kit a computer's chain reads, so a night on a Mac runs only what the catalog's packages say, and the `run.upgrade` lines of the owner's own Machinefiles, which no push writes. A VM's chain may carry it: a VM never upgrades by itself, and its `run.upgrade` runs at the owner's own `station machinefile update`. _The owner's to overturn._ The reader lot builds this guard ([ADR-113](113-the-shared-source-is-read-in-one-layout-confined-to-its-clone.md)): `machinefile.upgrade-on-a-computer` refuses a shared file's `run.upgrade` in a computer's chain, and `machinefile.another-kind` refuses a computer applying or upgrading a VM's or a server's file, the computer being the one its profile says. The packages' own commands still run there; ADR-113 names each path.
- A computer is bound to its fleet file on the owner's word alone: until he says go, the MacBook is read by `plan`, never applied.

## Consequences

- One repository holds every machine, kit, package, agent, skill, workflow and the wiki, and the owner can show it as it is.
- The tree is the Agents CLI's too: its project folders move to the root, `spwn/agents/` becoming `agents/`, and the `spwn/` mode is deleted with the lot that lands it; this record changes no code of the Agents CLI.
- A run step per file changes the JSON documents' `run` from one object to a list, `station.machinefile.plan/v3`, `station.machinefile.apply/v3`, `station.machinefile.upgrade/v3` and `station.machinefile.drift/v4` (the plan's shape, though a drift reads the apply phase, which runs no lines), and the wire's `Applied.Ran` and `Upgraded.Ran` become lists, within the unshipped state revision 2.
- Two kits that disagree on one app are refused rather than one of them winning silently; the owner settles it in the machine's file.
- Host-scoped names cost a refusal where a bare name is ambiguous, and one more ssh block per far VM.
- Until every Mac runs this release, a Mac on the previous one still reaches the first Mac that answers for a bare name two Macs hold, where this release refuses it; no version gate is built, since every station runs the same release before 1.0 ([ADR-072](072-before-1-0-every-station-runs-the-same-release.md)).- A push to the fleet's default branch is a deployment to every bound Mac, and is guarded as one.
