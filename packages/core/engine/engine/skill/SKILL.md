---
name: engine
description: What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.
---

# engine

What holds the parts of the program: the refusals at composition, the handle scoped by grants, the configuration read once, the beat of the jobs.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## engine status

Say whether Spwn is open: the process of its engine, since when it runs, and the socket it answers on.

```sh
spwn-next status
```

Usage: `spwn-next engine status [--json]`

## engine judge

Judge whether a face is of the build of this engine, by the mark of the extension surface each is built against.

```sh
spwn-next engine judge --mark sha256:9f2c
```

Usage: `spwn-next engine judge [--mark <mark>] [--json]`

- `--mark`: the mark of the extension surface the face is built against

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

- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `spwn extensions list` to read the names.

## configuration show

Read how the program runs: every key each unit declares, and its value from its default or the file.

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
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## engine quit

Close Spwn: its engine ends once every call it took has answered, and the machines that run keep running unless it is asked to stop them first.

```sh
spwn-next quit --stop-machines --yes
```

Usage: `spwn-next engine quit [--stop-machines] [--plan] [--yes] [--json]`

- `--stop-machines`: stop every running machine first, its disk kept
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `engine.machines-unread` (failed, exit 1): the machines could not be listed, so none was stopped and Spwn stays open. Repair: run doctor, which says whether the program that runs the machines answers, then quit again.
- `engine.machine-kept` (refused, exit 2): this machine refused to stop, so it was not stopped and Spwn stays open. Repair: stop it by what refused it, or quit without --stop-machines.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
- `engine.busy` (refused, exit 2): the engine takes no call now. Repair: ask again once the call that holds the engine has ended, or once Spwn is open again.

## engine restart

Close and open Spwn again: every call it took answers first, then its engine starts again in the same process, and the machines that run keep running. Where the app was replaced since it opened, the app itself opens again, as the new one, once nothing it does runs.

```sh
spwn-next restart
```

Usage: `spwn-next engine restart [--plan] [--json]`

- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `engine.busy` (refused, exit 2): the engine takes no call now. Repair: ask again once the call that holds the engine has ended, or once Spwn is open again.
- `engine.unfit-app` (refused, exit 2): the app was replaced by one that cannot open as it is, so nothing was restarted and Spwn goes on as it was. Repair: wait until the new app is copied whole, or put it in /Applications again, then restart Spwn again.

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

- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `spwn extensions list` to read the names.
- `engine.bad-lines` (refused, exit 2): the number of lines is not a whole number from 0. Repair: give --lines a whole number, 0 for every line.
- `engine.bad-since` (refused, exit 2): how far back is not a number followed by m, h or d. Repair: give --since a duration such as 30m, 2h or 7d.
- `engine.logs-unread` (failed, exit 1): the log Spwn writes could not be read from a folder of its own. Repair: run doctor, which says what stands at the place of Spwn's state and how to repair it.
- `engine.interrupted` (failed, exit 1): Spwn closed or started again while the call ran, and cancelled it; what it was writing may already have changed. Repair: once Spwn is open again, read what the call was changing, then ask again.

## engine uninstall

Take Spwn away from this Mac while it is closed: what it keeps for itself and, from ~/Applications, its app and its command on PATH. An app in /Applications or any other folder stays, for you to move to the Trash. The disks of your machines stay. What stays is said, and where; the temporary files of the window are for macOS to clear.

```sh
spwn-next uninstall --confirm uninstall
```

Usage: `spwn-next engine uninstall [--plan] [--confirm uninstall] [--json]`

- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `uninstall` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `engine.still-open` (refused, exit 2): Spwn is open, so nothing was taken away. Repair: quit Spwn, then run it again.
- `engine.two-copies` (refused, exit 2): two copies of the app are on this Mac, so nothing was taken away. Repair: move the copy you do not use to the Trash, then run it again.
- `engine.unremoved` (failed, exit 1): a part of Spwn could not be taken away; the parts before it are gone, and it stays with the parts after it. Repair: put right what the cause above names, then run it again: what is already gone is skipped.

