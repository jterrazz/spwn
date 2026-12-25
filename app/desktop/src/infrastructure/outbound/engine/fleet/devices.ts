import type { Device } from '../../../../application/fleet/model.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { keptDevices } from '../../../../application/fleet/same.ts';
import type { Store } from '../store.ts';
import { shared } from '../visible.ts';
import type { Link, Told } from '../watched.ts';
import { everyOf, isObject, textOf, unreadOf, whenAvailable } from './asked.ts';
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

function peersRead(told: Told): Rows | undefined {
    if (told.kind !== 'answer' || !isObject(told.answer)) {
        return undefined;
    }
    const { devices, linked = [] } = told.answer;
    const rows = [namesOf(devices), namesOf(linked)];
    return rows.every((one) => one !== undefined) ? rows : undefined;
}

// invariant: a list that fails is told with its reason and one retry, as one that is silent. The tries the window makes
// invariant: on its own leave that notice alone until they answer.
function peersOf(link: Link, show: (rows: Rows | undefined, read?: Pending) => void): Stop {
    let stop: Stop | undefined;
    let failed = false;
    function open() {
        stop?.();
        failed = false;
        stop = whenAvailable(link, { call: LIST, input: {}, word: {} }, list, { report });
    }
    function report(read: Pending) {
        if (read.retry || !failed) {
            show(undefined, read);
        }
    }
    function list(told: Told) {
        const rows = peersRead(told);
        if (rows) {
            failed = false;
            show(rows);
            return;
        }
        const retry = () => {
            if (failed) {
                open();
            }
        };
        failed = true;
        show(undefined, { call: LIST, kind: 'unread', retry, said: unreadOf(told, 'devices') });
    }
    open();
    return () => {
        failed = false;
        stop?.();
    };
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
        forget: (key: string) => {
            pending.delete(key);
        },
        set: (key: string, read?: Pending) => {
            if (read?.retry) {
                pending.set(key, read);
            } else {
                pending.delete(key);
            }
        },
    };
}

const LISTED = { after: 'every', call: 'machines.list', read: fleetOf, what: 'machines' } as const;

function stopped(stops: readonly Stop[]): void {
    for (const stop of stops) {
        stop();
    }
}

// value: what became of the list of the other devices: its rows, or that it could not be read.
function peersMet(now: Drawn, rows: Rows | undefined, read: Pending | undefined): void {
    if (rows !== undefined || read?.kind === 'unread') {
        now.remote = rows;
        now.peers = rows === undefined ? 'failed' : 'read';
    }
}

// value: what is read beside the machines, asked again at each act: the other devices, and the files.
function besideOf(link: Link, peers: Parameters<typeof peersOf>[1], retell: () => void) {
    let asked: readonly Stop[] = [];
    let files: Beside['files'] = new Map();
    return {
        files: () => files,
        renew: () => {
            stopped(asked);
            asked = [
                peersOf(link, peers),
                filesFollowed(link, (read) => {
                    files = read;
                    retell();
                }),
            ];
        },
        stop: () => {
            stopped(asked);
        },
    };
}

// invariant: the machines own the local rows. The other devices, the files and each detail can fail and recover alone.
function devicesFollowed(
    { link, store }: Reading,
    { doing, reaching }: Around,
    draw: (now: Drawn, details: Details) => void,
): Stop {
    const now: Drawn = { peers: 'asked', state: { kind: 'waiting' } };
    const owed = owedOf();
    const details = detailsOf(link, status);
    function tell() {
        draw(now, {
            files: beside.files(),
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
    function peers(rows: Rows | undefined, read?: Pending) {
        peersMet(now, rows, read);
        reaching.keep(rows?.[1]);
        owed.set(LIST, read);
        retell((now.fleet ?? rows) !== undefined);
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
    function renew() {
        now.peers = 'asked';
        owed.forget(LIST);
        beside.renew();
        retell();
    }
    const beside = besideOf(link, peers, retell);
    const stops = [store.follow(LISTED)(listed), beside.stop];
    renew();
    const off = link.acts?.heard(renew);
    stops.push(reaching.heard(retell), doing.heard(retell));
    return () => {
        off?.();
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
            kept: fleet.kept && fleet.refresh !== undefined,
            kind: 'read',
            value: keptDevices(before, around.doing.on(all)),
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
