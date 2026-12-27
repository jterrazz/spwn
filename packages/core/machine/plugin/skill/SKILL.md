---
name: plugin
description: What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.
---

# plugin

What a plugin brings to a machine: the order plugins are installed in, the method each app is installed by, and the record of what an install added.

Use `--json` for ordinary Spwn answers. For a refusal, check the exit status and read `error.code` and `error.repair`. Session output can pass through unchanged.

## plugins list

List what a machine carries, by attention: updates, failed, not managed, then what is fine, folded.

```sh
spwn-next plugins list --all
```

Usage: `spwn-next plugins list [--on <machine>] [--all] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `--all`: unfold every group

When it fails:

- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory reset --record 'plugins.installs/<record>' --plan`, <record> being the one named above, to read what is lost with it, then the same with `--confirm reset`: that record alone is set aside as it is, and every other one is kept.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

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
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: correct the reported problem in the plugin manifest, then run `spwn plugins plan <plugin> --on <machine>` again on the same machine.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.needed-by-hand` (refused, exit 2): the machine lacks something the plugins asked for need to run, and no manager Spwn installs it with runs there. Repair: install it with the machine's own package manager, then ask again.
- `plugins.node-too-old` (refused, exit 2): a plugin needs a newer Node than the machine has, or than the plan would install. Repair: put a newer Node on the machine, then ask again.
- `plugins.shell-unanswered` (refused, exit 2): the account's own shell did not answer, so Spwn cannot tell whether a copy is already there, which it would leave. Repair: name the way under `plugins:` in the Machinefile, as `{ name: "@spwn/node", via: mise }`, then ask again.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.version-alias` (refused, exit 2): a Machinefile pins a version a manager of exact versions would read as an alias, a name it resolves to a version of its own choosing. Repair: pin the version itself under `version:`, from a digit (`22`, `22.24.0`), never `lts`, `latest` or another name.
- `plugins.no-system` (failed, exit 1): the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin. Repair: check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again.
- `plugins.silent` (failed, exit 1): the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned. Repair: open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory reset --record 'plugins.installs/<record>' --plan`, <record> being the one named above, to read what is lost with it, then the same with `--confirm reset`: that record alone is set aside as it is, and every other one is kept.
- `plugins.list-downloading` (failed, exit 1): Ubuntu's package list is not there yet. Repair: ask again: the download goes on by itself, and the next try joins it.
- `plugins.step-failed` (failed, exit 1): a command failed during planning or installation. Check the machine for partial changes. Repair: check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## plugins install

Install plugins on a machine, with what each requires, saying each step and each file written before it happens.

```sh
spwn-next plugins install @spwn/git --confirm @spwn/git
```

Usage: `spwn-next plugins install <plugin...> [--on <machine>] [--seen <seen>] [--attended] [--plan] [--confirm <plugin>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin...>`: Library names
- `--seen`: the digest of the plan you read; only that plan runs, and the install is refused when the plan is no longer that one
- `--attended`: a person is at this terminal, which the command line says by itself; System Settings opens for them alone
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<plugin>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: correct the reported problem in the plugin manifest, then run `spwn plugins plan <plugin> --on <machine>` again on the same machine.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.needed-by-hand` (refused, exit 2): the machine lacks something the plugins asked for need to run, and no manager Spwn installs it with runs there. Repair: install it with the machine's own package manager, then ask again.
- `plugins.node-too-old` (refused, exit 2): a plugin needs a newer Node than the machine has, or than the plan would install. Repair: put a newer Node on the machine, then ask again.
- `plugins.shell-unanswered` (refused, exit 2): the account's own shell did not answer, so Spwn cannot tell whether a copy is already there, which it would leave. Repair: name the way under `plugins:` in the Machinefile, as `{ name: "@spwn/node", via: mise }`, then ask again.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.no-program` (failed, exit 1): the program of the manager its admin steps run was not found in the folders root looks in, as an absolute path a plan may name, so nothing was planned. Repair: install the manager named, so that root finds it in the folders of Homebrew or of the system, then run it again.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.version-alias` (refused, exit 2): a Machinefile pins a version a manager of exact versions would read as an alias, a name it resolves to a version of its own choosing. Repair: pin the version itself under `version:`, from a digit (`22`, `22.24.0`), never `lts`, `latest` or another name.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.no-system` (failed, exit 1): the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin. Repair: check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again.
- `plugins.no-user` (failed, exit 1): the machine named no account the plan runs as, which an installer package that installs for one account is handed, so nothing was planned. Repair: check that `spwn machines exec <machine> id -un` names the account the machine runs as, then run it again.
- `plugins.climbs-on-host` (refused, exit 2): a cask shipped as an installer package would have Homebrew reach root by itself on This Mac, an admin command the plan neither names nor authorizes once. Repair: install it in a machine of the fleet, or by another way its plugin names under `install:`.
- `plugins.silent` (failed, exit 1): the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned. Repair: open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory reset --record 'plugins.installs/<record>' --plan`, <record> being the one named above, to read what is lost with it, then the same with `--confirm reset`: that record alone is set aside as it is, and every other one is kept.
- `plugins.record-unwritten` (failed, exit 1): the plugin record could not be saved. Some package steps may already have run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: clear every sudo ticket of your account with `sudo -K` in a terminal on the machine, or wait five minutes.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed. Some work may still run as root. Further steps and final verification were stopped. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then inspect the packages before retrying. An interrupted step can leave a package without a receipt.
- `plugins.step-failed` (failed, exit 1): a command failed during planning or installation. Check the machine for partial changes. Repair: check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list --on <machine>` to see which installations Spwn recorded there.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): Spwn could not verify that this step can run safely as a regular user, so it stopped before running the plan. Repair: check the script for words such as `su` or `sudo`. Remove unnecessary text or rewrite the step to run as a regular user, then review `spwn plugins plan <plugin> --on <machine>` before retrying.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, or a file it takes from the store, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `plugins.signed-out` (refused, exit 2): a step would install an app of the App Store while no account is signed in there, and mas installs only an app the signed-in account already owns, so nothing ran. Repair: open the App Store on the machine and sign in with the account that owns the app, then plan again: Spwn signs into nothing.
- `plugins.already-there` (refused, exit 2): a command the plugin gives is already on the machine and Spwn cannot call it its own, so nothing was installed. Repair: do what it says of the file it names, then install again.
- `plugins.plan-changed` (refused, exit 2): the plan is no longer the one you read: the Library, the machine's records or its lists changed since, so nothing ran. Repair: read the plan again, with `spwn plugins plan` for an install or `spwn plugins remove --plan` for a removal, then give the digest it answers.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## plugins update

