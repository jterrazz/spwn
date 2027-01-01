import type { Acts, Confirms } from '../../../kernel/call/call.ts';
import { machine } from './documents.ts';
import type { Machine } from './documents.ts';
import { machineInput } from './inputs.ts';
import { badName, hostFailed, noMachine, unavailable, unmade } from './modes.ts';

export const keep: Acts<typeof machineInput, Machine> = {
    answers: machine,
    errors: [badName, noMachine, unmade, hostFailed],
    example: 'machines keep dev',
    far: true,
    inputs: machineInput,
    mark: 'acts',
    name: 'machines.keep',
    scope: 'never',
    summary: 'Keep a throwaway machine through cleanups.',
};

// invariant: the former typed command remains recognizable. It can only show why it is closed.
export const rebuild: Confirms<typeof machineInput, Machine> = {
    answers: machine,
    confirm: () => ({ consequence: unavailable.when, shows: true }),
    confirmationHelp: 'Accepted for compatibility only. Rebuild always refuses.',
    errors: [unavailable],
    example: 'machines rebuild dev',
    inputs: machineInput,
    mark: 'confirm',
    name: 'machines.rebuild',
    names: 'machine',
    scope: 'never',
    summary:
        'Not available yet, even with --confirm: make a new machine from the same Machinefile instead.',
};
