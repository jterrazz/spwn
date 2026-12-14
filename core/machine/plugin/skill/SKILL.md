---
name: plugin
description: What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.
---

# plugin

What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.

Every command takes `--json` to answer a document; a failure carries its code, its exit status and its repair.

## plugins list

List what a machine carries, by attention: updates, failed, not managed, then what is fine, folded.

```sh
spwn-next plugins list --all
```

Usage: `spwn-next plugins list [--on <machine>] [--all] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--all`: unfold every group

When it fails:

- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory dump` to read the record, then remove the plugin again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## plugins show

Show one plugin on a machine: installed or not, by which method, its version and the newest, what it brings, which files it writes.

```sh
spwn-next plugins show @spwn/git
```

Usage: `spwn-next plugins show <plugin> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: a Library name

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: run `spwn library validate` on the plugin, and repair what it names.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory dump` to read the record, then remove the plugin again.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## plugins install

Install plugins on a machine, with what each requires, saying each step and each file written before it happens.

```sh
spwn-next plugins install @spwn/git --confirm @spwn/git
```

Usage: `spwn-next plugins install <plugin...> [--on <machine>] [--confirm <plugin>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin...>`: Library names
- `--confirm`: type `<plugin>` again to confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: run `spwn library validate` on the plugin, and repair what it names.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory dump` to read the record, then remove the plugin again.
- `plugins.record-unwritten` (failed, exit 1): the record of what an install adds could not be written, so its manager was not run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: give them back yourself with `sudo -k` in a terminal on the machine.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed before it ended what the step started, so some of it may still run as root; no step of the plan ran after it, the rights were given back, and no record of the plan was read against the machine. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then install or remove the plugin again: its record still holds all the step may have added.
- `plugins.step-failed` (failed, exit 1): a step did not succeed on the machine; the steps after it were not run, and the record says what the machine holds now. Repair: read what the step answered, repair it on the machine, then run it again.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list` to read what the machine carries.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): a step that is no admin step calls a program that reaches root by itself, so nothing of the plan ran. Repair: mark the plugin or its method `sudo: true` and take the climb out of its words, so its steps run through the one port of root.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, a file it takes from the store, or the body its script fetches, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## plugins update

Update the plugins that have a newer version; bare, all of them.

```sh
spwn-next plugins update
```

Usage: `spwn-next plugins update <plugin...> [--on <machine>] [--manager <manager>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin...>`: only these
- `--manager`: update everything one manager holds, every key it answers to: `brew` is formulae and casks, `cask` casks alone; not with names

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: run `spwn library validate` on the plugin, and repair what it names.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory dump` to read the record, then remove the plugin again.
- `plugins.record-unwritten` (failed, exit 1): the record of what an install adds could not be written, so its manager was not run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: give them back yourself with `sudo -k` in a terminal on the machine.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed before it ended what the step started, so some of it may still run as root; no step of the plan ran after it, the rights were given back, and no record of the plan was read against the machine. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then install or remove the plugin again: its record still holds all the step may have added.
- `plugins.step-failed` (failed, exit 1): a step did not succeed on the machine; the steps after it were not run, and the record says what the machine holds now. Repair: read what the step answered, repair it on the machine, then run it again.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list` to read what the machine carries.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): a step that is no admin step calls a program that reaches root by itself, so nothing of the plan ran. Repair: mark the plugin or its method `sudo: true` and take the climb out of its words, so its steps run through the one port of root.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, a file it takes from the store, or the body its script fetches, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## plugins remove

Uninstall plugins from a machine. What you changed by hand in their files stays.

```sh
spwn-next plugins remove @spwn/zed --yes
```

Usage: `spwn-next plugins remove <plugin...> [--on <machine>] [--yes] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin...>`: Library names
- `--yes`: confirm what the call destroys. Without it the call lists the loss and stops: ask the person first.

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: run `spwn library validate` on the plugin, and repair what it names.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory dump` to read the record, then remove the plugin again.
- `plugins.record-unwritten` (failed, exit 1): the record of what an install adds could not be written, so its manager was not run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: give them back yourself with `sudo -k` in a terminal on the machine.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed before it ended what the step started, so some of it may still run as root; no step of the plan ran after it, the rights were given back, and no record of the plan was read against the machine. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then install or remove the plugin again: its record still holds all the step may have added.
- `plugins.step-failed` (failed, exit 1): a step did not succeed on the machine; the steps after it were not run, and the record says what the machine holds now. Repair: read what the step answered, repair it on the machine, then run it again.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list` to read what the machine carries.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): a step that is no admin step calls a program that reaches root by itself, so nothing of the plan ran. Repair: mark the plugin or its method `sudo: true` and take the climb out of its words, so its steps run through the one port of root.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, a file it takes from the store, or the body its script fetches, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.

## plugins move

Switch an installed plugin to another of its install methods, installing the new copy before removing the old.

```sh
spwn-next plugins move @spwn/git --to brew
```

Usage: `spwn-next plugins move <plugin> [--on <machine>] [--to <to>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: a Library name
- `--to`: the manager to move to, any key it answers to: `brew` is a formula or a cask, `cask` a cask alone

When it fails:

- `plugins.no-way` (refused, exit 2): the plugin's app has no method of that manager for the system of the machine. Repair: run `spwn plugins show` on the plugin, then name a manager one of its methods installs by.
- `plugins.manager-forbidden` (refused, exit 2): the manager a move names is one the Machinefile the machine follows denies, or the file pins the plugin to another. Repair: name under `--to` a manager the Machinefile the machine follows neither denies nor pins away from, or change that file.
- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: run `spwn library validate` on the plugin, and repair what it names.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory dump` to read the record, then remove the plugin again.
- `plugins.record-unwritten` (failed, exit 1): the record of what an install adds could not be written, so its manager was not run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: give them back yourself with `sudo -k` in a terminal on the machine.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed before it ended what the step started, so some of it may still run as root; no step of the plan ran after it, the rights were given back, and no record of the plan was read against the machine. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then install or remove the plugin again: its record still holds all the step may have added.
- `plugins.step-failed` (failed, exit 1): a step did not succeed on the machine; the steps after it were not run, and the record says what the machine holds now. Repair: read what the step answered, repair it on the machine, then run it again.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list` to read what the machine carries.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): a step that is no admin step calls a program that reaches root by itself, so nothing of the plan ran. Repair: mark the plugin or its method `sudo: true` and take the climb out of its words, so its steps run through the one port of root.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, a file it takes from the store, or the body its script fetches, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `machines list` shows it running, then run it again.
- `extension.released` (refused, exit 2): the machine is still run by the released Spwn, so nothing acts on it before the swap. Repair: do it from the released Spwn; --plan still says what it would do.