Update the plugins that have a newer version; bare, all of them, on the machine named again.

```sh
spwn-next plugins update @spwn/git --confirm @spwn/git
```

Usage: `spwn-next plugins update [<plugin...>] [--on <machine>] [--manager <manager>] [--plan] [--confirm <plugin> | <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin...>`: only these
- `--manager`: update everything one manager holds, every key it answers to: `brew` is formulae and casks, `cask` casks alone; not with names
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<plugin>` again to confirm what the call does, or the machine's name when no `<plugin>` is named. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: correct the reported problem in the plugin manifest, then run `spwn plugins plan <plugin> --on <machine>` again on the same machine.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.needed-by-hand` (refused, exit 2): the machine lacks something the plugins asked for need to run, and no manager Spwn installs it with runs there. Repair: install it with the machine's own package manager, then ask again.
- `plugins.node-too-old` (refused, exit 2): a plugin needs a newer Node than the machine has, or than the plan would install. Repair: put a newer Node on the machine, then ask again.
- `plugins.shell-unanswered` (refused, exit 2): the account's own shell did not answer, so Spwn cannot tell whether a copy is already there, which it would leave. Repair: name the way under `plugins:` in the Machinefile, as `{ name: "@spwn/node", via: mise }`, then ask again.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.no-program` (failed, exit 1): the program of the manager its admin steps run was not found in the folders root looks in, as an absolute path a plan may name, so nothing was planned. Repair: install the manager named, so that root finds it in the folders of Homebrew or of the system, then run it again.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.version-alias` (refused, exit 2): a Machinefile pins a version a manager of exact versions would read as an alias, a name it resolves to a version of its own choosing. Repair: pin the version itself under `version:`, from a digit (`22`, `22.24.0`), never `lts`, `latest` or another name.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.no-system` (failed, exit 1): the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin. Repair: check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again.
- `plugins.no-user` (failed, exit 1): the machine named no account the plan runs as, which an installer package that installs for one account is handed, so nothing was planned. Repair: check that `spwn machines exec <machine> id -un` names the account the machine runs as, then run it again.
- `plugins.climbs-on-host` (refused, exit 2): a cask shipped as an installer package would have Homebrew reach root by itself on This Mac, an admin command the plan neither names nor authorizes once. Repair: install it in a machine of the fleet, or by another way its plugin names under `install:`.
- `plugins.silent` (failed, exit 1): the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned. Repair: open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory reset --record 'plugins.installs/<record>' --plan`, <record> being the one named above, to read what is lost with it, then the same with `--confirm reset`: that record alone is set aside as it is, and every other one is kept.
- `plugins.record-unwritten` (failed, exit 1): the plugin record could not be saved. Some package steps may already have run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: clear every sudo ticket of your account with `sudo -K` in a terminal on the machine, or wait five minutes.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed. Some work may still run as root. Further steps and final verification were stopped. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then inspect the packages before retrying. An interrupted step can leave a package without a receipt.
- `plugins.step-failed` (failed, exit 1): a command failed during planning or installation. Check the machine for partial changes. Repair: check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list --on <machine>` to see which installations Spwn recorded there.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): Spwn could not verify that this step can run safely as a regular user, so it stopped before running the plan. Repair: check the script for words such as `su` or `sudo`. Remove unnecessary text or rewrite the step to run as a regular user, then review `spwn plugins plan <plugin> --on <machine>` before retrying.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, or a file it takes from the store, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `plugins.signed-out` (refused, exit 2): a step would install an app of the App Store while no account is signed in there, and mas installs only an app the signed-in account already owns, so nothing ran. Repair: open the App Store on the machine and sign in with the account that owns the app, then plan again: Spwn signs into nothing.
- `confirmation.changed` (needs-confirmation, exit 2): nothing ran: this changed since you read it. Repair: look again, then answer for what is there now.
- `confirmation.untold` (refused, exit 2): nothing ran: Spwn cannot tell this machine from another made under its name. Repair: see which machines are there with `spwn machines list`, then make this one again, or act on it by hand.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## plugins remove

