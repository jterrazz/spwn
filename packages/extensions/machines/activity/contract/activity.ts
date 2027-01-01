import { defineConfiguration, failed, Mode, refused, wire } from '@spwn/core/extension';

// value: the history the core keeps of the samples of a machine.
export const samples = 'samples';

// value: how many samples it keeps: a day of them, at one a minute.
export const kept = 1440;

// value: the spans a reading covers, counted back from the newest sample: six minutes, an hour, a day.
export const spans: readonly string[] = ['6m', '1h', '24h'];

// value: a size in bytes: what is used of a whole.
export type Size = { readonly total: number; readonly used: number };

const size = wire.document('Size', { used: wire.integer(), total: wire.integer() });

// value: one measure of a machine at work: when it was taken; the system that answered; the share of its processors
// its load keeps busy, in percent, over a hundred for a machine with more to run than processors; its memory used; the
// disk its data is on; the bytes its disks wrote and its network received since it started. A part that was not
// read is left out, and `unread` says why; a machine that could not be read at all leaves a gap, which says why alone.
export type Sample = {
    readonly at: string;
    readonly system?: string;
    readonly cores?: number;
    readonly busy?: number;
    readonly memory?: Size;
    readonly disk?: Size;
    readonly written?: number;
    readonly received?: number;
    readonly unread?: string;
};

export const sample = wire.document('Sample', {
    at: wire.text(),
    system: wire.sometimes(wire.text()),
    cores: wire.sometimes(wire.integer()),
    busy: wire.sometimes(wire.integer()),
    memory: wire.sometimes(size),
    disk: wire.sometimes(size),
    written: wire.sometimes(wire.integer()),
    received: wire.sometimes(wire.integer()),
    unread: wire.sometimes(wire.text()),
});

// value: how fast a machine wrote to its disks and received from its network between two samples read in a row, in
// megabytes of a million bytes a second, to a tenth, at the later of the two.
export type Rate = { readonly at: string; readonly received: number; readonly written: number };

const rate = wire.document('Rate', {
    at: wire.text(),
    written: wire.number(),
    received: wire.number(),
});

// value: what a reading covers: one of the spans, six minutes when none is given.
export type Shown = { readonly span: null | string };

// value: how hard a machine works over the span: its system, how busy it was at its last sample read, at its peak and
// on average, its memory and its disk at that sample, and how fast it wrote and received then, when the sample before
// it was read too; then the samples of the span, the oldest first, gaps included, and the rates between them. With no
// sample read, there is no figure, never a zero. `overloaded` is the verdict the check of that name gives now, from the
// last three samples kept whatever the span, and `limit` the percentage it holds them to; with fewer than three, or one
// of them not read, there is no verdict, never a false. A machine that is stopped has no figure of now and no verdict:
// `stopped` says so, and its peak, its mean, its samples and its rates stay, those of when it ran.
export type Activity = {
    readonly machine: string;
    readonly span: string;
    readonly stopped?: boolean;
    readonly system?: string;
    readonly cores?: number;
    readonly now?: number;
    readonly peak?: number;
    readonly mean?: number;
    readonly memory?: Size;
    readonly disk?: Size;
    readonly written?: number;
    readonly received?: number;
    readonly samples: readonly Sample[];
    readonly rates: readonly Rate[];
    readonly overloaded?: boolean;
    readonly limit?: number;
};

export const activity = wire.document('Activity', {
    machine: wire.text(),
    span: wire.text(),
    stopped: wire.sometimes(wire.bool()),
    system: wire.sometimes(wire.text()),
    cores: wire.sometimes(wire.integer()),
    now: wire.sometimes(wire.integer()),
    peak: wire.sometimes(wire.integer()),
    mean: wire.sometimes(wire.integer()),
    memory: wire.sometimes(size),
    disk: wire.sometimes(size),
    written: wire.sometimes(wire.number()),
    received: wire.sometimes(wire.number()),
    samples: wire.list(sample),
    rates: wire.list(rate),
    overloaded: wire.sometimes(wire.bool()),
    limit: wire.sometimes(wire.number()),
});

