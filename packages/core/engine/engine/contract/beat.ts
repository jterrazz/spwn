import type { Acts } from '../../../kernel/call/call.ts';
import { failed } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { noMachine, unreachable } from '../../host/modes.ts';

const onMachine = { machine: { help: 'the machine', how: 'argument' } } as const;

// value: one beat of the clock on a machine: every job that was run, each named after the part that gives it.
export type Beat = { readonly machine: string; readonly jobs: readonly string[] };

export const jobFailed = new Mode({
    code: 'engine.job-failed',
    repair: 'read what the job says, check that the machine is running, then wait for the next beat',
    type: failed,
    when: 'a job did not do its work on the machine; every other job was run',
});

// invariant: a beat runs every job on a machine, asks no word and answers no plan: it is an act.
export const beatOf: Acts<typeof onMachine, Beat> = {
    answers: wire.document('Beat', { machine: wire.text(), jobs: wire.list(wire.text()) }),
    errors: [jobFailed, noMachine, unreachable],
    example: 'engine beat dev',
    inputs: onMachine,
    mark: 'acts',
    name: 'engine.beat',
    scope: 'never',
    summary: 'Run once, on a machine, every job the parts of the program do on the clock.',
};
