import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { Unread } from '../../../kernel/failure/unread.ts';

export const unknown = new Mode({
    code: 'plugins.unknown',
    repair: 'name a plugin `spwn library list` shows, or add the source that holds it',
    type: notFound,
    when: 'a plugin to install, or one it requires, is held by no source of the Library',
});

export const noPack = new Mode({
    code: 'plugins.no-pack',
    repair: 'name a pack `spwn library list` shows, or add the source that holds it',
    type: notFound,
    when: 'a pack the Machinefile names under `packs` is held by no source of the Library',
});

export const cycle = new Mode({
    code: 'plugins.cycle',
    repair: "take one `requires` of the ring out of its plugin's file",
    type: refused,
    when: 'plugins require each other in a ring, so none can be installed first',
});

export const noMethod = new Mode({
    code: 'plugins.no-method',
    repair: 'install it on a machine of a system it names, or name it under `install:` for a manager of this one',
    type: refused,
    when: 'the app of the plugin names no manager that installs it on the system of the machine',
});

export const neededByHand = new Mode({
    code: 'plugins.needed-by-hand',
    repair: "install it with the machine's own package manager, then ask again",
    type: refused,
    when: 'the machine lacks something the plugins asked for need to run, and no manager Spwn installs it with runs there',
});

export const shellUnanswered = new Mode({
    code: 'plugins.shell-unanswered',
    repair: 'name the way under `plugins:` in the Machinefile, as `{ name: "@spwn/node", via: mise }`, then ask again',
    type: refused,
    when: "the account's own shell did not answer, so Spwn cannot tell whether a copy is already there, which it would leave",
});

export const nodeTooOld = new Mode({
    code: 'plugins.node-too-old',
    repair: 'put a newer Node on the machine, then ask again',
    type: refused,
    when: 'a plugin needs a newer Node than the machine has, or than the plan would install',
});

export const noManager = new Mode({
    code: 'plugins.no-manager',
    repair: 'install one of the managers the refusal lists, or name one in the Machinefile under `managers: { prefer }` so the plan installs it',
    type: refused,
    when: 'every manager that could install the app on this system is denied, absent, or one the plan may not install',
});

export const pinnedUnavailable = new Mode({
    code: 'plugins.pinned-unavailable',
    repair: 'name under `via:` a manager the plugin names under `install:` for this system, or take the `via:` out',
    type: refused,
    when: 'the manager a Machinefile pins the plugin to with `via:` cannot install it here, and a pin never falls back',
});

export const versionAlias = new Mode({
    code: 'plugins.version-alias',
    repair: 'pin the version itself under `version:`, from a digit (`22`, `22.24.0`), never `lts`, `latest` or another name',
    type: refused,
    when: 'a Machinefile pins a version a manager of exact versions would read as an alias, a name it resolves to a version of its own choosing',
});

export const climbsOnHost = new Mode({
    code: 'plugins.climbs-on-host',
    repair: 'install it in a machine of the fleet, or by another way its plugin names under `install:`',
    type: refused,
    when: 'a cask shipped as an installer package would have Homebrew reach root by itself on This Mac, an admin command the plan neither names nor authorizes once',
});

export const managerForbidden = new Mode({
    code: 'plugins.manager-forbidden',
    repair: 'name under `--to` a manager the Machinefile the machine follows neither denies nor pins away from, or change that file',
    type: refused,
    when: 'the manager a move names is one the Machinefile the machine follows denies, or the file pins the plugin to another',
});

export const heldForbidden = new Mode({
    code: 'plugins.held-forbidden',
    repair: 'remove the plugin from the machine, then apply again: it is then installed by the manager the policy picks',
    type: refused,
    when: 'the manager that installed the app is one a Machinefile now denies or pins away from, and the plan would run a step of it',
});

export const noSystem = new Mode({
    code: 'plugins.no-system',
    repair: 'check that `spwn machines list` shows it running and that `spwn machines exec` reaches it, then run it again',
    type: failed,
    when: 'the system of the machine is named by none of its facts, and the kernel it answered is neither Linux nor Darwin',
});

