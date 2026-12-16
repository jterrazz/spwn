import type { Acts, Confirms } from '../../../kernel/call/call.ts';
import { machine } from './documents.ts';
import type { Machine } from './documents.ts';
import { machineInput } from './inputs.ts';
import {
    badMachinefile,
    badName,
    crowded,
    hostFailed,
    noImage,
    noMachine,
    noRoom,
    thisMacName,
    twoMacs,
    unfollowed,
} from './modes.ts';

export const keep: Acts<typeof machineInput, Machine> = {
    answers: machine,
    errors: [badName, noMachine, hostFailed],
    example: 'machines keep dev',
    far: true,
    inputs: machineInput,
    mark: 'acts',
    name: 'machines.keep',
    summary: 'Keep a throwaway machine through cleanups.',
};

export const rebuild: Confirms<typeof machineInput, Machine> = {
    answers: machine,
    confirm: ({ machine: name }) => ({
        consequence: `everything on the disk of ${name}; it is made again from the file it follows`,
    }),
    errors: [
        badName,
        noMachine,
        thisMacName,
        unfollowed,
        twoMacs,
        crowded,
        noImage,
        badMachinefile,
        hostFailed,
        noRoom,
    ],
    example: 'machines rebuild dev --confirm dev',
    far: true,
    inputs: machineInput,
    lasts: 'operation',
    mark: 'confirm',
    name: 'machines.rebuild',
    names: 'machine',
    summary: 'Replace a machine’s disk from the Machinefile it follows.',
};
