import type { Acts, Plans, Reads } from '../../../kernel/call/call.ts';
import { undoneIn } from '../../../kernel/call/undone.ts';
import { changed, untold } from '../../../kernel/confirmation/known.ts';
import { uncopied } from './cancelled.ts';
import {
    cleaned,
    copied,
    deleted,
    detail,
    fleet,
    machine,
    reached,
    screened,
} from './documents.ts';
import type {
    Cleaned,
    Console,
    Copied,
    Deleted,
    Detail,
    Fleet,
    Machine,
    Reached,
} from './documents.ts';
import { ofThisMac } from './ends.ts';
import { fresh } from './fresh.ts';
import { moved, strange, unproved } from './guests.ts';
import {
    cleanupInput,
    copyInput,
    createInput,
    editInput,
    execInput,
    fleetInput,
    logsInput,
    machineInput,
    nameInput,
} from './inputs.ts';
import {
    alreadyRunning,
    badCommand,
    badLines,
    badMachinefile,
    badMount,
    badName,
    badNetwork,
    badPath,
    badSize,
    crowded,
    elsewhere,
    exists,
    hostFailed,
    interrupted,
    kept,
    lowSpace,
    noImage,
    noKey,
    noMachine,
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
import { idle, unmade } from './resting.ts';

export const read: Reads<typeof nameInput, Detail> = {
    answers: detail,
    errors: [badName, noMachine, hostFailed],
    example: 'machines show dev',
    far: true,
    inputs: nameInput,
    mark: 'reads',
    name: 'machines.show',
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
    summary: 'List the machines of this host, and the state of each.',
};

export const start: Plans<typeof nameInput, Machine> = {
    answers: machine,
    errors: [
        badName,
        noMachine,
        unmade,
        alreadyRunning,
        twoMacs,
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
    inputs: nameInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'machines.start',
    summary: 'Start a machine that is stopped.',
};

export const create: Plans<typeof createInput, Machine> = {
    answers: machine,
    errors: [
        badName,
        thisMacName,
        badSize,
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
    summary:
        'Rename a machine, its id kept, or resize a stopped one: its processors, its memory, its disk, which only grows.',
};

export const restart: Plans<typeof machineInput, Machine> = {
    answers: machine,
    confirm: (input) => ({
        consequence: `what runs on the machine ${input.machine} and was not saved`,
    }),
    errors: [badName, noMachine, unmade, twoMacs, hostFailed],
    example: 'machines restart dev --yes',
    inputs: machineInput,
    lasts: 'operation',
    mark: 'plans',
    name: 'machines.restart',
    summary: 'Stop a machine by its own shutdown, then start it again.',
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
    summary: 'Stop a machine that runs, its disk kept.',
};

// value: Go's `Delete`, named `remove` here since `delete` is a word of the language.
export const remove: Plans<typeof nameInput, Deleted> = {
    answers: deleted,
    confirm: (input) => ({
        consequence: `the machine ${input.name}, its disk and everything on it`,
    }),
    errors: [badName, noMachine, running, moved, strange, unproved, changed, hostFailed],
    example: 'machines delete dev --confirm dev',
    far: true,
    inputs: nameInput,
    knows: 'name',
    mark: 'plans',
    name: 'machines.delete',
    names: 'name',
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
    summary:
        "Read what a machine's last run wrote on its console, then what ran it said of that run; it changes nothing.",
};

export const copy: Plans<typeof copyInput, Copied> = {
    answers: copied,
    errors: [badPath, badName, noMachine, ...idle, exists, unpinned, ...uncopied, hostFailed],
    example: 'machines cp ./report.pdf build:~/Documents/',
    far: true,
    halts: true,
    here: (input) => ofThisMac(input.source) || ofThisMac(input.destination),
    inputs: copyInput,
    mark: 'plans',
    name: 'machines.cp',
    summary:
        'Copy a file or a folder between this Mac and a machine, or between two machines; what is there is replaced whole only when it is asked.',
};

export const ssh: Acts<typeof machineInput, Reached> = {
    answers: reached,
    errors: [badName, noMachine, elsewhere, ...idle, unpinned, hostFailed],
    example: 'machines ssh dev',
    inputs: machineInput,
    mark: 'acts',
    name: 'machines.ssh',
    summary:
        'Open a terminal session in a machine of this Mac, as its user, through your own ssh and the host key pinned for it.',
};

export const exec: Acts<typeof execInput, Reached> = {
    answers: reached,
    errors: [badName, badCommand, noMachine, elsewhere, ...idle, unpinned, hostFailed],
    example: 'machines exec dev -- uname -a',
    inputs: execInput,
    mark: 'acts',
    name: 'machines.exec',
    summary:
        "Run one command in a machine of this Mac and print its output; the exit code is the command's.",
};

export const watch: Reads<typeof fleetInput, Fleet> = {
    answers: fleet,
    errors: [hostFailed],
    example: 'machines watch',
    far: true,
    inputs: fleetInput,
    mark: 'reads',
    name: 'machines.watch',
    summary: 'Answer the fleet, then again each time a machine changes.',
};
