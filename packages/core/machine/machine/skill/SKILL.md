---
name: machine
description: A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.
---

# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## machines list

List the machines of this host, and the state of each.

```sh
spwn-next machines list
```

Usage: `spwn-next machines list [--json]`

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines show

Read one machine: its state, and every page this build shows for it.

```sh
spwn-next machines show dev
```

Usage: `spwn-next machines show <name> [--json]`

- `<name>`: the machine, by its id or its name

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines create

Make a machine from an image of this Mac, stopped, kept unless it is a throwaway.

```sh
spwn-next machines create 'Dev Linux' --image base-ubuntu --disk 100G
```

Usage: `spwn-next machines create <name> [--from <from>] [--image <image>] [--ephemeral] [--cpus <cpus>] [--memory <memory>] [--disk <disk>] [--mount <mount>] [--network <network>] [--preview <preview>] [--press <press>] [--plan] [--json]`

- `<name>`: the name of the new machine, as you write it; its id is made from it
- `--from`: the Machinefile it is an instance of, by its Library name or a path of the project: its image and size are the defaults, and the machine follows it once made
- `--image`: the image it is made from, an image of this Mac; the Machinefile's when left out
- `--ephemeral`: a throwaway machine: machines cleanup deletes it once stopped
- `--cpus`: processors; the Machinefile's, else the image's, when left out
- `--memory`: memory, like 8G; the Machinefile's, else the image's, when left out
- `--disk`: disk, like 256G, never under the image's; the Machinefile's, else the image's, when left out
- `--mount`: folders of your home it shares at each start, by their path from it, apart by commas, like code/app,notes; never the home whole, a link, nor a folder of keys or of Spwn
- `--network`: nat, behind this Mac, or bridged, on your network, for a machine running macOS; nat when left out
- `--preview`: with --from, the digest of the `spwn machinefile preview` you read, which `spwn machinefile covered` holds the plan to; none with an --image of your own
- `--press`: with --preview, which needs it, a word of yours no other create was given; `spwn machinefile covered` is then given it to tell this create from any other
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.this-mac` (refused, exit 2): This Mac is the computer itself, so no machine takes its name. Repair: name the machine another way.
- `machine.bad-size` (refused, exit 2): a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes. Repair: write it like `8G` or `256G`.
- `machine.over-mac` (refused, exit 2): a machine gives one it makes no more processors and no more memory than this Mac has. Repair: ask no more than what this Mac has.
- `machine.low-space` (refused, exit 2): the new disk would leave less than 15% free on the host or its capacity is unreadable. Repair: check the host disk and free space before creating this machine.
- `machine.small-disk` (refused, exit 2): the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows. Repair: ask for a disk at least as large as the one named.
- `machine.bad-mount` (refused, exit 2): Spwn cannot share this folder with the guest. Repair: choose an existing folder under your home like `code/app` and avoid links, private folders and duplicate folder names.
- `machine.bad-network` (refused, exit 2): the network asked is neither `nat` nor `bridged`, or is `bridged` for a machine whose image is not locked down before it reaches the network. Repair: ask `--network nat`, or `--network bridged` for a machine running macOS.
- `machine.taken` (refused, exit 2): another machine is already known by that name or that id, case aside. Repair: run `spwn machines list` and choose a different name.
- `machine.no-image` (not-found, exit 2): this Mac has no image of that name to make the machine from. Repair: run `spwn images list` and choose an image available on this Mac.
- `machine.no-key` (refused, exit 2): this Mac has no device key, and the image's own login is locked, so nothing could ever open a session on the machine; nothing was made or started. Repair: open the Spwn app, whose signed build holds this Mac's device key, then ask again; `spwn devices key` prints the key once it is there.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.bad-machinefile` (refused, exit 2): the Machinefile a machine is made from cannot be read, or holds what a machine could not follow, so nothing is made. Repair: read what it says with `spwn machinefile validate <file>`, change the file, then make the machine again.
- `machine.preview-unread` (refused, exit 2): this engine showed no such preview of that file as it stands now, or has shown 32 others since, the most it keeps, so nothing was made. Repair: read it again with `spwn machinefile preview <file>`, then create with the digest it answers.
- `machine.preview-uncoverable` (refused, exit 2): that preview left a step unread, which only the machine can say (`coverable` is false), so no plan is ever covered by it and nothing was made. Repair: create it without `--preview`, then read its own plan with `spwn machinefile plan --on <machine>` before you apply it.
- `machine.press-needed` (refused, exit 2): a create with --preview was given no word of its own, or one already used, so nothing was made. Repair: give `--press` a word no other create was given: one word ties one machine to its preview.
- `machine.unfollowed` (failed, exit 1): the machine was made from a Machinefile, then could not follow it, so it follows none. Repair: the machine is kept: make it follow the file with `spwn machinefile follow <file> --on <machine>` once it can, or delete it.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.
- `library.folder-foreign` (refused, exit 2): a folder is read only while it stands where you opened it, and it and its files are yours, written by you alone, and no link. Repair: make what the cause names yours alone, with `chmod -R go-w <path>` when others may write it, then run it again.
- `library.folder-refused` (refused, exit 2): the root of the disk, your home itself and the data of Spwn are never opened as a source. Repair: give a folder of your own inside your home, like `~/fleet`.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.

