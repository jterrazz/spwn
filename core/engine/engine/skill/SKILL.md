---
name: engine
description: What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.
---

# engine

What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## engine status

Say whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on.

```sh
spwn-next status
```

Usage: `spwn-next engine status [--json]`

## extensions list

List the extensions this build holds, and what each one adds.

```sh
spwn-next extensions list
```

Usage: `spwn-next extensions list [--json]`

## extensions show

Show one extension of this build, and what it adds.

```sh
spwn-next extensions show example
```

Usage: `spwn-next extensions show <extension> [--json]`

- `<extension>`: the name of an extension of this build, as extensions list says it

When it fails:

- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `extensions list` to read the names.

## configuration show

Read how the program runs: every key each unit declares, its value, and the variable that sets it.

```sh
spwn-next configuration show
```

Usage: `spwn-next configuration show [--json]`

## engine beat

Run once, on a machine, every job the parts of the program do on the clock.

```sh
spwn-next engine beat dev
```

Usage: `spwn-next engine beat <machine> [--json]`

- `<machine>`: the machine

When it fails:

- `engine.job-failed` (failed, exit 1): a job did not do its work on the machine; every other job was run. Repair: read what the job says, check that the machine is running, then wait for the next beat.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## engine quit

Close Spwn: its engine ends once every call it took has answered, and the machines that run keep running unless it is asked to stop them first.

```sh
spwn-next quit --stop-machines --yes
```

Usage: `spwn-next engine quit [--stop-machines] [--plan] [--yes] [--json]`

- `--stop-machines`: stop every running machine first, its disk kept
- `--plan`: say the steps it would take and the files it would write, and change nothing.
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `engine.machines-unread` (failed, exit 1): the machines could not be listed, so none was stopped and Spwn stays open. Repair: run doctor, which says whether the program that runs the machines answers, then quit again.
- `engine.machine-kept` (refused, exit 2): this machine is still run by the released Spwn, so it was not stopped and Spwn stays open. Repair: stop it from the released Spwn, which runs it, or quit without --stop-machines.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## engine restart

Close and open Spwn again: every call it took answers first, then its engine starts again in the same process, and the machines that run keep running.

```sh
spwn-next restart
```

Usage: `spwn-next engine restart [--plan] [--json]`

- `--plan`: say the steps it would take and the files it would write, and change nothing.

## engine doctor

Check that Spwn can work on this Mac, open or not: what is wrong is said with its repair, and the checks that need Spwn open are named when it is not.

```sh
spwn-next doctor --json
```

Usage: `spwn-next engine doctor [--path <path>] [--json]`

- `--path`: the folders a terminal searches for programs, as its PATH holds them; the command line sends its own

## engine logs

Print what Spwn itself wrote while it ran, newest last, read from its own folder whether it is open or not, and the lines it writes next while it follows.

```sh
spwn-next logs --since 1h --lines 20 --follow
```

Usage: `spwn-next engine logs [--follow|-f] [--lines|-n <lines>] [--since <since>] [--extension <extension>] [--json]`

- `--follow`, `-f`: keep printing new lines until Ctrl-C
- `--lines`, `-n`: how many lines from the end, 50 when not given; 0 is every line
- `--since`: only the lines newer than that: a number then m, h or d, as 30m, 2h or 7d
- `--extension`: only the lines one extension wrote, by its name

When it follows, it keeps answering, each new part as it comes, until it is interrupted.

When it fails:

- `engine.bad-lines` (refused, exit 2): the number of lines is not a whole number from 0. Repair: give --lines a whole number, 0 for every line.
- `engine.bad-since` (refused, exit 2): how far back is not a number followed by m, h or d. Repair: give --since a duration such as 30m, 2h or 7d.
- `engine.logs-unread` (failed, exit 1): the log Spwn writes could not be read from a folder of its own. Repair: run doctor, which says what stands at the place of Spwn's state and how to repair it.

## engine upgrade

Bring Spwn itself to the newest version of its line: the new app, signed by the team of this one, replaces the one in place in one step and must answer there, then Spwn opens again on it; the one before is kept until the new engine answers, and put back when it does not.

```sh
spwn-next upgrade --check
```

Usage: `spwn-next engine upgrade [--check] [--channel <channel>] [--plan] [--json]`

- `--check`: say whether a newer version exists, and install nothing
- `--channel`: the line of releases to follow: stable when not given, or beta
- `--plan`: say the steps it would take and the files it would write, and change nothing.

When it fails:

- `engine.dev-build` (refused, exit 2): this program was built from the sources, so it asks no release and is never upgraded. Repair: build it again from the sources, or install a release.
- `engine.asking-off` (refused, exit 2): asking the page of releases is turned off in the configuration, so nothing was asked. Repair: set upgrade.ask to true in the configuration, then run it again.
- `engine.bad-channel` (refused, exit 2): the line of releases is neither stable nor beta. Repair: give --channel stable or --channel beta.
- `engine.releases-unread` (failed, exit 1): the page of releases did not answer, so nothing was installed. Repair: check that this Mac reaches the internet, then run it again.
- `engine.ask-cut` (failed, exit 1): the ask was cut short before the page of releases answered, which says nothing of the page, and nothing was installed. Repair: run it again, and let it answer.
- `engine.not-installed` (refused, exit 2): this program does not run from an installed Spwn, so there is no app to replace. Repair: install Spwn with its installer, then upgrade the installed one.
- `engine.unfinished` (refused, exit 2): a swap before did not finish: a second app still lies beside the app in place, so nothing was fetched. Repair: open Spwn again and let its new version answer, or keep by hand the app that works under the app's name and remove the one said.
- `engine.unverified` (failed, exit 1): what was fetched is not what the page of releases names, so nothing of it was installed. Repair: run it again; if it fails the same way, report it with the version named above.
- `engine.unsigned` (failed, exit 1): the app fetched does not hold under a strict check of its signature, or is not signed by the team that signed this one, so nothing of it was installed. Repair: run it again; if it fails the same way, report it with the version named above.
- `engine.rolled-back` (failed, exit 1): the new version did not answer once it was in place, so the version before is back in its place, and runs. Repair: report it with the version named above, and keep using this one.
- `engine.rollback-failed` (failed, exit 1): the new version did not answer once it was in place, and the version before could not be put back: the app in place is the new one, and the one before lies beside it under the name said. Repair: quit Spwn, move the app said back to the name of the app in place by hand, then open Spwn again.

## engine uninstall

Take Spwn away from this Mac while it is closed: its app, its command on PATH and what it keeps for itself; the disks of your machines are left, and said where.

```sh
spwn-next uninstall --yes
```

Usage: `spwn-next engine uninstall [--plan] [--yes] [--json]`

- `--plan`: say the steps it would take and the files it would write, and change nothing.
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `engine.still-open` (refused, exit 2): Spwn is open, so nothing was taken away. Repair: quit Spwn, then run it again.
- `engine.unremoved` (failed, exit 1): a part of Spwn could not be taken away; the parts before it are gone, and it stays with the parts after it. Repair: run it again: what is already gone is skipped.

## extensions on

Turn an extension on for one machine: its pages come back in that machine's navigation.

```sh
spwn-next extensions on example --machine linux-dev
```

Usage: `spwn-next extensions on <extension> [--machine|-m <machine>] [--json]`

- `<extension>`: the name of an extension of this build, as extensions list says it
- `--machine`, `-m`: the machine to turn it for

When it fails:

- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `extensions list` to read the names.
- `engine.no-machine-named` (refused, exit 2): no machine was named, and this terminal works on none. Repair: name the machine with --machine.
- `engine.declared` (refused, exit 2): the Machinefile the machine follows names this extension under `extensions:`, and the file wins, which Spwn never rewrites: write this line there instead. Repair: write the line in the file it follows, then apply it with `spwn machinefile apply`.
- `engine.bad-switches` (refused, exit 2): what the key `extensions` holds is not each extension of this build by its name, `on` or `off`. Repair: write under `extensions:` one line per extension, its name then `on` or `off`, as `extensions list` names them.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## extensions off

Turn an extension off for one machine: it leaves that machine's navigation, and nothing it holds is deleted.

```sh
spwn-next extensions off example --machine linux-dev
```

Usage: `spwn-next extensions off <extension> [--machine|-m <machine>] [--json]`

- `<extension>`: the name of an extension of this build, as extensions list says it
- `--machine`, `-m`: the machine to turn it for

When it fails:

- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `extensions list` to read the names.
- `engine.no-machine-named` (refused, exit 2): no machine was named, and this terminal works on none. Repair: name the machine with --machine.
- `engine.declared` (refused, exit 2): the Machinefile the machine follows names this extension under `extensions:`, and the file wins, which Spwn never rewrites: write this line there instead. Repair: write the line in the file it follows, then apply it with `spwn machinefile apply`.
- `engine.bad-switches` (refused, exit 2): what the key `extensions` holds is not each extension of this build by its name, `on` or `off`. Repair: write under `extensions:` one line per extension, its name then `on` or `off`, as `extensions list` names them.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.

## preferences show

Read the preferences file of the owner as Spwn reads it, never writing it, and each line of it Spwn does not read, with what to write instead.

```sh
spwn-next preferences show
```

Usage: `spwn-next preferences show [--json]`

When it fails:

- `engine.bad-preferences` (refused, exit 2): the preferences file is not one line per preference, its name then its value. Repair: open it with spwn preferences edit and write one line per preference, as spwn preferences show names them.
- `engine.unreadable-preferences` (failed, exit 1): the preferences file is there but could not be read. Repair: check that the file and its folder are yours and readable, then run it again.

## engine use

Make every later command of this terminal run on another machine, as --on would; bare, say which machine this terminal uses.

```sh
spwn-next use build
```

Usage: `spwn-next engine use [<machine>] [--terminal <terminal>] [--json]`

- `<machine>`: the machine every later command of this terminal runs on, or - for the one it used before; none to say which it uses
- `--terminal`: the terminal that chooses, as SPWN_CLI_TERMINAL names it; the command line sends its own

When it fails:

- `engine.no-terminal` (refused, exit 2): this terminal has no name, so Spwn cannot keep its machine apart from another terminal's. Repair: load the shell block spwn completion prints, which names each terminal in SPWN_CLI_TERMINAL.
- `engine.none-before` (refused, exit 2): this terminal used no other machine before. Repair: name the machine: spwn use <machine>.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
