---
name: setting
description: The settings of a machine, each one a named value that is set, read and taken back.
---

# setting

The settings of a machine, each one a named value that is set, read and taken back.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## settings levels

Show each public choice, the level it comes from and pending changes.

```sh
spwn-next settings levels timezone
```

Usage: `spwn-next settings levels [<name>] [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: one public setting, or every setting when omitted

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: run `spwn settings levels --on <machine>` to check the available setting names.
- `setting.bad-level` (refused, exit 2): the setting or target cannot take this level. Repair: choose a public setting and use --all alone or --with-machines on a device.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the settings file for this machine under `.spwn/settings` in the project or `settings` in the app data folder and correct the reported problem.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## settings refresh

Read a machine’s setting and apply its pending level while you watch.

```sh
spwn-next settings refresh timezone --on dev
```

Usage: `spwn-next settings refresh <name> [--on <machine>] [--plan] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the public setting to read and bring up to date
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: run `spwn settings levels --on <machine>` to check the available setting names.
- `setting.bad-level` (refused, exit 2): the setting or target cannot take this level. Repair: choose a public setting and use --all alone or --with-machines on a device.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the settings file for this machine under `.spwn/settings` in the project or `settings` in the app data folder and correct the reported problem.
- `setting.level-unwatched` (refused, exit 2): a level change or a paired settings set requires a watched run. Repair: run the change while watching its result.
- `settings.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: check `spwn settings levels <name> --on <machine>`. If no value is set, there is nothing to remove. To assign one, run `spwn settings set <name> <value> --on <machine>`.
- `settings.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check the failed step on the machine, correct the problem and retry the setting.
- `settings.admin-step` (refused, exit 2): the setting's steps are admin steps, which run only through a Machinefile's plan that names them; nothing was run. Repair: set it under `settings:` of the machine's Machinefile and apply it by day, which names each admin step before the one authorization it asks of you.
- `settings.not-here-yet` (refused, exit 2): a setting that changes files would change this Mac's, and only a setting of macOS's own, the Dock's or an admin one, changes This Mac. Repair: set it on a machine of the fleet.
- `settings.bad-value` (refused, exit 2): the setting does not take this value. Repair: check the allowed values in `spwn library show <plugin>` and match their spelling and case.
- `settings.no-home` (failed, exit 1): Spwn could not access the home folder on this machine, so it wrote nothing. Repair: start the machine and check that its user has a home folder, then ask again.
- `settings.owners-block` (refused, exit 2): a file holds the setting's block as the owner has it: edited since Spwn wrote it, or there with no record of Spwn's; nothing was written. Repair: to keep your edit, run `spwn settings unset <name> --on <machine>`: Spwn leaves the block and stops managing it; take the setting out of the Machinefile too. To give it back to Spwn, run the same command, delete the block with its markers, then set it again.
- `settings.deleted-block` (refused, exit 2): a file no longer holds the block Spwn wrote there: the owner took it out, and Spwn does not write it back; nothing was written. Repair: to leave it out, run `spwn settings unset <name> --on <machine>` and take the setting out of the Machinefile. To have it written again, run the same command, then set it again.
- `settings.damaged-block` (refused, exit 2): the markers of the setting's block in a file do not pair; nothing was written. Repair: open the file on the machine and mend the marker line said, putting back the one that is missing, then ask again. To take the block out instead, delete its lines with its markers, then run `spwn settings unset <name> --on <machine>`: a line left there without markers still works, and a key still signs in.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## settings set

Set a setting on a machine, and say what it did.

```sh
spwn-next settings set timezone utc --on dev
```

Usage: `spwn-next settings set <name> <value> [--on <machine>] [--all] [--with-machines] [--plan] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the setting
- `<value>`: the value it takes
- `--all`: change the level for all machines of the answering engine
- `--with-machines`: change the level for the device and its machines
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: run `spwn settings levels --on <machine>` to check the available setting names.
- `settings.bad-value` (refused, exit 2): the setting does not take this value. Repair: check the allowed values in `spwn library show <plugin>` and match their spelling and case.
- `settings.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check the failed step on the machine, correct the problem and retry the setting.
- `settings.not-here-yet` (refused, exit 2): a setting that changes files would change this Mac's, and only a setting of macOS's own, the Dock's or an admin one, changes This Mac. Repair: set it on a machine of the fleet.
- `settings.admin-step` (refused, exit 2): the setting's steps are admin steps, which run only through a Machinefile's plan that names them; nothing was run. Repair: set it under `settings:` of the machine's Machinefile and apply it by day, which names each admin step before the one authorization it asks of you.
- `settings.no-home` (failed, exit 1): Spwn could not access the home folder on this machine, so it wrote nothing. Repair: start the machine and check that its user has a home folder, then ask again.
- `settings.owners-block` (refused, exit 2): a file holds the setting's block as the owner has it: edited since Spwn wrote it, or there with no record of Spwn's; nothing was written. Repair: to keep your edit, run `spwn settings unset <name> --on <machine>`: Spwn leaves the block and stops managing it; take the setting out of the Machinefile too. To give it back to Spwn, run the same command, delete the block with its markers, then set it again.
- `settings.deleted-block` (refused, exit 2): a file no longer holds the block Spwn wrote there: the owner took it out, and Spwn does not write it back; nothing was written. Repair: to leave it out, run `spwn settings unset <name> --on <machine>` and take the setting out of the Machinefile. To have it written again, run the same command, then set it again.
- `settings.damaged-block` (refused, exit 2): the markers of the setting's block in a file do not pair; nothing was written. Repair: open the file on the machine and mend the marker line said, putting back the one that is missing, then ask again. To take the block out instead, delete its lines with its markers, then run `spwn settings unset <name> --on <machine>`: a line left there without markers still works, and a key still signs in.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the settings file for this machine under `.spwn/settings` in the project or `settings` in the app data folder and correct the reported problem.
- `setting.bad-level` (refused, exit 2): the setting or target cannot take this level. Repair: choose a public setting and use --all alone or --with-machines on a device.
- `setting.level-unwatched` (refused, exit 2): a level change or a paired settings set requires a watched run. Repair: run the change while watching its result.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## settings show