## machines start

Start a machine that is stopped, once this Mac has room for it beside those that run.

```sh
spwn-next machines start dev
```

Usage: `spwn-next machines start <name> [--wait] [--anyway] [--plan] [--json]`

- `<name>`: the machine, by its id or its name
- `--wait`: without room for it, wait until there is; end the command to stop waiting
- `--anyway`: start it though the memory of this Mac has no room for it, which may slow this Mac down
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.already-running` (refused, exit 2): the machine is running, and a running machine cannot be started. Repair: nothing to do: it is up, and `spwn machines list` shows it.
- `machine.two-macs` (refused, exit 2): two macOS guests already run on this Mac, whoever started them, and macOS runs two at most. Repair: save your work in a macOS guest that runs on this Mac, stop it in Spwn or in the app or account that started it, then start this one again; `spwn machines start <machine> --wait` starts it once one that Spwn runs has stopped.
- `machine.no-memory` (refused, exit 2): the memory of this Mac has no room for the machine beside those that run. Repair: stop a machine it names with `spwn machines stop <machine>`, then start this one again; or run `spwn machines start <machine> --wait`, which starts it once there is room, or `spwn machines start <machine> --anyway`, which starts it now and may slow this Mac down.
- `machine.crowded` (refused, exit 2): the Mac reaches its network by Wi-Fi, whose bridge leases one guest at a time, and another machine already runs on that network, so nothing was started. Repair: stop the machine named above first, or connect the Mac to its network by Ethernet, then start it again.
- `machine.bad-mount` (refused, exit 2): Spwn cannot share this folder with the guest. Repair: choose an existing folder under your home like `code/app` and avoid links, private folders and duplicate folder names.
- `machine.unlocked` (failed, exit 1): the machine was not read locked down behind the Mac: it printed another host key than the one its first lockdown pinned, or its lockdown did not end, or the public password of its image could not be taken away, so it was stopped and never put on the network. Repair: start it again with `spwn machines start <machine>`: its disk is as it was. When it fails again, the words after its name say why. If it prints another host key, ask who changed it before you use it.
- `machine.unready` (failed, exit 1): the machine did not finish starting in the time its start waits for it, so it was stopped. Repair: start it again with `spwn machines start <machine>`: its disk is as it was, and a slow boot alone can end this way. When it fails again, `spwn machines logs <machine>` says what it printed.
- `machine.unpinned` (refused, exit 2): Spwn could not verify the identity of this machine, so it refused the connection. Repair: if the saved host key differs, stop and investigate with the owner. If no key was saved, verify the guest with its owner, save your work, stop it if running and use `spwn machines start <machine>` so Spwn can read the key through Tart.
- `machine.unreached` (failed, exit 1): the machine could not be reached by this Mac's key under the host key pinned for it, that key could not be put in for its user admin, its own host key could not be made, or a step of its program's update did not answer; a start that meets it stops the machine. Repair: start the machine again with `spwn machines start <machine>`; when it fails again, the words after its name say why.
- `machine.interrupted` (refused, exit 2): Spwn ended in the middle of an earlier start of this machine, before it could see whether it was stopped, so it is not started over. Repair: run `spwn machines stop <machine> --yes`, which checks that it is stopped, then `spwn machines start <machine>`.
- `machine.no-key` (refused, exit 2): this Mac has no device key, and the image's own login is locked, so nothing could ever open a session on the machine; nothing was made or started. Repair: open the Spwn app, whose signed build holds this Mac's device key, then ask again; `spwn devices key` prints the key once it is there.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines stop

Stop a machine that runs, its disk kept.

```sh
spwn-next machines stop dev --yes
```

Usage: `spwn-next machines stop <machine> [--plan] [--yes] [--json]`

- `<machine>`: the machine, by its id or its name
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines keep

Keep a throwaway machine through cleanups.

```sh
spwn-next machines keep dev
```

Usage: `spwn-next machines keep <machine> [--json]`

- `<machine>`: the machine, by its id or its name

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines rebuild

Not available yet, even with --confirm: make a new machine from the same Machinefile instead.

```sh
spwn-next machines rebuild dev
```

Usage: `spwn-next machines rebuild <machine> [--confirm <machine>] [--json]`

- `<machine>`: the machine, by its id or its name
- `--confirm`: Accepted for compatibility only. Rebuild always refuses.

When it fails:

- `machine.rebuild-unavailable` (refused, exit 2): Rebuild is not available yet. Repair: leave this machine as it is, and make a new one from the same Machinefile with `spwn machines create <name> --from <machinefile>`.

## machines delete

Delete a machine and its disk, for good.

```sh
spwn-next machines delete dev --confirm dev
```

Usage: `spwn-next machines delete <name> [--seen <seen> [--yes]] [--plan] [--confirm <name>] [--json]`

- `<name>`: the machine, by its id or its name
- `--seen`: the mark of the machine, `seen` in what --plan answers: that very machine alone is deleted; a machine gives it with --yes in place of the name
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<name>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.
- `--yes`: only after `--seen`, and only typed in a machine, which confirms by that mark and never by the name.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.running` (refused, exit 2): the machine runs, and a running machine is not deleted: what it holds would be lost. Repair: stop it with `spwn machines stop <machine>`, then delete it.
- `machine.renamed-outside` (refused, exit 2): the guest Spwn made for this machine has another name in Tart now, so nothing was deleted or forgotten. Repair: give that guest its first name back with Tart, then delete the machine; or keep both as they are.
- `machine.not-ours` (refused, exit 2): the guest of that name is not the one Spwn made for this machine, so nothing was deleted. Repair: rename that guest, or delete it yourself, with Tart.
- `machine.unproved` (refused, exit 2): Spwn cannot tell whether it made the guest of this machine, so it deletes nothing until a person types its name for that. Repair: rename that guest with Tart first, to keep it; at a terminal or in the window, Spwn asks its name.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `confirmation.untold` (refused, exit 2): nothing ran: Spwn cannot tell this machine from another made under its name. Repair: see which machines are there with `spwn machines list`, then make this one again, or act on it by hand.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines edit

