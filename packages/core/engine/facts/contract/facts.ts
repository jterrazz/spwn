import type { Reads } from '../../../kernel/call/call.ts';
import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: a fact as a watch tells it: its key, its revision, when the read that found it began, in milliseconds since
// 1970, whether an act may have changed it since, so that it is read again, and what the read answered, or how it failed.
export type Told = {
    readonly answer?: unknown;
    readonly at: number;
    readonly failure?: unknown;
    readonly key: string;
    readonly rev: number;
    readonly stale: boolean;
};

// value: one message of a watch. The first one names the key of each fact asked for, in the order they were asked, and
// says whether what the reader held before is of another run of the engine, or never told by this one, and is dropped
// whole.
export type Change = {
    readonly epoch: string;
    readonly facts: readonly Told[];
    readonly gone: readonly string[];
    readonly keys?: readonly string[];
    readonly whole: boolean;
};

const told = wire.document('Fact', {
    answer: wire.sometimes(wire.any()),
    at: wire.integer(),
    failure: wire.sometimes(wire.any()),
    key: wire.text(),
    rev: wire.integer(),
    stale: wire.bool(),
});

const keys = wire.list(wire.text());

const change = wire.document('Change', {
    epoch: wire.text(),
    facts: wire.list(told),
    gone: keys,
    keys: wire.sometimes(keys),
    whole: wire.bool(),
});

export const notKept = new Mode({
    code: 'facts.not-kept',
    repair: 'ask for a read Spwn keeps, with the input that read takes, such as `{"call":"machines.list"}`',
    type: refused,
    when: 'what is asked for is not a read Spwn keeps',
});

const watchInputs = {
    epoch: {
        help: 'the run of the engine the revisions below were told by',
        how: 'flag',
    },
    want: {
        help: 'a fact to follow, as JSON: the read, its input, and the revision already held',
        held: 'list',
        how: 'flag',
    },
} as const;

export const watch: Reads<typeof watchInputs, Change> = {
    answers: change,
    errors: [notKept],
    example: 'facts watch --want \'{"call":"machines.list"}\'',
    inputs: watchInputs,
    mark: 'reads',
    name: 'facts.watch',
    scope: 'never',
    summary: 'Follow what Spwn knows, and be told each fact that changes.',
};