## extensions on

Turn an extension on for one machine, or for several: its pages come back in each one's navigation.

```sh
spwn-next extensions on example --machine workshop
```

Usage: `spwn-next extensions on <extension> [--machine|-m <machine>] [--all] [--plan] [--json]`

- `<extension>`: the name of an extension of this build, as extensions list says it
- `--machine`, `-m`: the machine to turn it for
- `--all`: choose for every machine of this engine
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `spwn extensions list` to read the names.
- `engine.no-machine-named` (refused, exit 2): no machine was named, and this terminal works on none. Repair: name the machine with --machine.
- `engine.bad-scope` (refused, exit 2): the choice names one machine and every machine, so which it is for cannot be told. Repair: use --all alone, or --machine for one machine.
- `engine.declared` (refused, exit 2): the Machinefile the machine follows names this extension under `extensions:`, and the file wins, which Spwn never rewrites: write this line there instead. Repair: edit the entry under `extensions` in the followed file. Check the result with `spwn machinefile explain extensions --on <machine>`.
- `engine.bad-switches` (refused, exit 2): what the key `extensions` holds is not each extension of this build by its name, `on` or `off`. Repair: write under `extensions:` one line per extension, its name then `on` or `off`, as `spwn extensions list` names them.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## extensions off

Turn an extension off for one machine, or for several: it leaves each one's navigation, and nothing it holds is deleted.

```sh
spwn-next extensions off example --machine workshop
```

Usage: `spwn-next extensions off <extension> [--machine|-m <machine>] [--all] [--plan] [--json]`

- `<extension>`: the name of an extension of this build, as extensions list says it
- `--machine`, `-m`: the machine to turn it for
- `--all`: choose for every machine of this engine
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `engine.no-extension` (not-found, exit 2): this build holds no extension of that name. Repair: run `spwn extensions list` to read the names.
- `engine.no-machine-named` (refused, exit 2): no machine was named, and this terminal works on none. Repair: name the machine with --machine.
- `engine.bad-scope` (refused, exit 2): the choice names one machine and every machine, so which it is for cannot be told. Repair: use --all alone, or --machine for one machine.
- `engine.declared` (refused, exit 2): the Machinefile the machine follows names this extension under `extensions:`, and the file wins, which Spwn never rewrites: write this line there instead. Repair: edit the entry under `extensions` in the followed file. Check the result with `spwn machinefile explain extensions --on <machine>`.
- `engine.bad-switches` (refused, exit 2): what the key `extensions` holds is not each extension of this build by its name, `on` or `off`. Repair: write under `extensions:` one line per extension, its name then `on` or `off`, as `spwn extensions list` names them.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
- `engine.not-let-go` (failed, exit 1): the extension is off for this machine, but something it kept there may still be held. Repair: read the cause above, then run the same `spwn extensions off` again: it stays off, and lets go of what is left.

## engine notices

Watch what Spwn tells you: each long act as it ends, each need as it appears and when one leaves, in the words a notification shows.

```sh
spwn-next notices
```

Usage: `spwn-next engine notices [--json]`

It keeps answering, the whole document again each time it changes, until it is interrupted.

## preferences show

Read the preferences file of the owner as Spwn reads it, never writing it, and each line of it Spwn does not read, with what to write instead.

```sh
spwn-next preferences show
```

Usage: `spwn-next preferences show [--json]`

When it fails:

- `engine.bad-preferences` (refused, exit 2): the preferences file is not one line per preference, its name then its value. Repair: edit the named file under your home as a YAML mapping with one preference per line, then run `spwn preferences show`.
- `engine.unreadable-preferences` (failed, exit 1): the preferences file is there but could not be read. Repair: check that the path names a readable file you own. Back up any folder occupying that path and move it aside before retrying.
