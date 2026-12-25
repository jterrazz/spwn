import type {
    Account,
    Awake,
    FetchedLeft,
    Network,
    Owed,
    Port,
    Shared,
    Storage,
    Unsized,
} from '../../../../application/fleet/exposed.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { hm } from '../../../../application/fleet/said.ts';
import { boolOf, everyOf, isObject, listOf, numberOf, textOf } from './asked.ts';
import { openedOf } from './open.ts';
import { gbOf } from './sized.ts';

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

// value: the folders with no size: the machine could not read one, or it took too long to size.
function unsizedOf(answer: unknown): readonly Unsized[] {
    const rows = listOf(answer, 'unread');
    return (Array.isArray(rows) ? rows : []).map((one: unknown) => ({
        name: textOf(one, 'folder') ?? 'A folder',
        ...(textOf(one, 'why') === 'too-slow' ? { slow: true as const } : {}),
    }));
}

// value: the images fetched for machines that no image uses any more, by where they came from, with no digest.
function fetchedOf(answer: unknown): readonly FetchedLeft[] {
    const rows = listOf(answer, 'left');
    return (Array.isArray(rows) ? rows : []).map((one: unknown) => {
        const [source = '', size] = [textOf(one, 'source'), numberOf(one, 'size')];
        const kept = textOf(one, 'stays');
        return {
            name: source.split('@')[0] ?? source,
            ...(kept === undefined ? {} : { kept }),
            ...(size === undefined ? {} : { size: gbOf(size) }),
        };
    });
}

function fetchesOf(answer: unknown): Pick<Storage, 'fetches'> {
    const read = isObject(answer) ? answer.fetched : undefined;
    const [size, frees] = [numberOf(read, 'size'), numberOf(read, 'frees')];
    const unsized = numberOf(read, 'unsized');
    if (size === undefined || (size === 0 && unsized === undefined)) {
        return {};
    }
    return {
        fetches: {
            size: gbOf(size),
            ...(frees === undefined ? {} : { frees: gbOf(frees) }),
            ...(unsized === undefined ? {} : { unsized }),
        },
    };
}

// value: what a disk holds as storage.show answers it (extensions/storage/contract/storage.ts, `usage`), megabytes
// value: said in GB: what its tools rebuild as its caches, everything else it holds, and what is free. Its
// value: `images` adds a folder of the host to those fetched, so it is not read: `images.list` says the size of each,
// value: `fetched` what those fetched take, and the volume tells whether `used` holds them.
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
    const unsized = unsizedOf(answer);
    const volume = textOf(answer, 'volume');
    const fetched = fetchedOf(answer);
    return {
        ...(fetched.length === 0 ? {} : { fetched }),
        ...fetchesOf(answer),
        ...(goes.length === 0 ? {} : { rebuilt: goes }),
        ...(unsized.length === 0 ? {} : { unsized }),
        free: gbOf(free),
        parts: caches > 0 ? [{ name: 'Caches', size: gbOf(caches) }] : [],
        rest: { name: caches > 0 ? 'Everything else' : 'Used', size: gbOf(used - caches) },
        total: gbOf(used + free),
        ...(volume === undefined ? {} : { volume }),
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

// invariant: an entry Spwn is still taking back is open until it is gone, so it is read like a share.
function owedOf(value: unknown): Owed | undefined {
    const [port, reach] = [numberOf(value, 'port'), REACHES[textOf(value, 'to') ?? '']];
    const through = textOf(value, 'through');
    return port === undefined || reach === undefined
        ? undefined
        : { port, reach, ...(through === undefined ? {} : { through }) };
}

// invariant: a declared port is never among those that listen, so it is read on its own, and one that cannot be read
// invariant: makes the document unreadable: no open port is left out in silence.
// invariant: an unknown reach makes the document unreadable. The listening program is optional, and an engine that
// invariant: says no shares, or nothing owed, has none to draw.
export function networkOf(answer: unknown): Network | undefined {
    const ports = everyOf(listOf(answer, 'listening'), portOf);
    const shares = everyOf(listOf(answer, 'shares') ?? [], sharedOf);
    const open = everyOf(listOf(answer, 'declared') ?? [], openedOf);
    const owed = everyOf(listOf(answer, 'owed') ?? [], owedOf);
    return ports === undefined || shares === undefined || open === undefined || owed === undefined
        ? undefined
        : {
              ...(open.length === 0 ? {} : { open }),
              ...(owed.length === 0 ? {} : { owed }),
              ports,
              ...(shares.length === 0 ? {} : { shares }),
              signIn: UNSERVED,
          };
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
