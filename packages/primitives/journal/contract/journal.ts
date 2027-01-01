import type { InputOf, Reads } from '@spwn/core/kernel/call/call';
import { failed, refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { declare, kept as holds } from '@spwn/core/kernel/record/record';
import { wordsOf } from '@spwn/core/kernel/schema/closed';
import {
    Document,
    enumOf,
    label,
    object,
    optional,
    pattern,
    required,
    string,
    wire,
} from '@spwn/core/kernel/schema/schema';

// value: how an act ended: it did what it was asked, it was refused before it changed anything, or it failed.
export type Outcome = 'done' | 'failed' | 'refused';

export const done: Outcome = 'done';
export const refusedThen: Outcome = 'refused';
export const failedThen: Outcome = 'failed';

// value: the closed lists of the journal's wire, which a program hands to what describes its channels.
export const closed = [wordsOf('Outcome', done, refusedThen, failedThen)] as const;

// value: one act, as the journal keeps it: when it ended, on this Mac's clock in UTC, the call it was, how it ended,
// and the code of the failure it ended on, left out when it was done.
// invariant: metadata uses declared names and codes. Optional external manager output is screened and bounded
// invariant: to 16,384 UTF-16 code units per act. Any output still suspect after encoding becomes a withholding
// invariant: notice. Output follows its row through reset and pruning to 30 days and the newest 10,000 acts.
const actors = ['you', 'upkeep', 'need-fix'] as const;
const ids = ['difference', 'security', 'old-benches', 'disk', 'accounts', 'images'] as const;
export type Detail = {
    readonly actor: (typeof actors)[number];
    readonly rule?: (typeof ids)[number];
    readonly took?: number;
};

export type Line = Partial<Detail> & {
    readonly at: string;
    readonly call: string;
    readonly failure?: string;
    readonly sentence?: string;
    readonly target?: string;
    readonly part?: string;
    readonly output?: string;
    readonly outcome: Outcome;
};

// value: how long the journal keeps a line: the newest lines alone past `keeps`, and none older than `days`.
export const keeps = 10_000;
export const days = 30;

export const showInput = {
    since: {
        help: 'only the lines newer than that: a number then m, h or d, as 30m, 2h or 7d',
        how: 'flag',
    },
} as const;

export type ShowInput = InputOf<typeof showInput>;

const line = wire.document('Line', {
    actor: wire.sometimes(wire.words(...actors)),
    rule: wire.sometimes(wire.words(...ids)),
    took: wire.sometimes(wire.integer()),
    at: wire.text(),
    call: wire.text(),
    outcome: wire.words(done, refusedThen, failedThen),
    failure: wire.sometimes(wire.text()),
    sentence: wire.sometimes(wire.text()),
    target: wire.sometimes(wire.text()),
    part: wire.sometimes(wire.text()),
    output: wire.sometimes(wire.text()),
});

// value: journal.show is remotely readable, including external output. A 6 MiB reply reserves space for all
// value: matching acts in chronological order and damaged keys. Older output that does not fit is marked omitted.
export type Shown = { readonly damaged: readonly string[]; readonly lines: readonly Line[] };

export const shown = wire.document('Shown', {
    lines: wire.list(line),
    damaged: wire.list(wire.text()),
});

const keptInput = {} as const;

// value: how long a line is kept, as the journal bounds itself.
export type Kept = { readonly days: number; readonly lines: number };

const keptWire = wire.document('Kept', { lines: wire.integer(), days: wire.integer() });

export const badSince = new Mode({
    code: 'journal.bad-since',
    repair: 'give --since a duration such as 30m, 2h or 7d',
    type: refused,
    when: 'how far back is not a number followed by m, h or d',
});

export const unread = new Mode({
    code: 'journal.unread',
    repair: 'read the cause above, then ask again once Spwn is open',
    type: failed,
    when: 'the journal could not be read from the memory of the program',
});

export const show: Reads<typeof showInput, Shown> = {
    answers: shown,
    errors: [badSince, unread],
    example: 'journal show --since 2h',
    far: true,
    // value: a line kept is told by the process that keeps it, by the name of this read.
    fresh: { after: ['memory.reset'], most: 86_400 },
    inputs: showInput,
    mark: 'reads',
    name: 'journal.show',
    scope: 'never',
    summary: 'Print what the program did, one line per act, the oldest first.',
};

export const keptOf: Reads<typeof keptInput, Kept> = {
    answers: keptWire,
    errors: [],
    example: 'call journal.kept',
    inputs: keptInput,
    mark: 'reads',
    name: 'journal.kept',
    scope: 'never',
    summary: 'Say how long the journal keeps a line: how many lines, and how many days.',
};

const outcomes = enumOf(
    { says: 'it did what it was asked', value: done },
    { says: 'it was refused before it changed anything', value: refusedThen },
    { says: 'it failed', value: failedThen },
);

const instant = string(
    pattern(String.raw`^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$`, 'a time in UTC'),
);
const named = string(pattern(String.raw`^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$`, 'the name of a call'));
const coded = string(
    pattern(String.raw`^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$`, 'the code of a failure'),
);

// value: a line as the memory keeps it, judged by this description before it is written and when it is read.
const transcript = string();
export type Stored = Omit<Line, 'took'> & { readonly took?: string };

const actorType = enumOf(...actors.map((value) => ({ value, says: value })));
const ruleType = enumOf(...ids.map((value) => ({ value, says: value })));
const elapsed = string(pattern('^(0|[1-9][0-9]{0,14})$', 'a whole number of milliseconds'));
export const document = new Document<Stored>({
    address: 'packages/primitives/journal/README.md',
    kind: 'journal-line',
    root: object('a line of the journal', 'One act the program did, and how it ended.', {
        actor: optional(actorType, 'who acted', label),
        rule: optional(ruleType, 'the rule that ran', label),
        took: optional(elapsed, 'elapsed milliseconds', label),
        at: required(instant, 'when the act ended', label),
        call: required(named, 'the call it was', label),
        outcome: required(outcomes, 'how it ended', label),
        output: optional(transcript, 'screened output of package managers', label),
        sentence: optional(transcript, 'the declared failure reason', label),
        target: optional(transcript, 'the target machine name', label),
        part: optional(transcript, 'how much of its call the act did', label),
        failure: optional(coded, 'the code of the failure it ended on', label),
    }),
});

// value: the store of the journal in the memory of the program: what only happened once, so a reset never reaches it.
export const lines = declare('journal.lines', holds, document);
