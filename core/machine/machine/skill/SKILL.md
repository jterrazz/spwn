---
name: machine
description: A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.
---

# machine

A computer Spwn knows, a Mac or one of its virtual machines: its name, its state, its life.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## machines list

List the machines of this host, and the state of each.

```sh
spwn-next machines list
```

Usage: `spwn-next machines list [--json]`

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines show

Read one machine: its state, and every page this build shows for it.

```sh
spwn-next machines show dev
```

Usage: `spwn-next machines show <name> [--json]`

- `<name>`: the machine, by its id or its name

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines create

Make a machine from an image of this Mac, stopped, kept unless it is a throwaway.

```sh
spwn-next machines create 'Dev Linux' --image base-ubuntu --disk 100G
```

Usage: `spwn-next machines create <name> [--from <from>] [--image <image>] [--ephemeral] [--cpus <cpus>] [--memory <memory>] [--disk <disk>] [--mount <mount>] [--network <network>] [--json]`

- `<name>`: the name of the new machine, as you write it; its id is made from it
- `--from`: the Machinefile it is an instance of, by its Library name or a path of the project: its image and size are the defaults, and the machine follows it once made
- `--image`: the image it is made from, an image of this Mac; the Machinefile's when left out
- `--ephemeral`: a throwaway machine: machines cleanup deletes it once stopped
- `--cpus`: processors; the Machinefile's, else the image's, when left out
- `--memory`: memory, like 8G; the Machinefile's, else the image's, when left out
- `--disk`: disk, like 256G, never under the image's; the Machinefile's, else the image's, when left out
- `--mount`: folders of your home it shares at each start, by their path from it, apart by commas, like code/app,notes; never the home whole, a link, nor a folder of keys or of Spwn
- `--network`: nat, behind this Mac, or bridged, on your network, for a machine running macOS; nat when left out

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.this-mac` (refused, exit 2): This Mac is the computer itself, so no machine takes its name. Repair: name the machine another way.
- `machine.bad-size` (refused, exit 2): a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes. Repair: write it like `8G` or `256G`.
- `machine.low-space` (refused, exit 2): the new disk would leave less than 15% free on the host or its capacity is unreadable. Repair: check the host disk and free space before creating this machine.
- `machine.small-disk` (refused, exit 2): the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows. Repair: ask for a disk at least as large as the one named.
- `machine.bad-mount` (refused, exit 2): a folder to share is not a folder of your home named by its path from it: the home whole, a path that climbs, a link, a folder not there, a folder of keys, of the Mac's own data or of Spwn, or one above them, or two folders of one last name. Repair: name a folder inside your home by its path from it, like `code/app`.
- `machine.bad-network` (refused, exit 2): the network asked is neither `nat` nor `bridged`, or is `bridged` for a machine whose image is not locked down before it reaches the network. Repair: ask `--network nat`, or `--network bridged` for a machine running macOS.
- `machine.taken` (refused, exit 2): another machine is already known by that name or that id, case aside. Repair: name the machine another way, or delete the one there first.
- `machine.no-image` (not-found, exit 2): this Mac has no image of that name to make the machine from. Repair: name an image of this Mac.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.bad-machinefile` (refused, exit 2): the Machinefile a machine is made from cannot be read, or holds what a machine could not follow, so nothing is made. Repair: read what it says with `machinefile validate <file>`, change the file, then make the machine again.
- `machine.unfollowed` (failed, exit 1): the machine was made from a Machinefile, then could not follow it, so it follows none. Repair: the machine is kept: make it follow the file with `machinefile follow <file> --on <machine>` once it can, or delete it.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines start

Start a machine that is stopped.

```sh
spwn-next machines start dev
```

Usage: `spwn-next machines start <name> [--json]`

