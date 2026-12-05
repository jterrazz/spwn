import type { Confirms, Reads } from '../../../kernel/call/call.ts';
import { notFound } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: what an operation acts on, `host`, `image` or `machine` by its kind, by the key of the lock table it holds,
// never by what its call was handed.
export type Target = { readonly kind: string; readonly name: string };

// value: one step of an operation, by its name and where it stands (`waits`, `running`, `done`, `failed`, `skipped`);
// a step says no measure the engine keeps.
export type Step = { readonly name: string; readonly state: string };

// value: an act that lasts, as the engine registers it once its word is given (LONG-ACTIONS section 3.3, as
// JUDGEMENT-2026-12-05 section 1.4 amends it): a random id, its call, its target and label, who asked it, where it
// stands, its steps, when it started and ended, the code it failed on, and whether it can be cancelled. It never holds
// the call's answer, nor anything the call was handed. Its state is `queued`, `running`, `cancelling`, `done`,
// `failed`, `cancelled` or `interrupted`, and `by` is `owner` or `engine`.
export type Operation = {
    readonly by: string;
    readonly call: string;
    readonly cancellable: boolean;
    readonly ended?: number | undefined;
    readonly failure?: string | undefined;
    readonly id: string;
    readonly label: string;
    readonly started: number;
    readonly state: string;
    readonly steps: readonly Step[];
    readonly target: Target;
};

export const operation = wire.document('Operation', {
    by: wire.text(),
    call: wire.text(),
    cancellable: wire.bool(),
    ended: wire.sometimes(wire.number()),
    failure: wire.sometimes(wire.text()),
    id: wire.text(),
    label: wire.text(),
    started: wire.number(),
    state: wire.text(),
    steps: wire.list(wire.document('Step', { name: wire.text(), state: wire.text() })),
    target: wire.document('Target', { kind: wire.text(), name: wire.text() }),
});

// value: an id no operation of this engine holds.
export const unknownOperation = new Mode({
    code: 'operations.unknown',
    repair: 'run `spwn operations list` to see the operations this engine holds',
    type: notFound,
    when: 'no operation of this engine holds that id',
});

// value: an operation that ended, or one that cannot be cancelled once it started.
export const uncancellable = new Mode({
    code: 'operations.uncancellable',
    repair: 'wait for the operation to end, or follow it with `spwn operations follow <id>`',
    type: notFound,
    when: 'the operation has ended, or cannot be cancelled now',
});

const inputs = {} as const;
const byId = { id: { help: 'the id of the operation', how: 'argument' } } as const;

export type Operations = { readonly operations: readonly Operation[] };

export const operationsListOf: Reads<typeof inputs, Operations> = {
    answers: wire.document('Operations', { operations: wire.list(operation) }),
    errors: [],
    example: 'operations list',
    inputs,
    mark: 'reads',
    name: 'operations.list',
    summary: 'List the operations of this engine, running and ended, the most recent last.',
};

export const operationsWatchOf: Reads<typeof inputs, Operation> = {
    answers: operation,
    errors: [],
    example: 'operations watch',
    inputs,
    mark: 'reads',
    name: 'operations.watch',
    summary: 'Watch the operations of this engine: each one held first, then each change of any.',
};

export const operationsFollowOf: Reads<typeof byId, Operation> = {
    answers: operation,
    errors: [unknownOperation],
    example: 'operations follow 0f3a',
    inputs: byId,
    mark: 'reads',
    name: 'operations.follow',
    summary: 'Follow one operation: each change, until it ended.',
};

export const operationsCancelOf: Confirms<typeof byId, Operation> = {
    answers: operation,
    confirm: () => ({ consequence: 'the operation is cancelled, and what it did so far is undone where it can be' }),
    errors: [unknownOperation, uncancellable],
    example: 'operations cancel 0f3a --yes',
    inputs: byId,
    mark: 'confirm',
    name: 'operations.cancel',
    summary: 'Cancel one operation that can be cancelled.',
};
