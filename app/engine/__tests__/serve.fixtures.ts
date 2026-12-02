import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { wire } from '@spwn/core/kernel/schema/schema';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// value: one line of the desktop's recording: what was asked, and what the Go engine told.
export type Asking = { readonly asked: string; readonly told: string };

const recording = join(import.meta.dir, '../../desktop/specs/pages/engine.json');

// value: the calls of the recording the trial replayed that the core declares: the life of a machine. The line of an
// extension's call the trial replayed too is a row of specs/port/untranslated.txt, since the core never names one.
const ported = new Set(['machines.delete', 'machines.start', 'machines.stop']);

function isRecorded(
    line: unknown,
): line is Readonly<Record<string, unknown>> & { readonly call: string } {
    return (
        typeof line === 'object' && line !== null && typeof Reflect.get(line, 'call') === 'string'
    );
}

// value: the recorded lines of the calls the trial held, each as the desktop asks it, beside the line the Go engine
// wrote back to it.
export function recorded(): readonly Asking[] {
    const read: unknown = JSON.parse(readFileSync(recording, 'utf8'));
    const lines = Array.isArray(read) ? read.filter((one) => isRecorded(one)) : [];
    return lines
        .filter((one) => ported.has(one.call))
        .map((one) => {
            const { told, ...asked } = one;
            return { asked: JSON.stringify(asked), told: `${JSON.stringify(told)}\n` };
        });
}

const machineReleased = new Mode({
    code: 'machine.released',
    repair: 'do it from the released Spwn, which runs the machines of this Mac',
    type: refused,
    when: 'this machine is still run by the released Spwn',
});

const machine = { machine: { help: 'the machine', how: 'argument' } } as const;
const named = { name: { help: 'the machine', how: 'argument' } } as const;

// invariant: each call is declared as the Go declares it, by what crosses the wire: its name, its inputs, the word it
// asks and the failures it may answer; what it answers is the released Spwn's refusal, as the recording's host held
// both machines. The confirmations are the kernel's own, never a stand-in's.
export const releasedCalls: readonly Handler[] = [
    bind(
        {
            answers: wire.any(),
            errors: [machineReleased],
            example: 'machines start dev',
            far: true,
            inputs: machine,
            mark: 'acts',
            name: 'machines.start',
            summary: 'Start a machine that is stopped.',
        },
        async (_context, input) => await Promise.reject(machineReleased.of(input.machine)),
    ),
    bind(
        {
            answers: wire.any(),
            confirm: (input) => ({
                consequence: `what runs on the machine ${input.machine} and was not saved`,
            }),
            errors: [machineReleased],
            example: 'machines stop dev --yes',
            inputs: machine,
            mark: 'confirm',
            name: 'machines.stop',
            summary: 'Stop a machine that runs, its disk kept.',
        },
        async (_context, input) => await Promise.reject(machineReleased.of(input.machine)),
    ),
    bind(
        {
            answers: wire.any(),
            confirm: (input) => ({
                consequence: `the machine ${input.name}, its disk and everything on it`,
            }),
            errors: [machineReleased],
            example: 'machines delete dev --confirm dev',
            far: true,
            inputs: named,
            mark: 'confirm',
            name: 'machines.delete',
            names: 'name',
            summary: 'Delete a machine and its disk, for good.',
        },
        async (_context, input) => await Promise.reject(machineReleased.of(input.name)),
    ),
];