// value: a program that weighs on a machine: the name a person knows it by, never a path nor what it was started with;
// the share of all the processors it uses, in percent; and how many processes it groups.
type Weighing = {
    readonly name: string;
    readonly processes: number;
    readonly share: number;
};

const weighing = wire.document('Weighing', {
    name: wire.text(),
    share: wire.integer(),
    processes: wire.integer(),
});

// value: why a machine is overloaded: `programs`, the one to three that explain it, the heaviest first; `unexplained`,
// when Spwn names none, with why: what overloaded it seems over, its work waits, many short programs, one with no name
// to say, or it could not be told; `not-overloaded`, when nothing was read; or `not-known`, with why, as of a machine that is stopped. `busy` is the
// figure of the last sample, `used` the share of the processors in use over the `over` seconds the programs were read
// for: three on Linux, from `at`, about the last sixty on a Mac.
export type Cause = {
    readonly machine: string;
    readonly cause: 'not-known' | 'not-overloaded' | 'programs' | 'unexplained';
    readonly at?: string;
    readonly busy?: number;
    readonly over?: number;
    readonly used?: number;
    readonly programs?: readonly Weighing[];
    readonly why?: string;
};

const caused = wire.document('Cause', {
    machine: wire.text(),
    cause: wire.words('programs', 'unexplained', 'not-overloaded', 'not-known'),
    at: wire.sometimes(wire.text()),
    busy: wire.sometimes(wire.integer()),
    over: wire.sometimes(wire.integer()),
    used: wire.sometimes(wire.integer()),
    programs: wire.sometimes(wire.list(weighing)),
    why: wire.sometimes(wire.text()),
});

// value: how the program runs this extension: its section of the configuration, set by the file of the project or by
// `SPWN_ACTIVITY_EVERY` and `SPWN_ACTIVITY_OVERLOADED`.
export const configuration = defineConfiguration({
    fields: {
        every: {
            default: '60',
            help: 'the seconds between two samples of a machine',
            json: 'every',
            kind: 'number',
        },
        overloaded: {
            default: '90',
            help: 'the percentage of its processors a machine keeps busy, three samples in a row, before it is said overloaded',
            json: 'overloaded',
            kind: 'number',
        },
    },
    summary: 'How activity is sampled on this host.',
});

export const unreadable = new Mode({
    code: 'activity.unreadable',
    repair: 'run `spwn reset --plan` to read what a reset empties, then `spwn reset`: the samples start again, and no machine is touched',
    type: failed,
    when: 'the samples kept of the machine could not be read',
});

export const unknownSpan = new Mode({
    code: 'activity.unknown-span',
    repair: 'ask one of 6m, 1h and 24h',
    type: refused,
    when: 'the span asked is none of 6m, 1h and 24h',
});

// value: what changes the samples of a machine beside time: one deleted or made again under its name, whose samples start
// empty, a beat asked by hand, and the settings that say when it is overloaded.
const after = [
    'engine.beat',
    'extensions.*',
    'machinefile.*',
    'machines.*',
    'memory.reset',
    'settings.*',
];

export const read = {
    answers: activity,
    errors: [unreadable, unknownSpan],
    example: 'activity show --on dev --span 1h',
    // value: a machine is sampled once a minute, and naming it costs a look at the machines, so no more is asked of it.
    fresh: { after, most: 60 },
    inputs: {
        span: {
            help: 'the span read back from the newest sample: 6m, 1h or 24h',
            held: 'optional',
            how: 'flag',
        },
    },
    mark: 'reads',
    name: 'activity.show',
    scope: 'never',
    summary:
        'Read how hard a machine works over a span of its samples: how busy it is, its memory, its disk and how fast it writes and receives, with the samples.',
} as const;

// invariant: it is answered on this Mac alone, never to a paired device, so it has no channel.
export const cause = {
    answers: caused,
    errors: [unreadable],
    example: 'activity cause --on dev',
    // value: the machine itself is read once per sample at most.
    fresh: { after, most: 60 },
    inputs: {},
    mark: 'reads',
    name: 'activity.cause',
    scope: 'never',
    summary:
        'Say which programs overload a machine, at most three by name, or why none is named. The machine is read only when it is overloaded, once per sample.',
} as const;
