import type { Acts, Plans, Reads } from '../../../kernel/call/call.ts';
import { untold, changed as wordChanged } from '../../../kernel/confirmation/known.ts';
import { carries, changed, planned, shown } from './documents.ts';
import type { Carries, Changed, Planned, Shown } from './documents.ts';
import { imported } from './imported.ts';
import type { Imported } from './imported.ts';
import {
    importInput,
    installInput,
    listInput,
    moveInput,
    pluginsInput,
    removeInput,
    showInput,
    updateInput,
} from './inputs.ts';
import {
    climbsOnHost,
    cycle,
    draftOutside,
    draftThere,
    draftUnwritten,
    dumpUnread,
    escalates,
    heldForbidden,
    libraryUnread,
    listDownloading,
    managerForbidden,
    neededByHand,
    nodeTooOld,
    noManager,
    noMethod,
    noProgram,
    noSuchPackage,
    noSystem,
    notInstalled,
    noUser,
    noWay,
    pinnedUnavailable,
    planChanged,
    recordUnreadable,
    recordUnwritten,
    rootKept,
    rootRefused,
    rootUnsupervised,
    scriptTooLarge,
    shellUnanswered,
    silent,
    sourceChanged,
    stepFailed,
    stillRequired,
    storeSignedOut,
    unfit,
    unknown,
    unknownWrites,
    versionAlias,
    widens,
} from './modes.ts';
import { alreadyThere, stillNeeded } from './needed.ts';

const reading = [
    unknown,
    unfit,
    cycle,
    neededByHand,
    nodeTooOld,
    shellUnanswered,
    noMethod,
    noManager,
    pinnedUnavailable,
    versionAlias,
    noSystem,
    silent,
    recordUnreadable,
    listDownloading,
    stepFailed,
];

const acting = [
    unknown,
    unfit,
    cycle,
    neededByHand,
    nodeTooOld,
    shellUnanswered,
    noMethod,
    noManager,
    noProgram,
    pinnedUnavailable,
    versionAlias,
    heldForbidden,
    noSystem,
    noUser,
    climbsOnHost,
    silent,
    recordUnreadable,
    recordUnwritten,
    rootRefused,
    rootKept,
    rootUnsupervised,
    stepFailed,
    widens,
    stillRequired,
    notInstalled,
    unknownWrites,
    escalates,
    sourceChanged,
    scriptTooLarge,
    noSuchPackage,
    storeSignedOut,
];

export const list: Reads<typeof listInput, Carries> = {
    answers: carries,
    errors: [recordUnreadable],
    example: 'plugins list --all',
    inputs: listInput,
    mark: 'reads',
    name: 'plugins.list',
    scope: 'never',
    summary:
        'List what a machine carries, by attention: updates, failed, not managed, then what is fine, folded.',
};

export const show: Reads<typeof showInput, Shown> = {
    answers: shown,
    errors: reading,
    example: 'plugins show @spwn/git',
    inputs: showInput,
    mark: 'reads',
    name: 'plugins.show',
    scope: 'never',
    summary:
        'Show one plugin on a machine: installed or not, by which method, its version and the newest, what it brings, which files it writes.',
};

const planning = [
    unknown,
    unfit,
    cycle,
    neededByHand,
    nodeTooOld,
    shellUnanswered,
    noMethod,
    noManager,
    noProgram,
    pinnedUnavailable,
    versionAlias,
    heldForbidden,
    noSystem,
    noUser,
    climbsOnHost,
    silent,
    recordUnreadable,
    sourceChanged,
    scriptTooLarge,
    noSuchPackage,
    storeSignedOut,
    stepFailed,
];

export const plan: Reads<typeof pluginsInput, Planned> = {
    answers: planned,
    errors: planning,
    example: 'plugins plan @spwn/git',
    inputs: pluginsInput,
    mark: 'reads',
    name: 'plugins.plan',
    scope: 'never',
    summary:
        "Show the steps an install of plugins would run on a machine, the refresh of its lists first, each version as apt's archive stands now, a fetched script by its address and the plugin sum, and the digest that names them; it reads apt's archive as the user into a folder of its own, removed after, fetches a script to name what it reads and never runs it, runs no step, touches none of the machine's lists and asks no root.",
};

export const installOf: Plans<typeof installInput, Changed> = {
    answers: changed,
    confirm: (input) => ({
        consequence: `${input.plugin} and what it requires is installed on the machine, a script among them running what it alone says`,
    }),
    errors: [...acting, alreadyThere, planChanged],
    example: 'plugins install @spwn/git --confirm @spwn/git',
    inputs: installInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'plugins.install',
    names: 'plugin',
    scope: 'never',
    summary:
        'Install plugins on a machine, with what each requires, saying each step and each file written before it happens.',
};

// invariant: an update runs on the name typed again, the engine's word: the plugins it names, or, none named, the
// machine's, since it then updates every plugin the machine holds; a yes never runs it.
export const update: Plans<typeof updateInput, Changed> = {
    answers: changed,
    confirm: (input) => ({
        consequence:
            (input.plugin ?? '') === ''
                ? 'every plugin the machine holds is updated, each to the version its manager answers'
                : `${input.plugin} is updated, each to the version its manager answers`,
    }),
    errors: [...acting, wordChanged, untold],
    example: 'plugins update @spwn/git --confirm @spwn/git',
    inputs: updateInput,
    judges: true,
    lasts: 'operation',
    mark: 'plans',
    name: 'plugins.update',
    names: 'plugin',
    scope: 'never',
    summary:
        'Update the plugins that have a newer version; bare, all of them, on the machine named again.',
};

export const remove: Plans<typeof removeInput, Changed> = {
    answers: changed,
    confirm: (input) => ({
        consequence: `what ${input.plugin} installed is removed from the machine`,
    }),
    errors: [...acting, stillNeeded, planChanged],
    example: 'plugins remove @spwn/zed --confirm @spwn/zed',
    inputs: removeInput,
    mark: 'plans',
    name: 'plugins.remove',
    names: 'plugin',
    scope: 'never',
    summary:
        'Uninstall plugins from a machine. What you changed by hand in their files stays, and so does what a script did when nothing takes it back: the answer names it.',
};

export const move: Plans<typeof moveInput, Changed> = {
    answers: changed,
    errors: [noWay, managerForbidden, ...acting],
    example: 'plugins move @spwn/git --to brew',
    inputs: moveInput,
    mark: 'plans',
    name: 'plugins.move',
    scope: 'never',
    summary:
        'Switch install methods. Spwn installs and checks the new copy, then removes the old one. If it stops, the answer names the copy left.',
};

// invariant: an import reads a machine and never changes it: it asks each manager the machine holds what it holds, as
// the user, by words that write nothing, installs nothing and removes nothing; what it writes is two files in the
// folder named, on the Mac that answers, and nothing anywhere else.
export const importOf: Acts<typeof importInput, Imported> = {
    answers: imported,
    errors: [
        draftOutside,
        draftThere,
        draftUnwritten,
        dumpUnread,
        libraryUnread,
        noSystem,
        silent,
        stepFailed,
    ],
    example: 'plugins import ~/spwn-import',
    here: () => true,
    inputs: importInput,
    mark: 'acts',
    name: 'plugins.import',
    scope: 'never',
    summary:
        'Read what the managers of a machine hold, and write it as a draft Machinefile and a list to sort in a folder you name; the machine is never changed.',
};