Rename a machine, its id kept, or resize a stopped one: its processors, its memory, its disk, which only grows.

```sh
spwn-next machines edit dev --memory 16G
```

Usage: `spwn-next machines edit <machine> [--name <name>] [--cpus <cpus>] [--memory <memory>] [--disk <disk>] [--plan] [--json]`

- `<machine>`: the machine, by its id or its name
- `--name`: its new name, which no other machine holds; its id stays; unchanged when left out
- `--cpus`: processors; unchanged when left out
- `--memory`: memory, like 16G; unchanged when left out
- `--disk`: disk, like 300G; it only grows
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.this-mac` (refused, exit 2): This Mac is the computer itself, so no machine takes its name. Repair: name the machine another way.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.unasked` (refused, exit 2): the edit gives the machine no name and no size, so it would change nothing. Repair: give at least one of `--name`, `--cpus`, `--memory` and `--disk`.
- `machine.bad-size` (refused, exit 2): a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes. Repair: write it like `8G` or `256G`.
- `machine.small-disk` (refused, exit 2): the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows. Repair: ask for a disk at least as large as the one named.
- `machine.taken` (refused, exit 2): another machine is already known by that name or that id, case aside. Repair: run `spwn machines list` and choose a different name.
- `machine.running` (refused, exit 2): the machine must be stopped before you can resize it. Repair: save your work, run `spwn machines stop <machine> --yes`, then retry the edit.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines restart