export const noUser = new Mode({
    code: 'plugins.no-user',
    repair: 'check that `spwn machines exec <machine> id -un` names the account the machine runs as, then run it again',
    type: failed,
    when: 'the machine named no account the plan runs as, which an installer package that installs for one account is handed, so nothing was planned',
});

export const noProgram = new Mode({
    code: 'plugins.no-program',
    repair: 'install the manager named, so that root finds it in the folders of Homebrew or of the system, then run it again',
    type: failed,
    when: 'the program of the manager its admin steps run was not found in the folders root looks in, as an absolute path a plan may name, so nothing was planned',
});

export const silent = new Mode({
    code: 'plugins.silent',
    repair: 'open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again',
    type: failed,
    when: 'the machine answered no command in its time, so what it runs and carries could not be read and nothing was planned',
});

export const recordUnreadable = new Mode({
    code: 'plugins.record-unreadable',
    repair: "run `spwn memory reset --record 'plugins.installs/<record>' --plan`, <record> being the one named above, to read what is lost with it, then the same with `--confirm reset`: that record alone is set aside as it is, and every other one is kept",
    type: failed,
    when: 'what an earlier install added could not be read, so nothing is installed or removed over it',
});

export const unknownWrites = new Mode({
    code: 'plugins.unknown-writes',
    repair: "read the step named above, then run it again with `--confirm` and the plugin's name to give your word",
    type: refused,
    when: 'a step of the plan cannot say which files it writes, and nothing confirmed it, so nothing ran',
});

export const escalates = new Mode({
    code: 'plugins.escalates',
    repair: 'check the script for words such as `su` or `sudo`. Remove unnecessary text or rewrite the step to run as a regular user, then review `spwn plugins plan <plugin> --on <machine>` before retrying',
    type: refused,
    when: 'Spwn could not verify that this step can run safely as a regular user, so it stopped before running the plan',
});

export const sourceChanged = new Mode({
    code: 'plugins.source-changed',
    repair: "planned by a Machinefile, read the machine's `spwn machinefile plan` and apply it by day with `--seen`, its digest and `--yes`: the word of whoever drives that apply is the consent, and the night never gives it; otherwise run `spwn plugins show` on it to read what it runs now, then the command the refusal names, `spwn plugins install <plugin> --on <machine> --confirm <plugin>`; if its way changed, remove it first",
    type: refused,
    when: "the plugin's file in the Library, or a file it takes from the store, is no longer the one its install ran, and it was not named again, or a Machinefile planned it again and its apply was given no word, as the night never is, so nothing ran",
});

export const noSuchPackage = new Mode({
    code: 'plugins.no-such-package',
    repair: "read the name in the plugin's file against `apt-cache show`, `brew info --cask`, `brew info --formula` or `bun pm view` on the machine, and write the package's own name; run `apt-get update` first if the machine's lists are old",
    type: refused,
    when: 'a step would ask a manager for a name it does not hold as exactly one package of that name, which it could read as a pattern, another package or a removal, so nothing ran',
});

export const storeSignedOut = new Mode({
    code: 'plugins.signed-out',
    repair: 'open the App Store on the machine and sign in with the account that owns the app, then plan again: Spwn signs into nothing',
    type: refused,
    when: 'a step would install an app of the App Store while no account is signed in there, and mas installs only an app the signed-in account already owns, so nothing ran',
});

export const planChanged = new Mode({
    code: 'plugins.plan-changed',
    repair: 'read the plan again, with `spwn plugins plan` for an install or `spwn plugins remove --plan` for a removal, then give the digest it answers',
    type: refused,
    when: "the plan is no longer the one you read: the Library, the machine's records or its lists changed since, so nothing ran",
});

export const planUnread = new Unread(planChanged);

export const scriptTooLarge = new Mode({
    code: 'plugins.script-too-large',
    repair: 'install what the script installs by another method of the plugin, or run the script yourself on the machine',
    type: refused,
    when: "the body the plugin's script fetched is past the 131072 bytes (128 KiB) a machine takes in one word, so nothing of the plan ran",
});

export const unfit = new Mode({
    code: 'plugins.unfit',
    repair: 'correct the reported problem in the plugin manifest, then run `spwn plugins plan <plugin> --on <machine>` again on the same machine',
    type: refused,
    when: 'the file of the plugin does not fit the plugin API, so nothing of it is installed',
});

