import type {
    Account,
    Awake,
    BackgroundJob,
    Network,
    Port,
    Serving,
    Storage,
} from '../../../../application/fleet/exposed.ts';
import type { Metric, Series } from '../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { hm, NB } from '../../../../application/fleet/said.ts';
import { everyOf, isObject, textOf } from './asked.ts';

const numberOf = (value: unknown, key: string): number | undefined => {
    const held = isObject(value) ? value[key] : undefined;
    return typeof held === 'number' && Number.isFinite(held) ? held : undefined;
};

const boolOf = (value: unknown, key: string): boolean | undefined => {
    const held = isObject(value) ? value[key] : undefined;
    return typeof held === 'boolean' ? held : undefined;
};

const listOf = (value: unknown, key: string): unknown => (isObject(value) ? value[key] : undefined);

// value: megabytes said in GB, to a tenth.
const gbOf = (megabytes: number): number => Math.round((megabytes / 1024) * 10) / 10;

// value: what a disk holds as storage.show answers it (extensions/storage/contract/storage.ts, `usage`), megabytes
// value: said in GB: what its tools rebuild as its caches, everything else it holds, and what is free. The images a
// value: device keeps are not placed in its disk: the contract does not say they are part of `used`.
export function storageOf(answer: unknown): Storage | undefined {
    const [used, free] = [numberOf(answer, 'used'), numberOf(answer, 'free')];
    const rebuilt = everyOf(listOf(answer, 'rebuilt'), (one) => numberOf(one, 'size'));
    if (used === undefined || free === undefined || rebuilt === undefined) {
        return undefined;
    }
    const caches = Math.min(
        used,
        rebuilt.reduce((sum, size) => sum + size, 0),
    );
    return {
        free: gbOf(free),
        parts: caches > 0 ? [{ name: 'Caches', size: gbOf(caches) }] : [],
        rest: { name: caches > 0 ? 'Everything else' : 'Used', size: gbOf(used - caches) },
        total: gbOf(used + free),
    };
}

// value: who reaches a port, in the window's words, by the word ports.list says (extensions/ports/contract/ports.ts,
// value: `audience` and `needsYou`).
const REACHES: Readonly<Record<string, string>> = {
    local: 'this machine only',
    'needs-you': 'needs you',
    private: 'the tailnet',
    public: 'the internet',
};

function portOf(value: unknown): Port | undefined {
    const [port, reach] = [numberOf(value, 'port'), REACHES[textOf(value, 'reach') ?? '']];
    return port === undefined || reach === undefined
        ? undefined
        : { port, program: textOf(value, 'program') ?? UNSERVED, reach, what: UNSERVED };
}

// invariant: a reach the window has no word for makes the document unreadable, never a guess; the program that holds
// invariant: a port, what it is, and how one signs in are served by no call.
export function networkOf(answer: unknown): Network | undefined {
    const ports = everyOf(listOf(answer, 'listening'), portOf);
    return ports === undefined ? undefined : { ports, signIn: UNSERVED };
}

// value: the sentence of a sign-in, by the state accounts.list says (extensions/accounts/internal/domain/signin.ts).
function signedOf(state: string, who: string): string | undefined {
    if (state === 'signed-in') {
        return who === '' ? 'Signed in' : `Signed in as ${who}`;
    }
    return {
        expired: 'Its sign-in expired',
        'signed-out': 'Signed out',
        unread: 'Could not be read',
    }[state];
}

export function jobsOf(answer: unknown): readonly BackgroundJob[] | undefined {
    const visible = everyOf(listOf(answer, 'automations'), (one) => {
        const name = textOf(one, 'label');
        const group = textOf(one, 'group');
        const run = textOf(one, 'run');
        if (name === undefined || group === undefined || run === undefined) {
            return;
        }
        return {
            name,
            state:
                group === 'failing'
                    ? 'Last run failed'
                    : group === 'orphan'
                      ? 'Program missing'
                      : run,
        };
    });
    const folded = everyOf(listOf(answer, 'folded'), (one) => {
        const name = textOf(one, 'group');
        const count = numberOf(one, 'jobs');
        return name !== undefined && count !== undefined
            ? { name, state: String(count) }
            : undefined;
    });
    return visible && folded ? [...visible, ...folded] : undefined;
}

function accountOf(value: unknown): Account | undefined {
    const [id, name, state, who] = ['provider', 'label', 'state', 'who'].map((key) =>
        textOf(value, key),
    );
    const said = state === undefined ? undefined : signedOf(state, who ?? '');
    return id === undefined || name === undefined || said === undefined
        ? undefined
        : { id, name, said, signedIn: state === 'signed-in' };
}

// value: the sign-ins of a machine as accounts.list answers them (extensions/accounts/contract/signins.ts, `signIns`).
export function accountsOf(answer: unknown): readonly Account[] | undefined {
    return everyOf(listOf(answer, 'signins'), accountOf);
}

// value: what a server's check answered, in a sentence, by the word servers.list says
// value: (extensions/servers/contract/servers.ts).
const HEALTH: Readonly<Record<string, string>> = {
    answers: 'its check answers',
    silent: 'its check is silent',
    unreached: 'it does not answer',
    unset: 'no check is set',
};

