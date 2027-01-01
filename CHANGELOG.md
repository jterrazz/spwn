# Changelog

What changes for you in each version of Spwn, newest first. The page of each
[release](https://github.com/jterrazz/spwn/releases) is made from this file.

## Unreleased

### Highlights

- **Compare two builds.** Choose Reverse engineer in the Library to get Reverse Engineer Anything (REA), its agent skill and a sample that shows which functions changed.
- **Open a folder and edit it live.** Press Open folder in Machinefiles and choose it once, or run `spwn sources open ~/fleet`. Spwn reads your Machinefiles and plugins as they are on disk. Save a file, and the next plan has it. No commit and no update are needed.
- **Change a Machinefile with one command.** `spwn machinefile show` lists the image, the size, the packs and the plugins, each with the file it comes from. `spwn library change @fleet/dev --add @spwn/bun` adds a plugin and keeps your comments.
- **See what a Machinefile is made of, and change it there.** Its page in the Library shows the base, the size, the packs and the plugins, each with the file it comes from. Add, remove or change one, read the plan, then write it to the file.

### Changes

- `spwn sources open` replaces `spwn sources add --clone`. The clones you follow become open folders by themselves, under the same names, even when you gave their path through a link such as `~/code`: Spwn follows it once and keeps the real path. A plan you read before the update has to be read again.
- Machinefiles lists your files under the folder they are in. Any folder of yours opens there, whatever its name: when that name is taken, reserved or cannot be written in a command, Spwn finds one for commands and the window keeps showing the real one. In a terminal, `--free` does the same. Close folder makes Spwn forget a folder and deletes nothing. A folder that is missing, that your rights or macOS keep closed, or that other people can change, says which with what to do.
- An open folder can be any folder of yours, with git or without. Spwn never runs git in it, and leaves aside the files it does not know.
- A file with a fault is listed with what is wrong, and no longer hides the others.
- `spwn library new` and `spwn library copy` can write in an open folder, such as `@fleet/tools`.
- `spwn library change` also drops a plugin or a pack, and sets the image, the parent and the size. Add `--plan` to see the lines, the Machinefiles and the machines it touches. It never commits and never applies. Your file keeps its rights, its Finder tags and its access list.
- When a parent cannot be read, `spwn library change` names it and writes nothing, except to give the file another parent: the change then goes ahead, and the plan says that the old rights cannot be known. It also refuses a new parent that would change what the machine may ask of Spwn, or its protection.
- When a file holds several faults, a `--drop` that removes one of them is written, and the plan says which fault stays.
- A file with no plugin list of its own uses its parent's. Spwn refuses to add a plugin there, because a new list would hide the inherited ones. Change the parent, or add `--own` to copy them first.
- `spwn library show` says which Machinefiles and machines use the file.
- `spwn sources remove` also names the machines that still use the source.
- A machine starts only when the memory of the Mac has room for it. If not, Spwn names the machines that hold the memory. Add `--wait` to `spwn machines start` to start it once there is room, or `--anyway` to start it now.
- A server that Spwn brings back waits while there is no room, and `spwn needs list` says which machines hold it.
- The retired support setup leaves existing machines intact. Remove its sample and skills from custom Machinefiles before planning again.
- A Mac new to Spwn gets Tart 2.43.0, which refuses an image damaged during its download. A Mac that already has Tart from Spwn keeps its copy.
- **A machine changes only when you apply its file.** The nightly update is gone, and an hour you had set no longer runs. When a file changes, `spwn machinefile list` shows the machine as behind until you apply it.
- `spwn machinefile follow` no longer takes `--nightly` or `--no-nightly`. Remove them from your scripts.
- The key `update-at` does nothing now. A file that has it still works, and `spwn machinefile validate` tells you that you can delete it.
- A Machinefile can say `spwn: { scopes: [machines:manage] }` and `protected: true`. Spwn shows them in the plan and keeps them when you apply the file yourself. Spwn checks them each time a machine asks. Spwn 0.2.0 refuses a whole file that has one of these keys, so update each computer before you add them to a file you share.
- **A machine can make its own machines.** Give it `machines:manage`, and `spwn machines create`, `start`, `stop` and `delete` work in it, on the machines it made and no other. `spwn machines list` says who made each one. [See what it may do](packages/core/machine/machine/README.md#how-does-a-machine-make-another).
- A machine cannot give one it makes more processors or memory than your Mac has: the refusal says how much it has. Your own calls are unchanged.
- The window shows a machine under the one that made it. Its page says who made it, what it made, what it may do and what it did or was refused. Delete one that made others, and the sheet names those that stay.
- The window says what a file lets its machines do before you create one, and gives it with that same click. The Overview of a machine shows what it was given.
- A machine created in the window from a file of your own is set up by the same click, as with the files of Spwn. When Spwn cannot tell in advance what the file does, you still review it after creation.
- The Journal is ready to say what a machine asks Spwn to do, such as “machine dev started tmp-build”, and what it was refused, with the scope it lacked. The lines of the past read as before.
- `spwn machinefile unfollow` also withdraws the scopes and the protection of the machine.
- An extension of your own that passes `left` to `defineKey` is now refused, so remove that option.
- The rules you turned on, such as security updates, run at one hour for every machine: 03:00, or the one you give to `spwn upkeep set --at`. If a file said `update-at: never` to keep them off a machine, run `spwn rules choose security --machine <machine> --choice off` instead.
- **Each new machine has its own ssh host key**, made inside it in its first start. The machines you already have keep theirs, and nothing changes for your `ssh`. To give one its own, [make it again](docs/guides/update.md#give-an-older-machine-its-own-ssh-key).

### Fixes

- A plan says what is wrong when a source is your home folder itself, which version 0.2.0 could follow.
- When others can write the script of a plugin, or it is a link, the refusal names the file and gives the `chmod` line that repairs its rights.
- `spwn open` finds the app before macOS has seen it once.
- `spwn machines cp` notices a file rewritten at the same size within the same millisecond.
- What you typed or pasted before a question can no longer answer it. A command that waits for a name, a word or a yes then changes nothing and tells you to run it again.

## 0.2.0 (2026-12-30)

Pick a job, read what it will do, and get a machine that is ready for it.

> [!IMPORTANT]
> This version holds security repairs. [Update Spwn](docs/guides/update.md), then stop each machine that
> is on, and start every machine once.

![The Developer job in the Library: what it can do, and one button to make the computer](docs/_assets/release-0.2.0.webp)

### Highlights

- **A machine for a job.** Five come with Spwn: write code, explore data, sort support tickets, match receipts, make short videos.
- **A machine from your own file.** You read the plan, you agree, and nothing else runs.
- **Servers that come back.** If one stops by itself, Spwn starts it again.
- **No more waiting.** Work in one machine while another starts or is copied.
- **Lighter.** At rest, Spwn wakes once a minute instead of every second.

### Changes

- Commands that change something ask first. In a script, pass `--yes`.
- Spwn deletes only what it can prove it made. For an image from 0.1.0, it asks you to type its name.
- The Agent and OS tabs are gone. They did nothing yet.
- `spwn machines unlock` and `spwn machines wake` are gone.
- Some settings of `configuration.yaml`, such as `cli`, are no longer read. Spwn names them.

### Fixes

- `spwn machines cp` no longer alters files that are not plain text. Copy again any that matter.

## 0.1.0 (2026-12-19)

The first release of Spwn as an app for your Mac.

> [!WARNING]
> Use [the latest version](https://github.com/jterrazz/spwn/releases/latest) instead. It holds security repairs.

### Highlights

- **Run machines**, Linux or macOS: make them, start them, open a terminal, copy files.
- **Follow a file.** Spwn compares it with the machine, shows the missing steps, and runs them once you agree.
- **Install tools by name**, then update or remove them.
- **See what a machine does**: its load, ports, disk, accounts and servers.