Uninstall plugins from a machine. What you changed by hand in their files stays, and so does what a script did when nothing takes it back: the answer names it.

```sh
spwn-next plugins remove @spwn/zed --confirm @spwn/zed
```

Usage: `spwn-next plugins remove <plugin...> [--on <machine>] [--seen <seen>] [--plan] [--confirm <plugin>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin...>`: Library names
- `--seen`: the digest of the plan you read; only that plan runs, and the removal is refused when the plan is no longer that one
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.
- `--confirm`: type `<plugin>` again to confirm what the call does. Without it the call says what it would do and stops: ask the person first.

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: correct the reported problem in the plugin manifest, then run `spwn plugins plan <plugin> --on <machine>` again on the same machine.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.needed-by-hand` (refused, exit 2): the machine lacks something the plugins asked for need to run, and no manager Spwn installs it with runs there. Repair: install it with the machine's own package manager, then ask again.
- `plugins.node-too-old` (refused, exit 2): a plugin needs a newer Node than the machine has, or than the plan would install. Repair: put a newer Node on the machine, then ask again.
- `plugins.shell-unanswered` (refused, exit 2): the account's own shell did not answer, so Spwn cannot tell whether a copy is already there, which it would leave. Repair: name the way under `plugins:` in the Machinefile, as `{ name: "@spwn/node", via: mise }`, then ask again.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.no-program` (failed, exit 1): the program of the manager its admin steps run was not found in the folders root looks in, as an absolute path a plan may name, so nothing was planned. Repair: install the manager named, so that root finds it in the folders of Homebrew or of the system, then run it again.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.version-alias` (refused, exit 2): a Machinefile pins a version a manager of exact versions would read as an alias, a name it resolves to a version of its own choosing. Repair: pin the version itself under `version:`, from a digit (`22`, `22.24.0`), never `lts`, `latest` or another name.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.no-system` (failed, exit 1): the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin. Repair: check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again.
- `plugins.no-user` (failed, exit 1): the machine named no account the plan runs as, which an installer package that installs for one account is handed, so nothing was planned. Repair: check that `spwn machines exec <machine> id -un` names the account the machine runs as, then run it again.
- `plugins.climbs-on-host` (refused, exit 2): a cask shipped as an installer package would have Homebrew reach root by itself on This Mac, an admin command the plan neither names nor authorizes once. Repair: install it in a machine of the fleet, or by another way its plugin names under `install:`.
- `plugins.silent` (failed, exit 1): the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned. Repair: open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory reset --record 'plugins.installs/<record>' --plan`, <record> being the one named above, to read what is lost with it, then the same with `--confirm reset`: that record alone is set aside as it is, and every other one is kept.
- `plugins.record-unwritten` (failed, exit 1): the plugin record could not be saved. Some package steps may already have run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: clear every sudo ticket of your account with `sudo -K` in a terminal on the machine, or wait five minutes.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed. Some work may still run as root. Further steps and final verification were stopped. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then inspect the packages before retrying. An interrupted step can leave a package without a receipt.
- `plugins.step-failed` (failed, exit 1): a command failed during planning or installation. Check the machine for partial changes. Repair: check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list --on <machine>` to see which installations Spwn recorded there.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): Spwn could not verify that this step can run safely as a regular user, so it stopped before running the plan. Repair: check the script for words such as `su` or `sudo`. Remove unnecessary text or rewrite the step to run as a regular user, then review `spwn plugins plan <plugin> --on <machine>` before retrying.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, or a file it takes from the store, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `plugins.signed-out` (refused, exit 2): a step would install an app of the App Store while no account is signed in there, and mas installs only an app the signed-in account already owns, so nothing ran. Repair: open the App Store on the machine and sign in with the account that owns the app, then plan again: Spwn signs into nothing.
- `plugins.still-needed` (refused, exit 2): a plugin that stays on the machine needs what the removal would take back, so nothing was removed. Repair: name both in one `spwn plugins remove`, or remove first the plugin that needs the other.
- `plugins.plan-changed` (refused, exit 2): the plan is no longer the one you read: the Library, the machine's records or its lists changed since, so nothing ran. Repair: read the plan again, with `spwn plugins plan` for an install or `spwn plugins remove --plan` for a removal, then give the digest it answers.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## plugins move