- `<name>`: the machine, by its id or its name

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.already-running` (refused, exit 2): the machine is running, and a running machine cannot be started. Repair: nothing to do: it is up, and `machines list` shows it.
- `machine.two-macs` (refused, exit 2): two machines running macOS already run on this Mac, and macOS runs two at most. Repair: stop one of the two named, then start it again.
- `machine.crowded` (refused, exit 2): the Mac reaches its network by Wi-Fi, whose bridge leases one guest at a time, and another machine already runs on that network, so nothing was started. Repair: stop the machine named above first, or connect the Mac to its network by Ethernet, then start it again.
- `machine.bad-mount` (refused, exit 2): a folder to share is not a folder of your home named by its path from it: the home whole, a path that climbs, a link, a folder not there, a folder of keys, of the Mac's own data or of Spwn, or one above them, or two folders of one last name. Repair: name a folder inside your home by its path from it, like `code/app`.
- `machine.unlocked` (failed, exit 1): the machine was not read locked down behind the Mac: it printed another host key than the one its first lockdown pinned, or its lockdown did not end, so it was stopped and never put on the network. Repair: delete it with `machines delete <machine> --confirm <machine>`, then make it again.
- `machine.unpinned` (refused, exit 2): no host key is pinned for the machine, or its boot printed none within its time or another than the one pinned, over the hypervisor's channel, so it was stopped, is never dialed and nothing is written there. Repair: start the machine again: its boot pins its host key; one that prints another is deleted with `machines delete <machine> --confirm <machine>` and made again.
- `machine.unreached` (failed, exit 1): this Mac's key could not be put in for the machine's user admin, the machine could not be reached under the host key pinned for it by that key, or a step of its program's update did not answer; a start that meets it stops the machine. Repair: start the machine again with `machines start <machine>`; when it fails again, the words after its name say why.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines stop

Stop a machine that runs, its disk kept.

```sh
spwn-next machines stop dev --yes
```

Usage: `spwn-next machines stop <machine> [--yes] [--json]`

- `<machine>`: the machine, by its id or its name
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines keep

Keep a throwaway machine through cleanups.

```sh
spwn-next machines keep dev
```

Usage: `spwn-next machines keep <machine> [--json]`

- `<machine>`: the machine, by its id or its name

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines rebuild

Replace a machine’s disk from the Machinefile it follows.

```sh
spwn-next machines rebuild dev --confirm dev
```

Usage: `spwn-next machines rebuild <machine> [--confirm <machine>] [--json]`

- `<machine>`: the machine, by its id or its name
- `--confirm`: type `<machine>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.this-mac` (refused, exit 2): This Mac is the computer itself, so no machine takes its name. Repair: name the machine another way.
- `machine.unfollowed` (failed, exit 1): the machine was made from a Machinefile, then could not follow it, so it follows none. Repair: the machine is kept: make it follow the file with `machinefile follow <file> --on <machine>` once it can, or delete it.
- `machine.two-macs` (refused, exit 2): two machines running macOS already run on this Mac, and macOS runs two at most. Repair: stop one of the two named, then start it again.
- `machine.crowded` (refused, exit 2): the Mac reaches its network by Wi-Fi, whose bridge leases one guest at a time, and another machine already runs on that network, so nothing was started. Repair: stop the machine named above first, or connect the Mac to its network by Ethernet, then start it again.
- `machine.no-image` (not-found, exit 2): this Mac has no image of that name to make the machine from. Repair: name an image of this Mac.
- `machine.bad-machinefile` (refused, exit 2): the Machinefile a machine is made from cannot be read, or holds what a machine could not follow, so nothing is made. Repair: read what it says with `machinefile validate <file>`, change the file, then make the machine again.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.
- `machine.no-room` (refused, exit 2): the new disk must fit beside the current disk. Repair: free the missing space on this device before rebuilding.

## machines delete

Delete a machine and its disk, for good.

```sh
spwn-next machines delete dev --confirm dev
```

Usage: `spwn-next machines delete <name> [--confirm <name>] [--json]`

- `<name>`: the machine, by its id or its name
- `--confirm`: type `<name>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.running` (refused, exit 2): the machine runs, and a running machine is not deleted: what it holds would be lost. Repair: stop it with `machines stop <machine>`, then delete it.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines edit

Rename a machine, its id kept, or resize a stopped one: its processors, its memory, its disk, which only grows.

```sh
spwn-next machines edit dev --memory 16G
```

Usage: `spwn-next machines edit <machine> [--name <name>] [--cpus <cpus>] [--memory <memory>] [--disk <disk>] [--json]`

- `<machine>`: the machine, by its id or its name
- `--name`: its new name, which no other machine holds; its id stays; unchanged when left out
- `--cpus`: processors; unchanged when left out
- `--memory`: memory, like 16G; unchanged when left out
- `--disk`: disk, like 300G; it only grows

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.this-mac` (refused, exit 2): This Mac is the computer itself, so no machine takes its name. Repair: name the machine another way.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.bad-size` (refused, exit 2): a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes. Repair: write it like `8G` or `256G`.
- `machine.small-disk` (refused, exit 2): the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows. Repair: ask for a disk at least as large as the one named.
- `machine.taken` (refused, exit 2): another machine is already known by that name or that id, case aside. Repair: name the machine another way, or delete the one there first.
- `machine.running` (refused, exit 2): the machine runs, and a running machine is not deleted: what it holds would be lost. Repair: stop it with `machines stop <machine>`, then delete it.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines restart

Stop a machine by its own shutdown, then start it again.

```sh
spwn-next machines restart dev --yes
```

Usage: `spwn-next machines restart <machine> [--yes] [--json]`

- `<machine>`: the machine, by its id or its name
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.two-macs` (refused, exit 2): two machines running macOS already run on this Mac, and macOS runs two at most. Repair: stop one of the two named, then start it again.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines cleanup