Read the value a setting has on a machine.

```sh
spwn-next settings show timezone --on dev
```

Usage: `spwn-next settings show <name> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the setting

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: run `spwn settings levels --on <machine>` to check the available setting names.
- `settings.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: check `spwn settings levels <name> --on <machine>`. If no value is set, there is nothing to remove. To assign one, run `spwn settings set <name> <value> --on <machine>`.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the settings file for this machine under `.spwn/settings` in the project or `settings` in the app data folder and correct the reported problem.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## settings unset

Take a setting back from a machine, and say what was undone.

```sh
spwn-next settings unset timezone --on dev --yes
```

Usage: `spwn-next settings unset <name> [--on <machine>] [--all] [--with-machines] [--seen <seen>] [--plan] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<name>`: the setting
- `--all`: change the level for all machines of the answering engine
- `--with-machines`: change the level for the device and its machines
- `--seen`: the digest shown for this level removal, required with --yes
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--yes`: confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `settings.unknown-setting` (not-found, exit 2): no plugin of the store holds this setting. Repair: run `spwn settings levels --on <machine>` to check the available setting names.
- `settings.not-set` (not-found, exit 2): the setting was never set on this machine. Repair: check `spwn settings levels <name> --on <machine>`. If no value is set, there is nothing to remove. To assign one, run `spwn settings set <name> <value> --on <machine>`.
- `settings.not-applied` (failed, exit 1): a step of the setting did not succeed on the machine, and the value was not kept. Repair: check the failed step on the machine, correct the problem and retry the setting.
- `settings.not-here-yet` (refused, exit 2): a setting that changes files would change this Mac's, and only a setting of macOS's own, the Dock's or an admin one, changes This Mac. Repair: set it on a machine of the fleet.
- `settings.admin-step` (refused, exit 2): the setting's steps are admin steps, which run only through a Machinefile's plan that names them; nothing was run. Repair: set it under `settings:` of the machine's Machinefile and apply it by day, which names each admin step before the one authorization it asks of you.
- `settings.no-home` (failed, exit 1): Spwn could not access the home folder on this machine, so it wrote nothing. Repair: start the machine and check that its user has a home folder, then ask again.
- `settings.damaged-block` (refused, exit 2): the markers of the setting's block in a file do not pair; nothing was written. Repair: open the file on the machine and mend the marker line said, putting back the one that is missing, then ask again. To take the block out instead, delete its lines with its markers, then run `spwn settings unset <name> --on <machine>`: a line left there without markers still works, and a key still signs in.
- `settings.store-failed` (failed, exit 1): the settings could not be read or written. Repair: check the settings file for this machine under `.spwn/settings` in the project or `settings` in the app data folder and correct the reported problem.
- `confirmation.needed` (needs-confirmation, exit 2): nothing ran: the call waits for your yes to what it does. Repair: read what it does, then run it again with --yes.
- `setting.bad-level` (refused, exit 2): the setting or target cannot take this level. Repair: choose a public setting and use --all alone or --with-machines on a device.
- `setting.level-unwatched` (refused, exit 2): a level change or a paired settings set requires a watched run. Repair: run the change while watching its result.
- `settings.bad-value` (refused, exit 2): the setting does not take this value. Repair: check the allowed values in `spwn library show <plugin>` and match their spelling and case.
- `settings.owners-block` (refused, exit 2): a file holds the setting's block as the owner has it: edited since Spwn wrote it, or there with no record of Spwn's; nothing was written. Repair: to keep your edit, run `spwn settings unset <name> --on <machine>`: Spwn leaves the block and stops managing it; take the setting out of the Machinefile too. To give it back to Spwn, run the same command, delete the block with its markers, then set it again.
- `settings.deleted-block` (refused, exit 2): a file no longer holds the block Spwn wrote there: the owner took it out, and Spwn does not write it back; nothing was written. Repair: to leave it out, run `spwn settings unset <name> --on <machine>` and take the setting out of the Machinefile. To have it written again, run the same command, then set it again.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
