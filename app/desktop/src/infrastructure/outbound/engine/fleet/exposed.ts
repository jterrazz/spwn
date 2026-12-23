import type {
    Account,
    Awake,
    Network,
    Port,
    Serving,
    Shared,
    Storage,
} from '../../../../application/fleet/exposed.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { hm } from '../../../../application/fleet/said.ts';
import { boolOf, everyOf, isObject, listOf, numberOf, textOf } from './asked.ts';

// value: megabytes said in GB, to a tenth.
const gbOf = (megabytes: number): number => Math.round((megabytes / 1024) * 10) / 10;

// value: what goes with `.cache`, as extensions/storage/internal/domain/disk.ts names it.
const SHARED = 'the whole .cache';

function rebuiltOf(answer: unknown) {
    const rows = everyOf(listOf(answer, 'rebuilt'), (one) => {
        const [name, size] = [textOf(one, 'goes'), numberOf(one, 'size')];
        return name === undefined || size === undefined ? undefined : { name, size };
    });
    return (rows ?? [])
        .filter(({ size }) => size > 0)
        .toSorted((a, b) => b.size - a.size)
        .map(({ name, size }) => ({
            name,
            size: gbOf(size),
            ...(name === SHARED ? { shared: true as const } : {}),
        }));
}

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
    const goes = rebuiltOf(answer);
    const unsized = listOf(answer, 'unread');
    return {
        ...(goes.length === 0 ? {} : { rebuilt: goes }),
        ...(Array.isArray(unsized) && unsized.length > 0 ? { unsized: unsized.length } : {}),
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

function sharedOf(value: unknown): Shared | undefined {
    const [port, link] = [numberOf(value, 'port'), textOf(value, 'link')];
    const [reach, through] = [REACHES[textOf(value, 'to') ?? ''], textOf(value, 'through')];
    return port === undefined || link === undefined || reach === undefined
        ? undefined
        : { link, port, reach, ...(through === undefined ? {} : { through }) };
}

// invariant: an unknown reach makes the document unreadable. The listening program is optional, and an engine that
// invariant: says no shares has none to draw.
export function networkOf(answer: unknown): Network | undefined {
    const ports = everyOf(listOf(answer, 'listening'), portOf);
    const shares = everyOf(listOf(answer, 'shares') ?? [], sharedOf);
    return ports === undefined || shares === undefined
        ? undefined
        : { ports, ...(shares.length === 0 ? {} : { shares }), signIn: UNSERVED };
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
        : {
              id,
              name,
              said,
              signedIn: state === 'signed-in',
              ...(boolOf(value, 'terminal') === true ? { terminal: true } : {}),
              ...(state === 'unread' ? { unknown: true } : {}),
          };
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
    return `${drawing ? 'On battery' : 'Plugged in'}, ${percent}%`;
}

// value: the end of a term, whose day is said when it is not the day it was read on.
const untilOf = (end: number, at: number): string =>
    new Date(end).toDateString() === new Date(at).toDateString() ? hm(end) : `tomorrow, ${hm(end)}`;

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
        : { kept: { at: untilOf(at + left * 1000, at), kind: 'until' }, power };
}
