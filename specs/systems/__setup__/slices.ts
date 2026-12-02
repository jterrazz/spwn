import { defineState } from './define.ts';
import type { Fields, Slice } from './program.ts';

const any = '*';

function record(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function members(
    example: Readonly<Record<string, unknown>>,
    given: Readonly<Record<string, unknown>>,
): boolean {
    if (any in example) {
        return Object.values(given).every((value) => like(example[any], value));
    }
    const keys = Object.keys(example);
    return (
        Object.keys(given).every((key) => keys.includes(key)) &&
        keys.every((key) => key in given && like(example[key], given[key]))
    );
}

// invariant: a value is like its example when it has its shape: the same kind of scalar, a list whose every item is
// like the example's first, a record with the example's keys alone, or any key where the example says `*`.

function like(example: unknown, given: unknown): boolean {
    if (Array.isArray(example)) {
        return (
            Array.isArray(given) &&
            (example.length === 0 || given.every((item) => like(example[0], item)))
        );
    }
    if (record(example)) {
        return record(given) && members(example, given);
    }
    return typeof example === typeof given;
}

function conforms<T>(example: T): (given: unknown) => T | undefined {
    const shaped = (given: unknown): given is T => like(example, given);
    return (given) => (shaped(given) ? given : undefined);
}

// value: a slice of the package, a view of the fields of the flat state its own programs still read, checked against
// an example of its shape.

function view<K extends keyof Fields>(
    name: string,
    fields: readonly K[],
    example: Pick<Fields, K>,
    ground: () => Pick<Fields, K>,
): Slice<Pick<Fields, K>> {
    return Object.freeze({
        ...defineState({ initial: ground, name, validate: conforms(example) }),
        fields,
    });
}

const disk = { size: 0, used: 0 };

// value: the accounts a system knows, the user a run is, and that user's home.

export const accounts = view(
    'accounts',
    ['home', 'uid', 'users'],
    { home: '', uid: 0, users: [{ home: '', name: '', shell: '', uid: 0 }] },
    () => ({ home: '', uid: 0, users: [] }),
);

// value: the moment the machine's clock says, UTC to the second.

export const clock = view('clock', ['moment'], { moment: '' }, () => ({ moment: '' }));

// value: the machine at work as its kernel reports it, and where its power comes from.

const unreported: Pick<Fields, 'hardware' | 'power'> = {
    hardware: {
        data: disk,
        kernel: '',
        load: [0, 0, 0],
        memory: { available: 0, total: 0 },
        processors: 0,
        received: 0,
        root: disk,
        written: 0,
    },
    power: { battery: false, onBattery: false, percent: 0 },
};

export const hardware = view('hardware', ['hardware', 'power'], unreported, () =>
    structuredClone(unreported),
);

// value: the TCP ports that listen, the tailnet node, and the ports it is served on.

export const network = view(
    'network',
    ['listening', 'node', 'shares'],
    {
        listening: [{ address: '', http: 0, port: 0 }],
        node: '',
        shares: { [any]: { funnel: false, plain: false, port: 0 } },
    },
    () => ({ listening: [], node: '', shares: {} }),
);

// value: the seed every random draw of the machine starts from, the same on every fresh machine.

export const random = defineState({
    initial: () => ({ seed: 1 }),
    name: 'random',
    validate: conforms({ seed: 0 }),
});

// value: the package's slices under one name, so a slice never meets another object of the package by its name.

export const slices = Object.freeze({ accounts, clock, hardware, network, random });

export const packageSlices: readonly Slice<unknown>[] = [
    accounts,
    clock,
    hardware,
    network,
    random,
];