Delete every throwaway machine that is stopped, or only those named, and name the ones that run, which stay.

```sh
spwn-next machines cleanup --yes
```

Usage: `spwn-next machines cleanup [<machine>] [--yes] [--json]`

- `<machine>`: only this throwaway
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.kept` (refused, exit 2): the machine named is kept, not a throwaway, and a cleanup deletes throwaways alone. Repair: delete it by its name with `machines delete <machine> --confirm <machine>`, or name only throwaways.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines watch

Answer the fleet, then again each time a machine changes.

```sh
spwn-next machines watch
```

Usage: `spwn-next machines watch [--json]`

It keeps answering, the whole document again each time it changes, until it is interrupted.

When it fails:

- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines logs

Read what a machine's last run wrote on its console, then what ran it said of that run; it changes nothing.

```sh
spwn-next machines logs dev --lines 50
```

Usage: `spwn-next machines logs <machine> [--lines <lines>] [--json]`

- `<machine>`: the machine
- `--lines`: how many lines from the end, of its console and of what ran it each; 200 when left out, 0 is all

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.bad-lines` (refused, exit 2): the lines asked are not a whole number from 0 to 10000. Repair: ask like `--lines 50`, or `--lines 0` for every line.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines ssh

Open a terminal session in a machine of this Mac, as its user, through your own ssh and the host key pinned for it.

```sh
spwn-next machines ssh dev
```

Usage: `spwn-next machines ssh <machine> [--json]`