// invariant: servers.list answers the machine it is asked of when it is a server, and nothing else: an empty list is
// invariant: a machine that is no server. Its uptime and how long it takes to answer are kept by no call, and its
// invariant: check was asked when the call was.
export function servingOf(answer: unknown, at: number): Serving | undefined {
    const rows = everyOf(listOf(answer, 'servers'), (one) => {
        const health = HEALTH[textOf(one, 'health') ?? ''];
        return health === undefined || boolOf(one, 'server') !== true ? undefined : health;
    });
    if (rows === undefined) {
        return undefined;
    }
    const [health] = rows;
    return {
        answersIn: UNSERVED,
        checked: at,
        health: health ?? HEALTH.unset ?? '',
        server: health !== undefined,
        uptime: UNSERVED,
    };
}

function powerOf(answer: unknown): string | undefined {
    const [battery, drawing] = [boolOf(answer, 'battery'), boolOf(answer, 'on-battery')];
    const percent = numberOf(answer, 'percent');
    if (battery === undefined || drawing === undefined || percent === undefined) {
        return undefined;
    }
    if (!battery) {
        return 'Plugged in';
    }
    return `${drawing ? 'On battery' : 'Plugged in'}, ${percent}${NB}%`;
}

// value: a device's keep-awake as awake.show answers it (extensions/awake/contract/awake.ts, `Awake`): kept until
// value: what is left of its term from the instant it was read, or free to sleep; and how it is powered.
export function awakeOf(answer: unknown, at: number): Awake | undefined {
    const power = powerOf(answer);
    const kept = isObject(answer) ? answer.kept : undefined;
    if (power === undefined) {
        return undefined;
    }
    if (kept === undefined || kept === null) {
        return { kept: { kind: 'may-sleep' }, power };
    }
    const left = numberOf(kept, 'left');
    return left === undefined
        ? undefined
        : { kept: { at: hm(at + left * 1000), kind: 'until' }, power };
}

// value: the bars a series is drawn in at most.
const BARS = 60;

const BYTES = 1024 ** 3;

// value: one sample's measure of a metric: how busy its processors are in percent, or its memory used in GB; none for
// value: a sample that could not be read.
function measureOf(sample: unknown, metric: Metric): number | undefined {
    if (metric === 'cpu') {
        return numberOf(sample, 'busy');
    }
    const used = numberOf(listOf(sample, 'memory'), 'used');
    return used === undefined ? undefined : used / BYTES;
}

// value: the samples told in at most `BARS` bars, each the peak of its samples, none when none of them was read.
function bucketed(measures: readonly (number | undefined)[]): readonly (number | undefined)[] {
    if (measures.length <= BARS) {
        return measures;
    }
    return Array.from({ length: BARS }, (_, bar) => {
        const read = measures
            .slice(
                Math.floor((bar * measures.length) / BARS),
                Math.floor(((bar + 1) * measures.length) / BARS),
            )
            .filter((one): one is number => one !== undefined);
        return read.length === 0 ? undefined : Math.max(...read);
    });
}

function coresOf(answer: unknown, samples: readonly unknown[]) {
    const count = numberOf(answer, 'cores') ?? numberOf(samples.at(-1), 'cores');
    return count !== undefined && count > 0 && Number.isSafeInteger(count) ? { cores: count } : {};
}
function volumeOf(answer: unknown, samples: readonly unknown[]) {
    const volume = listOf(answer, 'disk') ?? listOf(samples.at(-1), 'disk');
    const size = numberOf(volume, 'total');
    const used = numberOf(volume, 'used');
    return size !== undefined && size > 0 && used !== undefined && used >= 0 && used <= size
        ? { disk: { total: size / BYTES, free: (size - used) / BYTES } }
        : {};
}
// invariant: a usage series as activity.show answers it (extensions/activity/contract/activity.ts, `Activity`): one
// invariant: bar per sample of the span, the oldest first, a day of them told in sixty. A sample that could not be read
// invariant: is a gap, named, whose bar holds the measure nearest before it, never a zero. The scale of the processors
// invariant: stays at three times capacity across spans. The memory scale is its total.
export function seriesOf(answer: unknown, metric: Metric): Series | undefined {
    const samples = listOf(answer, 'samples');
    if (!Array.isArray(samples)) {
        return undefined;
    }
    const cores = coresOf(answer, samples);
    const disk = volumeOf(answer, samples);
    const measures = bucketed(samples.map((one: unknown) => measureOf(one, metric)));
    const first = measures.find((one) => one !== undefined);
    if (first === undefined) {
        return { ...cores, ...disk, bars: [], max: metric === 'cpu' ? 300 : 0 };
    }
    const bars: number[] = [];
    const gaps: number[] = [];
    for (const [at, measure] of measures.entries()) {
        if (measure === undefined) {
            gaps.push(at);
        }
        bars.push(measure ?? bars.at(-1) ?? first);
    }
    const totals = samples
        .map((one: unknown) => numberOf(listOf(one, 'memory'), 'total'))
        .filter((one): one is number => one !== undefined);
    const max = metric === 'cpu' ? 300 : (totals.at(-1) ?? 0) / BYTES;
    return { ...cores, ...disk, bars, ...(gaps.length === 0 ? {} : { gaps }), max };
}