Stop a machine by its own shutdown, then start it again.

```sh
spwn-next machines restart dev --yes
```

Usage: `spwn-next machines restart <machine> [--plan] [--yes] [--json]`

- `<machine>`: the machine, by its id or its name
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.two-macs` (refused, exit 2): two macOS guests already run on this Mac, whoever started them, and macOS runs two at most. Repair: save your work in a macOS guest that runs on this Mac, stop it in Spwn or in the app or account that started it, then start this one again; `spwn machines start <machine> --wait` starts it once one that Spwn runs has stopped.
- `machine.no-memory` (refused, exit 2): the memory of this Mac has no room for the machine beside those that run. Repair: stop a machine it names with `spwn machines stop <machine>`, then start this one again; or run `spwn machines start <machine> --wait`, which starts it once there is room, or `spwn machines start <machine> --anyway`, which starts it now and may slow this Mac down.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines cleanup

Delete every throwaway machine that is stopped, or only those named, and name the ones that run, which stay.

```sh
spwn-next machines cleanup --yes
```

Usage: `spwn-next machines cleanup [<machine>] [--plan] [--yes] [--json]`

- `<machine>`: only this throwaway
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.kept` (refused, exit 2): the machine named is kept, not a throwaway, and a cleanup deletes throwaways alone. Repair: leave kept machines in place. For cleanup, name a stopped throwaway from `spwn machines list`.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.
- `confirmation.untold` (refused, exit 2): nothing ran: Spwn cannot tell this machine from another made under its name. Repair: see which machines are there with `spwn machines list`, then make this one again, or act on it by hand.

## machines watch

Answer the fleet, then again each time a machine changes.

```sh
spwn-next machines watch
```

Usage: `spwn-next machines watch [--json]`

It keeps answering, the whole document again each time it changes, until it is interrupted.

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines logs

Read what a machine's last run wrote on its console, then what ran it said of that run; it changes nothing.

```sh
spwn-next machines logs dev --lines 50
```

Usage: `spwn-next machines logs <machine> [--lines <lines>] [--json]`

- `<machine>`: the machine
- `--lines`: how many lines from the end, of its console and of what ran it each; 200 when left out, 0 is all

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.bad-lines` (refused, exit 2): the lines asked are not a whole number from 0 to 10000. Repair: ask like `--lines 50`, or `--lines 0` for every line.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines ssh

Open a terminal session in a machine of this Mac, as its user, through your own ssh and the host key pinned for it.

```sh
spwn-next machines ssh dev
```

Usage: `spwn-next machines ssh <machine> [--json]`

- `<machine>`: the machine, by its id or its name

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.elsewhere` (refused, exit 2): the machine is one of another Mac, whose machines trust that Mac's key alone, and no session crosses the link yet. Repair: reach it from that Mac: run the same command there, with the machine's own name.
- `machine.not-running` (refused, exit 2): the machine is stopped, and only a running machine runs a command. Repair: start it with `spwn machines start <machine>`, then run it again.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.unpinned` (refused, exit 2): Spwn could not verify the identity of this machine, so it refused the connection. Repair: if the saved host key differs, stop and investigate with the owner. If no key was saved, verify the guest with its owner, save your work, stop it if running and use `spwn machines start <machine>` so Spwn can read the key through Tart.
- `machine.shared-host-key` (refused, exit 2): another machine of this Mac has the same host key, as two made from one image before each was given its own may, and a login signed for one would open the other, whatever its scopes. Repair: copy files with `spwn machines cp`, which still works, or ask the owner to make this machine again, which gives it a host key of its own.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

## machines exec

Run one command in a machine of this Mac and print its output; the exit code is the command's.

```sh
spwn-next machines exec dev -- uname -a
```

Usage: `spwn-next machines exec <machine> <command...> [--json]`

- `<machine>`: the machine
- `<command...>`: the command and its arguments, after --, each one word in the machine

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.bad-command` (refused, exit 2): the command is empty, or a word of it holds a NUL, which no shell carries. Repair: write the command after --, like `spwn machines exec dev -- uname -a`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.elsewhere` (refused, exit 2): the machine is one of another Mac, whose machines trust that Mac's key alone, and no session crosses the link yet. Repair: reach it from that Mac: run the same command there, with the machine's own name.
- `machine.not-running` (refused, exit 2): the machine is stopped, and only a running machine runs a command. Repair: start it with `spwn machines start <machine>`, then run it again.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.unpinned` (refused, exit 2): Spwn could not verify the identity of this machine, so it refused the connection. Repair: if the saved host key differs, stop and investigate with the owner. If no key was saved, verify the guest with its owner, save your work, stop it if running and use `spwn machines start <machine>` so Spwn can read the key through Tart.
- `machine.shared-host-key` (refused, exit 2): another machine of this Mac has the same host key, as two made from one image before each was given its own may, and a login signed for one would open the other, whatever its scopes. Repair: copy files with `spwn machines cp`, which still works, or ask the owner to make this machine again, which gives it a host key of its own.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.

