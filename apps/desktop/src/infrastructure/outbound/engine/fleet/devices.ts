import type { Device } from '../../../../application/fleet/model.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { reused } from '../../../../application/fleet/same.ts';
import type { Store } from '../store.ts';
import { shared } from '../visible.ts';
import type { Link } from '../watched.ts';
import { everyOf, isObject, textOf } from './asked.ts';
import { colouring } from './coloured.ts';
import { detailsOf } from './details.ts';
import type { Doing } from './doing.ts';
import { devicesOf, peersIn } from './drawn.ts';
import type { Beside, Rows } from './drawn.ts';
import { filesFollowed } from './followed.ts';
import { fleetOf } from './listed.ts';
import type { Listed, Shown } from './listed.ts';
import type { Seen } from './placed.ts';
import type { Reaching } from './reached.ts';

type Stop = () => void;

const LIST = 'devices.list';
const namesOf = (list: unknown) => everyOf(list, (row) => textOf(row, 'name'));

function peersRead(answer: unknown): Rows | undefined {
    if (!isObject(answer)) {
        return undefined;
    }
    const { devices, linked = [] } = answer;
    const rows = [namesOf(devices), namesOf(linked)];
    return rows.every((one) => one !== undefined) ? rows : undefined;
}

type Devices = Read<readonly Device[]>;
type Fresh = Extract<Read<readonly Listed[]>, { kind: 'read' }>;

// invariant: until the list is read again, the last devices are kept with their date, those of a list before it among
// invariant: them, so the page stays mounted. The other devices are replaced as soon as their own list answers.
function keptOf(last: Devices, state: Pending, remote: Rows | undefined, { met }: Beside): Devices {
    if (last.kind !== 'read') {
        return state;
    }
    const value = remote
        ? [...last.value.filter((one) => one.local), ...peersIn(remote, met)]
        : last.value;
    return { ...last, value, kept: true, refresh: state };
}

// value: whether the machines were read since the last act, or the read that would have said so failed.
const isSettled = (read: Read<unknown>): boolean =>
    read.kind === 'read' ? !read.kept || read.refresh?.kind === 'unread' : read.kind === 'unread';

type Drawn = {
    fleet?: Fresh | undefined;
    // value: what became of the list of the other devices since the last act or reveal.
    peers: 'asked' | 'failed' | 'read';
    remote?: Rows | undefined;
    state: Pending;
};

// value: what asks on its own beside the watch and waits for a person to try it again, by its question.
function owedOf() {
    const pending = new Map<string, Pending>();
    return {
        first: () => pending.values().next().value,
        set: (key: string, read?: Pending) => {
            if (read?.retry) {
                pending.set(key, read);
            } else {
                pending.delete(key);
            }
        },
    };
}

const LISTED = { acted: true, call: 'machines.list', read: fleetOf, what: 'machines' } as const;
const PEERS = { acted: true, call: LIST, read: peersRead, what: 'devices' } as const;

function stopped(stops: readonly Stop[]): void {
    for (const stop of stops) {
        stop();
    }
}

// value: what became of the list of the other devices: its rows, those of before while it is read again, or that it could
// value: not be read, which drops them. An engine that is gone is said once, by its machines, and drops none.
function peersMet(now: Drawn, read: Read<Rows>): Pending | undefined {
    const state = read.kind === 'read' ? read.refresh : read;
    if (read.kind === 'read' && !read.kept) {
        now.peers = 'read';
        now.remote = read.value;
    } else if (state?.kind !== 'unread') {
        now.peers = 'asked';
        now.remote = read.kind === 'read' ? read.value : now.remote;
    } else if (now.fleet?.refresh?.kind === 'unread') {
        now.peers = 'asked';
        return undefined;
    } else {
        now.peers = 'failed';
        now.remote = undefined;
    }
    return state;
}

// invariant: the machines own the local rows. The other devices, the files and each detail can fail and recover alone.
function devicesFollowed(
    { link, store }: Reading,
    { doing, reaching }: Around,
    draw: (now: Drawn, details: Details) => void,
): Stop {
    const now: Drawn = { peers: 'asked', state: { kind: 'waiting' } };
    const owed = owedOf();
    let files: Beside['files'] = new Map();
    const details = detailsOf(link, status);
    function tell() {
        draw(now, {
            files,
            met: reaching.met,
            refresh: owed.first(),
            shown: details.shown,
        });
    }
    function retell(isDrawn = (now.fleet ?? now.remote) !== undefined) {
        if (isDrawn) {
            tell();
        }
    }
    function status(key: string, read?: Pending) {
        owed.set(key, read);
        retell(now.fleet !== undefined);
    }
    function peers(read: Read<Rows>) {
        const state = peersMet(now, read);
        reaching.keep(now.remote?.[1]);
        owed.set(LIST, state && { ...state, call: LIST });
        retell();
    }
    function listed(read: Read<readonly Listed[]>) {
        now.fleet = read.kind === 'read' ? read : undefined;
        now.state = read.kind === 'read' ? now.state : read;
        if (now.fleet) {
            details.update(now.fleet.value);
        }
        if (isSettled(read)) {
            doing.settle();
        }
        tell();
    }
    const stopFiles = filesFollowed(store, (read) => {
        files = read;
        retell();
    });
    const stops = [
        store.follow(LISTED)(listed),
        store.follow(PEERS)(peers),
        stopFiles,
        reaching.heard(retell),
        doing.heard(retell),
    ];
    return () => {
        stopped(stops);
        now.fleet = undefined;
        details.update([]);
    };
}

type Details = Beside & {
    readonly refresh: Pending | undefined;
    readonly shown: ReadonlyMap<string, Shown>;
};

type Reading = { readonly link: Link; readonly store: Store };
// value: what is drawn on the machines beside their list: the other devices that were met, and what is done to each.
type Around = { readonly doing: Doing; readonly reaching: Reaching };

// invariant: what the window knows is set before any reader hears it, so no act slips in on a list not read again. A
// invariant: list an act just left behind is drawn as it is, without a word, and no act is sent on it until it is read.
export function observed(reading: Reading, known: Seen, around: Around): Follow<readonly Device[]> {
    const { link } = reading;
    let last: Devices = { kind: 'waiting' };
    const coloured = colouring(link.colours);
    function drawnOf(now: Drawn, { refresh, shown, ...beside }: Details): Devices {
        const { fleet, remote, state } = now;
        if (fleet === undefined) {
            return keptOf(last, state, remote, beside);
        }
        const before = last.kind === 'read' ? last.value : undefined;
        const value = devicesOf(fleet.value, shown, remote, { ...beside, coloured });
        const others = before?.filter((one) => !one.local) ?? [];
        const all = remote === undefined && now.peers === 'asked' ? [...value, ...others] : value;
        const waits = fleet.refresh ?? refresh;
        return {
            at: fleet.at,
            kept: fleet.kept && fleet.own !== true,
            kind: 'read',
            value: reused(before, around.doing.on(all)),
            ...(waits === undefined ? {} : { refresh: waits }),
        };
    }
    const follow: Follow<readonly Device[]> = (heard) =>
        devicesFollowed(reading, around, (now, details) => {
            last = drawnOf(now, details);
            known.pending = now.fleet?.kept ?? last.kind === 'read';
            known.peers = now.peers === 'read';
            known.devices = last.kind === 'read' ? last.value : known.devices;
            heard(last);
        });
    return shared(follow, link.visibility, () => {
        last = { kind: 'waiting' };
        known.devices = undefined;
        known.peers = false;
        known.pending = false;
    });
}
