import type { Confirms, Reads } from '../../../kernel/call/call.ts';
import { only } from '../../../kernel/call/opened.ts';
import type { Measure, Shown } from '../../../kernel/call/progress.ts';
import { notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { declare, refillable } from '../../../kernel/record/record.ts';
import {
    bool,
    Document,
    label,
    list,
    object,
    optional,
    pattern,
    required,
    string,
    wire,
} from '../../../kernel/schema/schema.ts';

// value: what an operation acts on, `host`, `image` or `machine` by its kind, by the key of the lock table it holds,
// never by what its call was handed.
export type Target = { readonly kind: string; readonly name: string };

// value: one step of an operation, by its name and where it stands (`waits`, `running`, `done`, `failed`, `skipped`),
// its last measure when its source gave one, and what it shows a person while it waits for them: both told on the wire,
// never kept by the memory.
export type Step = {
    readonly measure?: Measure | undefined;
    readonly name: string;
    readonly shown?: Shown | undefined;
    readonly state: string;
};

// value: an act that lasts, as the engine registers it once its word is given: a random id, its call, its target and
// label, who asked it, where it stands, its steps, when it started and ended, the code it failed on and the words of
// that failure, kept so a reader after a restart still says why, whether it can be cancelled, and how much of its call
// it does (`whole`, or the names of the items it was asked alone), so its time is compared with its like. It never
// holds the call's answer, nor its input. Its state is `queued`, `running`, `cancelling`, `done`, `failed`, `cancelled`
// or `interrupted`, and `by` is `owner` or `engine`.
export type Operation = {
    readonly by: string;
    readonly call: string;
    readonly cancellable: boolean;
    readonly ended?: number | undefined;
    readonly failure?: string | undefined;
    readonly id: string;
    readonly label: string;
    readonly part?: string | undefined;
    readonly said?: string | undefined;
    readonly started: number;
    readonly state: string;
    readonly steps: readonly Step[];
    readonly target: Target;
};

const measure = wire.document('Measure', {
    kind: wire.words('percent'),
    size: wire.sometimes(wire.number()),
    value: wire.number(),
});
const shown = wire.document('Shown', {
    address: wire.text(),
    code: wire.sometimes(wire.text()),
});
const step = wire.document('Step', {
    measure: wire.sometimes(measure),
    name: wire.text(),
    shown: wire.sometimes(shown),
    state: wire.text(),
});
const target = wire.document('Target', { kind: wire.text(), name: wire.text() });

export const operation = wire.document('Operation', {
    by: wire.text(),
    call: wire.text(),
    cancellable: wire.bool(),
    ended: wire.sometimes(wire.number()),
    failure: wire.sometimes(wire.text()),
    id: wire.text(),
    label: wire.text(),
    part: wire.sometimes(wire.text()),
    said: wire.sometimes(wire.text()),
    started: wire.number(),
    state: wire.text(),
    steps: wire.list(step),
    target,
});

// value: an operation as the memory keeps it: its moments written as the milliseconds since 1970 in decimal, the
// memory's documents holding no number.
export type Stored = Omit<Operation, 'ended' | 'started'> & {
    readonly ended?: string;
    readonly started: string;
};

const text = string();
const flag = bool();
const moment = string(pattern(String.raw`^\d+$`, 'the milliseconds since 1970'));
const named = required(text, 'its name', label);
const standing = required(text, 'where it stands', label);
const stepKept = object('a step', 'One step of the operation.', { name: named, state: standing });
const steps = list(stepKept);
const targetKept = object('its target', 'What it acts on, by the key of the lock table it holds.', {
    kind: required(text, 'host, image or machine', label),
    name: named,
});

// value: an operation as the memory keeps it, judged by this description before it is written and when it is read.
export const storedOperation = new Document<Stored>({
    address: 'packages/core/engine/engine/README.md',
    kind: 'operation',
    root: object(
        'an operation',
        'An act that lasts, as the engine keeps it: never its answer, nor its input.',
        {
            by: required(text, 'who asked it: owner or engine', label),
            call: required(text, 'the call it is', label),
            cancellable: required(flag, 'whether it can be cancelled', label),
            ended: optional(moment, 'when it ended', label),
            failure: optional(text, 'the code of the failure it ended on', label),
            id: required(text, 'its random id', label),
            label: required(text, 'what it is called in the window', label),
            part: optional(text, 'how much of its call it does', label),
            said: optional(
                text,
                'the words of the failure it ended on, what it is about after them',
                label,
            ),
            started: required(moment, 'when it was asked', label),
            state: standing,
            steps: required(steps, 'its steps', label),
            target: required(targetKept, 'what it acts on', label),
        },
    ),
});

// value: the memory's store of the operations, one row per operation by its id, which a reset empties: the engine
// fills it again as acts last.
export const operationsStore = declare('engine.operations', refillable, storedOperation);

export function isOperation(one: unknown): one is Operation {
    return typeof one === 'object' && one !== null && 'id' in one && 'steps' in one;
}

// value: an operation as a machine reads it: no words of a failure, no address and no measure, and each step by its
// number, since its name may hold a path of this Mac.
export function seenOperation(one: Operation): Operation {
    return {
        ...only(one, ['by', 'call', 'cancellable', 'ended', 'failure', 'id', 'label']),
        ...only(one, ['part', 'started', 'state', 'target']),
        steps: one.steps.map(({ state }, at) => ({ name: `step ${at + 1}`, state })),
    };
}

// value: an operation as the memory may keep it: its steps by their name and state alone, no measure and nothing shown.
export function unmeasured(one: Operation): Operation {
    return { ...one, steps: one.steps.map((each) => ({ name: each.name, state: each.state })) };
}

export function stored(one: Operation): Stored {
    const { ended, started, ...rest } = one;
    return {
        ...rest,
        started: String(started),
        ...(ended === undefined ? {} : { ended: String(ended) }),
    };
}

// invariant: an operation is read back field by field, so nothing the memory keeps beside them, its `kind` among them,
// reaches an answer.
export function readBack(one: Stored): Operation {
    return {
        by: one.by,
        call: one.call,
        cancellable: one.cancellable,
        id: one.id,
        label: one.label,
        started: Number(one.started),
        state: one.state,
        steps: one.steps.map((each) => ({ name: each.name, state: each.state })),
        target: { kind: one.target.kind, name: one.target.name },
        ...(one.ended === undefined ? {} : { ended: Number(one.ended) }),
        ...(one.failure === undefined ? {} : { failure: one.failure }),
        ...(one.part === undefined ? {} : { part: one.part }),
        ...(one.said === undefined ? {} : { said: one.said }),
    };
}

// value: an id no operation of this engine holds.
export const unknownOperation = new Mode({
    code: 'engine.no-operation',
    repair: 'read the operations again: this one is no longer held, or was never one of this engine',
    type: notFound,
    when: 'no operation of this engine holds that id',
});

// value: an operation that ended, or one that cannot be cancelled once it started.
export const uncancellable = new Mode({
    code: 'engine.uncancellable',
    repair: 'nothing to do if it ended; if it still runs, wait for it to end',
    type: notFound,
    when: 'the operation has ended, or cannot be cancelled now',
});

// value: an operation cancelled before its work ran, while it waited for its keys.
export const cancelledOperation = new Mode({
    code: 'engine.cancelled-queued',
    repair: 'ask the act again when you want it',
    type: refused,
    when: 'the operation was cancelled before it ran, so it did nothing',
});

// value: an operation cancelled once its work ran, which took back what it had begun.
export const cancelledRunning = new Mode({
    code: 'engine.cancelled',
    repair: 'ask the act again when you want it',
    type: refused,
    when: 'the operation was cancelled while it ran, and what it had begun was taken back',
});

// value: an operation cancelled once its work ran, whose work does not say what stays of it.
export const cancelledMidway = new Mode({
    code: 'engine.cancelled-running',
    repair: 'ask the act again when you want it: what it had already done may have stayed',
    type: refused,
    when: 'the operation was cancelled while it ran',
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
    scope: {
        needs: 'machines:use',
        tells: ({ operations }) => ({ operations: operations.map(seenOperation) }),
    },
    summary: 'List the operations of this engine, running and ended, the most recent last.',
};

export const operationsWatchOf: Reads<typeof inputs, Operation> = {
    answers: operation,
    errors: [],
    example: 'operations watch',
    inputs,
    mark: 'reads',
    name: 'operations.watch',
    scope: { needs: 'machines:use', tells: seenOperation },
    summary: 'Watch the operations of this engine: each one held first, then each change of any.',
};

export const operationsFollowOf: Reads<typeof byId, Operation> = {
    answers: operation,
    errors: [unknownOperation],
    example: 'operations follow 0f3a',
    inputs: byId,
    mark: 'reads',
    name: 'operations.follow',
    scope: { needs: 'machines:use', tells: seenOperation },
    summary: 'Follow one operation: each change, until it ended.',
};

export const operationsCancelOf: Confirms<typeof byId, Operation> = {
    answers: operation,
    confirm: () => ({
        consequence: 'the operation is cancelled, and what it did so far is undone where it can be',
    }),
    errors: [unknownOperation, uncancellable],
    example: 'operations cancel 0f3a --yes',
    inputs: byId,
    mark: 'confirm',
    name: 'operations.cancel',
    scope: { needs: 'machines:use', tells: seenOperation },
    summary: 'Cancel one operation that can be cancelled.',
};