export const recordUnwritten = new Mode({
    code: 'plugins.record-unwritten',
    repair: 'read the reason, then install the plugin again',
    type: failed,
    when: 'the plugin record could not be saved. Some package steps may already have run',
});

export const rootRefused = new Mode({
    code: 'plugins.root-refused',
    repair: 'read the reason, then run it again and give the rights when the plan asks for them',
    type: refused,
    when: 'the plan has admin steps and the rights of an administrator were not given for it, so none of its steps ran',
});

export const rootKept = new Mode({
    code: 'plugins.root-kept',
    repair: 'clear every sudo ticket of your account with `sudo -K` in a terminal on the machine, or wait five minutes',
    type: failed,
    when: 'the steps ran, but the rights of an administrator given for the plan could not be given back at its end',
});

export const rootUnsupervised = new Mode({
    code: 'plugins.root-unsupervised',
    repair: 'look for what the step started with `ps -U 0` in a terminal on the machine, end it with `sudo kill`, then inspect the packages before retrying. An interrupted step can leave a package without a receipt',
    type: failed,
    when: 'the guard of an admin step was killed. Some work may still run as root. Further steps and final verification were stopped',
});

// value: apt's lists are still coming to a machine, about 40 MB the first time: no failure of the plan, which is asked
// again, by itself when a person waits at a terminal.
export const listDownloading = new Mode({
    code: 'plugins.list-downloading',
    repair: 'ask again: the download goes on by itself, and the next try joins it',
    type: failed,
    when: "Ubuntu's package list is not there yet",
});

export const stepFailed = new Mode({
    code: 'plugins.step-failed',
    repair: 'check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying',
    type: failed,
    when: 'a command failed during planning or installation. Check the machine for partial changes',
});

export const widens = new Mode({
    code: 'plugins.removal-widens',
    repair: 'remove the programs named above yourself, if you want them gone, then remove the plugin again',
    type: refused,
    when: "the manager would remove more than the plugin's install added, so nothing was removed",
});

export const stillRequired = new Mode({
    code: 'plugins.still-required',
    repair: 'remove the formulae and casks named above first, if you want them gone, then remove the plugin again',
    type: refused,
    when: 'a formula the removal would take is needed by a formula or a cask the machine holds, so nothing was removed',
});

export const notInstalled = new Mode({
    code: 'plugins.not-installed',
    repair: 'run `spwn plugins list --on <machine>` to see which installations Spwn recorded there',
    type: notFound,
    when: 'the machine holds no record of an install of that plugin',
});

export const noWay = new Mode({
    code: 'plugins.no-way',
    repair: 'run `spwn plugins show` on the plugin, then name a manager its app names under `install:`',
    type: refused,
    when: "the plugin's app names no way of that manager for the system of the machine",
});

export const dumpUnread = new Mode({
    code: 'plugins.dump-unread',
    repair: 'run the command named above on the machine yourself, repair what it says, then import again',
    type: failed,
    when: 'a manager the machine holds did not say what it holds, so no draft was written: a draft from a part of the machine would lose the rest',
});

export const draftOutside = new Mode({
    code: 'plugins.draft-outside',
    repair: 'name a folder below your home, like `~/spwn-import`',
    type: refused,
    when: 'the folder of the draft is no clean path below the home of this account, so nothing was read and nothing written',
});

export const draftThere = new Mode({
    code: 'plugins.draft-there',
    repair: 'name another folder, or move the draft it holds away first',
    type: refused,
    when: 'the folder already holds a draft, which may be one you edited, so nothing was written',
});

export const draftUnwritten = new Mode({
    code: 'plugins.draft-unwritten',
    repair: 'read why below, set the folder right or name another, then import again',
    type: failed,
    when: 'the draft could not be written in the folder named; nothing of the machine was changed',
});

export const libraryUnread = new Mode({
    code: 'plugins.library-unread',
    repair: 'run `spwn library list` to read why, repair it, then import again',
    type: failed,
    when: 'the plugins of the Library could not be listed, so what the machine holds could not be sorted against them and no draft was written',
});