Switch install methods. Spwn installs and checks the new copy, then removes the old one. If it stops, the answer names the copy left.

```sh
spwn-next plugins move @spwn/git --to brew
```

Usage: `spwn-next plugins move <plugin> [--on <machine>] [--to <to>] [--plan] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: a Library name
- `--to`: the manager to move to, any key it answers to: `brew` is a formula or a cask, `cask` a cask alone
- `--plan`: say the steps it would take and the files it would write; it installs and changes nothing, and may read over the network what is new.

When it fails:

- `plugins.no-way` (refused, exit 2): the plugin's app names no way of that manager for the system of the machine. Repair: run `spwn plugins show` on the plugin, then name a manager its app names under `install:`.
- `plugins.manager-forbidden` (refused, exit 2): the manager a move names is one the Machinefile the machine follows denies, or the file pins the plugin to another. Repair: name under `--to` a manager the Machinefile the machine follows neither denies nor pins away from, or change that file.
- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: correct the reported problem in the plugin manifest, then run `spwn plugins plan <plugin> --on <machine>` again on the same machine.
- `plugins.cycle` (refused, exit 2): plugins require each other in a ring, so none can be installed first. Repair: take one `requires` of the ring out of its plugin's file.
- `plugins.needed-by-hand` (refused, exit 2): the machine lacks something the plugins asked for need to run, and no manager Spwn installs it with runs there. Repair: install it with the machine's own package manager, then ask again.
- `plugins.node-too-old` (refused, exit 2): a plugin needs a newer Node than the machine has, or than the plan would install. Repair: put a newer Node on the machine, then ask again.
- `plugins.shell-unanswered` (refused, exit 2): the account's own shell did not answer, so Spwn cannot tell whether a copy is already there, which it would leave. Repair: name the way under `plugins:` in the Machinefile, as `{ name: "@spwn/node", via: mise }`, then ask again.
- `plugins.no-method` (refused, exit 2): the app of the plugin names no manager that installs it on the system of the machine. Repair: install it on a machine of a system it names, or name it under `install:` for a manager of this one.
- `plugins.no-manager` (refused, exit 2): every manager that could install the app on this system is denied, absent, or one the plan may not install. Repair: install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it.
- `plugins.no-program` (failed, exit 1): the program of the manager its admin steps run was not found in the folders root looks in, as an absolute path a plan may name, so nothing was planned. Repair: install the manager named, so that root finds it in the folders of Homebrew or of the system, then run it again.
- `plugins.pinned-unavailable` (refused, exit 2): the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back. Repair: name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out.
- `plugins.version-alias` (refused, exit 2): a Machinefile pins a version a manager of exact versions would read as an alias, a name it resolves to a version of its own choosing. Repair: pin the version itself under `version:`, from a digit (`22`, `22.24.0`), never `lts`, `latest` or another name.
- `plugins.held-forbidden` (refused, exit 2): the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it. Repair: remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks.
- `plugins.no-system` (failed, exit 1): the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin. Repair: check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again.
- `plugins.no-user` (failed, exit 1): the machine named no account the plan runs as, which an installer package that installs for one account is handed, so nothing was planned. Repair: check that `spwn machines exec <machine> id -un` names the account the machine runs as, then run it again.
- `plugins.climbs-on-host` (refused, exit 2): a cask shipped as an installer package would have Homebrew reach root by itself on This Mac, an admin command the plan neither names nor authorizes once. Repair: install it in a machine of the fleet, or by another way its plugin names under `install:`.
- `plugins.silent` (failed, exit 1): the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned. Repair: open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again.
- `plugins.record-unreadable` (failed, exit 1): what an earlier install added could not be read, so nothing is installed or removed over it. Repair: run `spwn memory reset --record 'plugins.installs/<record>' --plan`, <record> being the one named above, to read what is lost with it, then the same with `--confirm reset`: that record alone is set aside as it is, and every other one is kept.
- `plugins.record-unwritten` (failed, exit 1): the plugin record could not be saved. Some package steps may already have run. Repair: read the reason, then install the plugin again.
- `plugins.root-refused` (refused, exit 2): the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran. Repair: read the reason, then run it again and give the rights when the plan asks for them.
- `plugins.root-kept` (failed, exit 1): the steps ran, but the rights of an administrator given for the plan could not be given back at its end. Repair: clear every sudo ticket of your account with `sudo -K` in a terminal on the machine, or wait five minutes.
- `plugins.root-unsupervised` (failed, exit 1): the guard of an admin step was killed. Some work may still run as root. Further steps and final verification were stopped. Repair: look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then inspect the packages before retrying. An interrupted step can leave a package without a receipt.
- `plugins.step-failed` (failed, exit 1): a command failed during planning or installation. Check the machine for partial changes. Repair: check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying.
- `plugins.removal-widens` (refused, exit 2): the manager would remove more than the plugin's install added, so nothing was removed. Repair: remove the programs named above yourself, if you want them gone, then remove the plugin again.
- `plugins.still-required` (refused, exit 2): a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed. Repair: remove the formulae and casks named above first, if you want them gone, then remove the plugin again.
- `plugins.not-installed` (not-found, exit 2): the machine holds no record of an install of that plugin. Repair: run `spwn plugins list --on <machine>` to see which installations Spwn recorded there.
- `plugins.unknown-writes` (refused, exit 2): a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran. Repair: read the step named above, then run it again with `--confirm` and the plugin's name to give your word.
- `plugins.escalates` (refused, exit 2): Spwn could not verify that this step can run safely as a regular user, so it stopped before running the plan. Repair: check the script for words such as `su` or `sudo`. Remove unnecessary text or rewrite the step to run as a regular user, then review `spwn plugins plan <plugin> --on <machine>` before retrying.
- `plugins.source-changed` (refused, exit 2): the plugin's file in the Library, or a file it takes from the store, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran. Repair: planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first.
- `plugins.script-too-large` (refused, exit 2): the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran. Repair: install what the script installs by another method of the plugin, or run the script yourself on the machine.
- `plugins.no-such-package` (refused, exit 2): a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran. Repair: read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old.
- `plugins.signed-out` (refused, exit 2): a step would install an app of the App Store while no account is signed in there, and mas installs only an app the signed-in account already owns, so nothing ran. Repair: open the App Store on the machine and sign in with the account that owns the app, then plan again: Spwn signs into nothing.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## plugins import

Read what the managers of a machine hold, and write it as a draft Machinefile and a list to sort in a folder you name; the machine is never changed.

```sh
spwn-next plugins import ~/spwn-import
```

Usage: `spwn-next plugins import <folder> [--on <machine>] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<folder>`: a folder below your home that holds no draft yet, made when it is not there: the draft Machinefile and the list to sort are written in it, and nothing anywhere else

When it fails:

- `plugins.draft-outside` (refused, exit 2): the folder of the draft is no clean path below the home of this account, so nothing was read and nothing written. Repair: name a folder below your home, like `~/spwn-import`.
- `plugins.draft-there` (refused, exit 2): the folder already holds a draft, which may be one you edited, so nothing was written. Repair: name another folder, or move the draft it holds away first.
- `plugins.draft-unwritten` (failed, exit 1): the draft could not be written in the folder named; nothing of the machine was changed. Repair: read why below, set the folder right or name another, then import again.
- `plugins.dump-unread` (failed, exit 1): a manager the machine holds did not say what it holds, so no draft was written: a draft from a part of the machine would lose the rest. Repair: run the command named above on the machine yourself, repair what it says, then import again.
- `plugins.library-unread` (failed, exit 1): the plugins of the Library could not be listed, so what the machine holds could not be sorted against them and no draft was written. Repair: run `spwn library list` to read why, repair it, then import again.
- `plugins.no-system` (failed, exit 1): the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin. Repair: check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again.
- `plugins.silent` (failed, exit 1): the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned. Repair: open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again.
- `plugins.step-failed` (failed, exit 1): a command failed during planning or installation. Check the machine for partial changes. Repair: check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.

## plugins allow

Say what to turn on in System Settings for a plugin's app, and open the place for a person at this Mac.

```sh
spwn-next plugins allow @spwn/jump-desktop-connect
```

Usage: `spwn-next plugins allow <plugin> [--on <machine>] [--permission <permission>] [--attended] [--json]`

- `--on`: the machine it acts on; This Mac, or the one spwn use chose, when it is left out
- `<plugin>`: a Library name
- `--permission`: the one to open, by the name its plugin gives it; the first it needs otherwise
- `--attended`: a person is at this terminal, which the command line says by itself; System Settings opens for them alone

When it fails:

- `plugins.unknown` (not-found, exit 2): a plugin to install, or one it requires, is held by no source of the Library. Repair: name a plugin `spwn library list` shows, or add the source that holds it.
- `plugins.unfit` (refused, exit 2): the file of the plugin does not fit the plugin API, so nothing of it is installed. Repair: correct the reported problem in the plugin manifest, then run `spwn plugins plan <plugin> --on <machine>` again on the same machine.
- `plugins.no-system` (failed, exit 1): the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin. Repair: check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again.
- `plugins.silent` (failed, exit 1): the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned. Repair: open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again.
- `plugins.no-permission` (refused, exit 2): the plugin needs no such permission on that machine: only an app of a Mac does, and only what its plugin names. Repair: run `spwn plugins show` on the plugin to read what it needs.
- `library.clone-moved` (refused, exit 2): the HEAD of the clone is no longer the commit its record holds, so nothing of it is read until you take that commit. Repair: run `spwn sources update <name>` to read it at its new commit, and see what changed.
- `library.clone-foreign` (refused, exit 2): the clone, its .git, or the objects, refs, refs/heads, HEAD, packed-refs, config or config.worktree in it, is a link, belongs to another user or may be written by others, or the clone borrows the store of another repository by alternates or commondir, or its configuration turns extensions.worktreeConfig on. Repair: give a clone of your own, whose folder and .git are yours, written by you alone, no link, that borrows no other store and keeps no configuration of its work tree.
- `library.unreadable` (failed, exit 1): the files of a source could not be read or written. Repair: check that the path exists and that you have permission to access it.
- `library.unkept` (failed, exit 1): the memory could not keep or read the sources this Mac follows. Repair: read the cause above: when the disk is full, free some space and run it again; when a record is damaged, run `spwn memory reset --record <record> --plan`, <record> being the one the cause names, then the same with `--confirm reset`: that source alone is set aside, and no other changes.
- `extension.no-machine` (not-found, exit 2): this host has no machine of that name. Repair: run `spwn machines list` to read the names.
- `extension.machine-unreachable` (failed, exit 1): the machine could not be reached, so nothing was asked of it. Repair: check that `spwn machines list` shows it running, then run it again.