Before launch, `--json` can format a Spwn refusal. Once started, SSH passes through its streams and exit status even in a script. Spwn does not wrap the output in JSON. A command with no terminal keeps running in the machine when the connection is cut.

## machines cp

Copy a file or a folder between this Mac and a machine, or between two machines; what is there is replaced whole only when it is asked.

```sh
spwn-next machines cp ./report.pdf build:~/Documents/
```

Usage: `spwn-next machines cp <source> <destination> [--overwrite] [--plan] [--json]`

- `<source>`: what is copied: a file or a folder of this Mac, by its path, or of a machine, as <machine>:<path>
- `<destination>`: where it goes: a path of this Mac or <machine>:<path>; a folder there takes it under its own name
- `--overwrite`: replace what is already at the destination, a file or a folder, whole: a folder is never merged into the one there
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `machine.bad-path` (refused, exit 2): one path of the copy cannot be read or written, so nothing was copied. Repair: copy a file or a folder of your home, like ~/Documents/report.pdf, to or from <machine>:<path>.
- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes. Repair: name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `machine.not-running` (refused, exit 2): the machine is stopped, and only a running machine runs a command. Repair: start it with `spwn machines start <machine>`, then run it again.
- `machine.unmade` (refused, exit 2): the machine is not made yet, so nothing runs on it. Repair: wait until it is made; if its make failed, delete it with `spwn machines delete <machine>`, then make it with `spwn machines create <machine>`.
- `machine.exists` (refused, exit 2): a file or a folder is already at the destination, and a copy never writes over one unless it is asked. Repair: name another destination, or copy again with --overwrite to replace it.
- `machine.unpinned` (refused, exit 2): Spwn could not verify the identity of this machine, so it refused the connection. Repair: if the saved host key differs, stop and investigate with the owner. If no key was saved, verify the guest with its owner, save your work, stop it if running and use `spwn machines start <machine>` so Spwn can read the key through Tart.
- `machine.unreached` (failed, exit 1): the machine could not be reached by this Mac's key under the host key pinned for it, that key could not be put in for its user admin, its own host key could not be made, or a step of its program's update did not answer; a start that meets it stops the machine. Repair: start the machine again with `spwn machines start <machine>`; when it fails again, the words after its name say why.
- `machine.copy-cancelled` (refused, exit 2): the copy was cancelled before it took its place, so what was there is untouched. Repair: copy it again when you want it.
- `machine.copy-unknown` (refused, exit 2): the copy was cancelled and its machine did not say in time whether it had already taken its place. Repair: look at the destination before you copy again.
- `machine.too-big` (refused, exit 2): the folder is bigger than a copy carries, so nothing was copied. Repair: pack it into one file, which is copied whatever its size, or put it in a folder shared with the machine.
- `machine.source-changed` (refused, exit 2): the file changed while it was copied, so nothing was copied and what was there is untouched. Repair: copy it again once nothing writes to it.
- `machine.no-room` (refused, exit 2): the disk it lands on has no room for it, so nothing was copied and what was there is untouched. Repair: free room on that disk, then copy it again.
- `machine.closed-path` (refused, exit 2): the user admin of the machine may not open that path, so nothing was copied and what was there is untouched. Repair: copy to or from a place admin may open, like ~/Documents, or change in that machine who may open this one.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: run `spwn doctor` to check the program that runs your machines, then try again.
