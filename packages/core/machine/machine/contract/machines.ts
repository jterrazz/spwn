import type { Plans, Reads } from '../../../kernel/call/call.ts';
import { undoneIn } from '../../../kernel/call/undone.ts';
import { changed, untold } from '../../../kernel/confirmation/known.ts';
import { cleaned, deleted, detail, fleet, machine, screened } from './documents.ts';
import type { Cleaned, Console, Deleted, Detail, Fleet, Machine } from './documents.ts';
import { fresh } from './fresh.ts';
import { moved, strange, unproved } from './guests.ts';
import {
    cleanupInput,
    createInput,
    editInput,
    fleetInput,
    logsInput,
    machineInput,
    nameInput,
    removeInput,
    startInput,
    waits,
} from './inputs.ts';
import {
    alreadyRunning,
    badLines,
    badMachinefile,
    badMount,
    badName,
    badNetwork,
    badSize,
    crowded,
    hostFailed,
    interrupted,
    kept,
    lowSpace,
    noImage,
    noKey,
    noMachine,
    noMemory,
    overMac,
    pressNeeded,
    previewUncoverable,
    previewUnread,
    resizeRunning,
    running,
    smallDisk,
    taken,
    thisMacName,
    twoMacs,
    unasked,
    unfollowed,
    unlocked,
    unpinned,
    unreached,
    unready,
} from './modes.ts';
import {
    made,
    printed,
    removed,
    reshaped,
    seenDetail,
    seenFleet,
    started,
    turned,
} from './opened.ts';
import { unmade } from './resting.ts';

export { copy, exec, ssh } from './reaching.ts';

export const read: Reads<typeof nameInput, Detail> = {
    answers: detail,
    errors: [badName, noMachine, hostFailed],
    example: 'machines show dev',
    far: true,
    inputs: nameInput,
    mark: 'reads',
    name: 'machines.show',
    scope: seenDetail,
    summary: 'Read one machine: its state, and every page this build shows for it.',
};

export const list: Reads<typeof fleetInput, Fleet> = {
    answers: fleet,
    errors: [hostFailed],
    example: 'machines list',
    far: true,
    fresh,
    inputs: fleetInput,
    mark: 'reads',
    name: 'machines.list',
    scope: seenFleet,
    summary: 'List the machines of this host, and the state of each.',
};

export const start: Plans<typeof startInput, Machine> = {
    answers: machine,
    errors: [
        badName,
        noMachine,
        unmade,
        alreadyRunning,
        twoMacs,
        noMemory,
        crowded,
        badMount,
        unlocked,
        unready,
        unpinned,
        unreached,
        interrupted,
        noKey,
        hostFailed,
    ],
    example: 'machines start dev',
    far: true,
    halts: waits,
    inputs: startInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'machines.start',
    scope: started,
    summary:
        'Start a machine that is stopped, once this Mac has room for it beside those that run.',
};

export const restart: Plans<typeof machineInput, Machine> = {
    answers: machine,
    confirm: (input) => ({
        consequence: `what runs on the machine ${input.machine} and was not saved`,
    }),
    errors: [badName, noMachine, unmade, twoMacs, noMemory, hostFailed],
    example: 'machines restart dev --yes',
    inputs: machineInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'machines.restart',
    scope: turned,
    summary: 'Stop a machine by its own shutdown, then start it again.',
};

export const create: Plans<typeof createInput, Machine> = {
    answers: machine,
    errors: [
        badName,
        thisMacName,
        badSize,
        overMac,
        lowSpace,
        smallDisk,
        badMount,
        badNetwork,
        taken,
        noImage,
        noKey,
        noMachine,
        badMachinefile,
        previewUnread,
        previewUncoverable,
        pressNeeded,
        unfollowed,
        hostFailed,
    ],
    example: "machines create 'Dev Linux' --image base-ubuntu --disk 100G",
    here: (input) => input.from !== '',
    inputs: createInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'machines.create',
    scope: made,
    summary: 'Make a machine from an image of this Mac, stopped, kept unless it is a throwaway.',
};

export const edit: Plans<typeof editInput, Machine> = {
    answers: machine,
    errors: [
        badName,
        thisMacName,
        noMachine,
        unmade,
        unasked,
        badSize,
        smallDisk,
        taken,
        resizeRunning,
        hostFailed,
    ],
    example: 'machines edit dev --memory 16G',
    inputs: editInput,
    mark: 'plans',
    name: 'machines.edit',
    scope: reshaped,
    summary:
        'Rename a machine, its id kept, or resize a stopped one: its processors, its memory, its disk, which only grows.',
};

export const cleanup: Plans<typeof cleanupInput, Cleaned> = {
    answers: cleaned,
    confirm: () => ({
        consequence: 'every throwaway machine that is stopped, its disk and everything on it',
    }),
    errors: [badName, noMachine, kept, hostFailed, untold],
    example: 'machines cleanup --yes',
    inputs: cleanupInput,
    mark: 'plans',
    name: 'machines.cleanup',
    scope: 'never',
    summary:
        'Delete every throwaway machine that is stopped, or only those named, and name the ones that run, which stay.',
    undone: undoneIn(
        cleaned,
        '`spwn machines delete` with the name of each one left, which says why it was left and what removes it',
        ({ left = [] }) => left.map((one) => one.machine),
    ),
};

export const stop: Plans<typeof machineInput, Machine> = {
    answers: machine,
    confirm: (input) => ({
        consequence: `what runs on the machine ${input.machine} and was not saved`,
    }),
    errors: [badName, noMachine, unmade, hostFailed],
    example: 'machines stop dev --yes',
    inputs: machineInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'machines.stop',
    scope: turned,
    summary: 'Stop a machine that runs, its disk kept.',
};

// value: Go's `Delete`, named `remove` here since `delete` is a word of the language.
export const remove: Plans<typeof removeInput, Deleted> = {
    answers: deleted,
    confirm: (input) => ({
        consequence: `the machine ${input.name}, its disk and everything on it`,
    }),
    errors: [badName, noMachine, running, moved, strange, unproved, changed, untold, hostFailed],
    example: 'machines delete dev --confirm dev',
    far: true,
    inputs: removeInput,
    knows: 'name',
    mark: 'plans',
    name: 'machines.delete',
    names: 'name',
    scope: removed,
    summary: 'Delete a machine and its disk, for good.',
};

export const logs: Reads<typeof logsInput, Console> = {
    answers: screened,
    errors: [badName, noMachine, badLines, hostFailed],
    example: 'machines logs dev --lines 50',
    far: true,
    inputs: logsInput,
    mark: 'reads',
    name: 'machines.logs',
    scope: printed,
    summary:
        "Read what a machine's last run wrote on its console, then what ran it said of that run; it changes nothing.",
};

export const watch: Reads<typeof fleetInput, Fleet> = {
    answers: fleet,
    errors: [hostFailed],
    example: 'machines watch',
    far: true,
    inputs: fleetInput,
    mark: 'reads',
    name: 'machines.watch',
    scope: seenFleet,
    summary: 'Answer the fleet, then again each time a machine changes.',
};