- `<machine>`: the machine, by its id or its name

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.elsewhere` (refused, exit 2): the machine is one of another Mac, whose machines trust that Mac's key alone, and no session crosses the link yet. Repair: reach it from that Mac: run the same command there, with the machine's own name.
- `machine.not-running` (refused, exit 2): the machine is stopped, and only a running machine runs a command. Repair: start it with `machines start <machine>`, then run it again.
- `machine.unpinned` (refused, exit 2): no host key is pinned for the machine, or its boot printed none within its time or another than the one pinned, over the hypervisor's channel, so it was stopped, is never dialed and nothing is written there. Repair: start the machine again: its boot pins its host key; one that prints another is deleted with `machines delete <machine> --confirm <machine>` and made again.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines exec

Run one command in a machine of this Mac and print its output; the exit code is the command's.

```sh
spwn-next machines exec dev -- uname -a
```

Usage: `spwn-next machines exec <machine> <command...> [--json]`

- `<machine>`: the machine
- `<command...>`: the command and its arguments, after --, each one word in the machine

When it fails:

- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.bad-command` (refused, exit 2): the command is empty, or a word of it holds a NUL, which no shell carries. Repair: write the command after --, like `machines exec dev -- uname -a`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.elsewhere` (refused, exit 2): the machine is one of another Mac, whose machines trust that Mac's key alone, and no session crosses the link yet. Repair: reach it from that Mac: run the same command there, with the machine's own name.
- `machine.not-running` (refused, exit 2): the machine is stopped, and only a running machine runs a command. Repair: start it with `machines start <machine>`, then run it again.
- `machine.unpinned` (refused, exit 2): no host key is pinned for the machine, or its boot printed none within its time or another than the one pinned, over the hypervisor's channel, so it was stopped, is never dialed and nothing is written there. Repair: start the machine again: its boot pins its host key; one that prints another is deleted with `machines delete <machine> --confirm <machine>` and made again.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines cp

Copy a file or a folder between this Mac and a machine, or between two machines; what is there is replaced whole only when it is asked.

```sh
spwn-next machines cp ./report.pdf build:~/Documents/
```

Usage: `spwn-next machines cp <source> <destination> [--overwrite] [--json]`

- `<source>`: what is copied: a file or a folder of this Mac, by its path, or of a machine, as <machine>:<path>
- `<destination>`: where it goes: a path of this Mac or <machine>:<path>; a folder there takes it under its own name
- `--overwrite`: replace what is already at the destination, a file or a folder, whole: a folder is never merged into the one there

When it fails:

- `machine.bad-path` (refused, exit 2): a path of this Mac is outside your home, the home whole, a link, or under a folder whose name starts with a dot or Library at its top, where keys and the files of each Spwn live; or a path names no machine, nothing there, or a folder that holds a link, a device, or more than a copy carries. Repair: copy a file or a folder of your home, like ~/Documents/report.pdf, to or from <machine>:<path>.
- `machine.bad-name` (refused, exit 2): a machine's name is 1 to 64 characters, with no control character and no invisible mark. Repair: name it in 1 to 64 characters, like `Dev Linux`.
- `machine.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `machine.not-running` (refused, exit 2): the machine is stopped, and only a running machine runs a command. Repair: start it with `machines start <machine>`, then run it again.
- `machine.exists` (refused, exit 2): a file or a folder is already at the destination, and a copy never writes over one unless it is asked. Repair: name another destination, or copy again with --overwrite to replace it.
- `machine.unpinned` (refused, exit 2): no host key is pinned for the machine, or its boot printed none within its time or another than the one pinned, over the hypervisor's channel, so it was stopped, is never dialed and nothing is written there. Repair: start the machine again: its boot pins its host key; one that prints another is deleted with `machines delete <machine> --confirm <machine>` and made again.
- `machine.unreached` (failed, exit 1): this Mac's key could not be put in for the machine's user admin, the machine could not be reached under the host key pinned for it by that key, or a step of its program's update did not answer; a start that meets it stops the machine. Repair: start the machine again with `machines start <machine>`; when it fails again, the words after its name say why.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines unlock

Reach a paired Mac that waits for its disk's password after a power cut, so you type it into the Mac's own prompt.

```sh
spwn-next machines unlock mini
```

Usage: `spwn-next machines unlock <mac> [--json]`

- `<mac>`: the paired Mac

When it fails:

- `machine.no-mac` (refused, exit 2): no Mac is paired under that name, so Spwn knows nowhere to reach. Repair: list the paired Macs with `devices list`, then run it again with one of their names.
- `machine.unaddressed` (refused, exit 2): the link does not know where that Mac is on the local network, or its hardware address, so nothing is sent to it. Repair: wake or unlock that Mac at the Mac itself: Spwn learns where a paired Mac is once the link opens on the network.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.

## machines wake

Wake a sleeping paired Mac over the local network; with --tell, be told the moment it answers again.

```sh
spwn-next machines wake mini --tell
```

Usage: `spwn-next machines wake <mac> [--tell] [--no-packet] [--json]`

- `<mac>`: the paired Mac
- `--tell`: be told once, by a notification, when it answers again
- `--no-packet`: send nothing; only be told when it answers again, with --tell

When it fails:

- `machine.bad-wake` (refused, exit 2): --no-packet sends nothing, so without --tell the command would do nothing at all. Repair: add --tell to be told when the Mac answers again, or drop --no-packet to wake it.
- `machine.no-mac` (refused, exit 2): no Mac is paired under that name, so Spwn knows nowhere to reach. Repair: list the paired Macs with `devices list`, then run it again with one of their names.
- `machine.unaddressed` (refused, exit 2): the link does not know where that Mac is on the local network, or its hardware address, so nothing is sent to it. Repair: wake or unlock that Mac at the Mac itself: Spwn learns where a paired Mac is once the link opens on the network.
- `machine.host-failed` (failed, exit 1): what runs the machines on this host did not answer as expected. Repair: check that `machines list` answers, then run it again.
