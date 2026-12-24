import type { Fields } from './program.ts';
import { stateOf } from './state.ts';
import type { State } from './state.ts';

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

// value: a state of the package, a view of the fields of the flat state its own programs still read, checked against
// an example of its shape.

function view<K extends keyof Fields>(
    named: { readonly description: string; readonly name: string },
    fields: readonly K[],
    example: Pick<Fields, K>,
    ground: () => Pick<Fields, K>,
): State<Pick<Fields, K>> {
    return stateOf({ ...named, initial: ground, validate: conforms(example) }, fields);
}

const disk = { size: 0, used: 0 };

export const accounts = view(
    {
        description: "The accounts a system knows, the user a run is, and that user's home.",
        name: 'accounts',
    },
    ['home', 'uid', 'users'],
    { home: '', uid: 0, users: [{ home: '', name: '', shell: '', uid: 0 }] },
    () => ({ home: '', uid: 0, users: [] }),
);

export const clock = view(
    { description: "The moment the machine's clock says, UTC to the second.", name: 'clock' },
    ['moment'],
    { moment: '' },
    () => ({ moment: '' }),
);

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

export const hardware = view(
    {
        description:
            'The machine at work as its kernel reports it, and where its power comes from.',
        name: 'hardware',
    },
    ['hardware', 'power'],
    unreported,
    () => structuredClone(unreported),
);

export const network = view(
    {
        description: 'The TCP ports that listen, the tailnet node, and the ports it is served on.',
        name: 'network',
    },
    ['listening', 'node', 'shares'],
    {
        listening: [{ address: '', http: 0, port: 0 }],
        node: '',
        shares: { [any]: { funnel: false, plain: false, port: 0 } },
    },
    () => ({ listening: [], node: '', shares: {} }),
);

export const random = stateOf({
    description:
        'The seed every random draw of the machine starts from, the same on every fresh machine.',
    initial: () => ({ seed: 1 }),
    name: 'random',
    validate: conforms({ seed: 0 }),
});

const volume = { device: '', free: 0 };

export const volumes = stateOf({
    description:
        'The devices the disks are on and what each volume has left, in bytes, 0 for the size less what is used: the root, and the data volume of a Mac, which share one container.',
    initial: () => ({
        data: { device: '/dev/disk3s5', free: 0 },
        root: { device: '/dev/root', free: 0 },
    }),
    name: 'volumes',
    validate: conforms({ data: volume, root: volume }),
});

export const session = stateOf({
    description:
        'Whether a user is logged in at the machine itself, which gives its user a graphical domain of its job manager: false for a session that came in over ssh.',
    initial: () => ({ gui: true }),
    name: 'session',
    validate: conforms({ gui: true }),
});

export const services = view(
    {
        description:
            "The machine's services: launchd's jobs by their label, and systemd's units, each active or not and enabled or not.",
        name: 'services',
    },
    ['jobs', 'services'],
    {
        jobs: { [any]: { exit: 0, pid: 0 } },
        services: { [any]: { activity: 'active', startup: 'enabled' } },
    },
    () => ({ jobs: {}, services: {} }),
);

// value: what each state of the package holds, by the name a proof types it with.

export type Accounts = Pick<Fields, 'home' | 'uid' | 'users'>;
export type Clock = Pick<Fields, 'moment'>;
export type Hardware = Pick<Fields, 'hardware' | 'power'>;
export type Network = Pick<Fields, 'listening' | 'node' | 'shares'>;
export interface Random {
    readonly seed: number;
}
export type Services = Pick<Fields, 'jobs' | 'services'>;
export interface Session {
    readonly gui: boolean;
}
export interface Volumes {
    readonly data: { readonly device: string; readonly free: number };
    readonly root: { readonly device: string; readonly free: number };
}

// value: the package's states under one name, so a state never meets another object of the package by its name.

export const states = Object.freeze({
    accounts,
    clock,
    hardware,
    network,
    random,
    services,
    session,
    volumes,
});

export const packageStates: readonly State<unknown>[] = [
    accounts,
    clock,
    hardware,
    network,
    random,
    services,
    session,
    volumes,
];
