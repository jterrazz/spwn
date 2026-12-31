import type { Plans } from '../../../kernel/call/call.ts';
import { machine } from './documents.ts';
import type { Machine } from './documents.ts';
import { machineInput, startInput, waits } from './inputs.ts';
import {
    alreadyRunning,
    badMount,
    badName,
    crowded,
    hostFailed,
    interrupted,
    noKey,
    noMachine,
    noMemory,
    twoMacs,
    unlocked,
    unpinned,
    unreached,
    unready,
} from './modes.ts';
import { unmade } from './resting.ts';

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
    summary: 'Stop a machine by its own shutdown, then start it again.',
};
