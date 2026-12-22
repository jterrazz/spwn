import type {
    Account,
    Awake,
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

// invariant: an unknown reach makes the document unreadable. The listening program is optional.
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

// value: one minute of load as a share of capacity, or memory used in GB. Missing samples stay gaps.
function measureOf(sample: unknown, metric: Metric): number | undefined {
    if (textOf(sample, 'unread') !== undefined) {
        return undefined;
    }
    if (metric === 'cpu') {
        return numberOf(sample, 'busy');
    }
    const used = numberOf(listOf(sample, 'memory'), 'used');
    return used === undefined ? undefined : used / BYTES;
}

// value: the third consecutive sample above capacity and each subsequent one in the run.
// invariant: peaks from different buckets cannot establish a run. A missing reading breaks it.
function sustained(values: readonly (number | undefined)[], known: boolean) {
    let run = 0;
    return values.map((value) => {
        run = known && value !== undefined && value > 100 ? run + 1 : 0;
        return run >= 3;
    });
}

function bucketed(values: readonly (number | undefined)[], warnings: readonly boolean[]) {
    const count = Math.min(BARS, values.length);
    const bars: number[] = [];
    const gaps: number[] = [];
    const high: number[] = [];
    const first = values.find((value) => value !== undefined);
    if (first === undefined) {
        return { bars };
    }
    for (let i = 0; i < count; i += 1) {
        const start = Math.floor((i * values.length) / count);
        const end = Math.floor(((i + 1) * values.length) / count);
        const bucket = values.slice(start, end).filter((value) => value !== undefined);
        if (!bucket.length) {
            gaps.push(i);
        }
        if (warnings.slice(start, end).some(Boolean)) {
            high.push(i);
        }
        bars.push(bucket.length ? Math.max(...bucket) : (bars.at(-1) ?? first));
    }
    return { bars, ...(gaps.length ? { gaps } : {}), ...(high.length ? { high } : {}) };
}

function coresOf(answer: unknown, samples: readonly unknown[]) {
    const count = numberOf(answer, 'cores') ?? numberOf(samples.at(-1), 'cores');
    return count !== undefined && count > 0 && Number.isSafeInteger(count) ? { cores: count } : {};
}
function volumeOf(answer: unknown, samples: readonly unknown[]) {
    const last: unknown = samples.at(-1);
    if (last === undefined || textOf(last, 'unread') !== undefined) {
        return {};
    }
    const volume =
        listOf(last, 'disk') ??
        (numberOf(last, 'busy') === undefined ? undefined : listOf(answer, 'disk'));
    const size = numberOf(volume, 'total');
    const used = numberOf(volume, 'used');
    return size !== undefined && size > 0 && used !== undefined && used >= 0 && used <= size
        ? { disk: { total: size / BYTES, free: (size - used) / BYTES } }
        : {};
}
// value: the shortest of the last three waits between samples, so one sleep of the machine is not read as the interval.
function spacingOf(samples: readonly unknown[]) {
    const dates = samples.slice(-4).map((one) => Date.parse(textOf(one, 'at') ?? ''));
    const waits = dates.slice(1).map((at, before) => at - (dates[before] ?? Number.NaN));
    const known = waits.filter((wait) => wait > 0);
    return known.length ? { every: Math.min(...known) } : {};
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
    const raw = samples.map((one: unknown) => measureOf(one, metric));
    const warnings = sustained(raw, metric === 'cpu' && cores.cores !== undefined);
    const last: unknown = samples.at(-1);
    const time = Date.parse(textOf(last, 'at') ?? '');
    const total = numberOf(listOf(last, 'memory'), 'total');
    const scale = samples
        .map((one: unknown) => numberOf(listOf(one, 'memory'), 'total'))
        .findLast((size) => size !== undefined && size > 0);
    const max = metric === 'cpu' ? 300 : (scale ?? 0) / BYTES;
    const value =
        metric === 'memory' && (total === undefined || total <= 0) ? undefined : raw.at(-1);
    const sample = {
        at: Number.isFinite(time) ? time : undefined,
        value,
        ...(warnings.at(-1) === true ? { high: true } : {}),
    };
    return {
        ...cores,
        ...disk,
        ...spacingOf(samples),
        ...bucketed(raw, warnings),
        max,
        sample,
    };
}
