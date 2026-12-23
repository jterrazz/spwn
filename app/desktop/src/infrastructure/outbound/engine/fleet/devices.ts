import type { Device } from '../../../../application/fleet/model.ts';
import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { request } from '../deadline.ts';
import { shared } from '../visible.ts';
import { breaking } from '../watched.ts';
import type { Link, Told } from '../watched.ts';
import { everyOf, heardAt, isObject, textOf, unreadOf, whenAvailable } from './asked.ts';
import { colouring } from './coloured.ts';
import { detailsOf } from './details.ts';
import { devicesOf, peersIn } from './drawn.ts';
import type { Beside, Rows } from './drawn.ts';
import { filesFollowed } from './followed.ts';
import { watchedOf } from './listed.ts';
import type { Listed, Shown } from './listed.ts';
import type { Seen } from './placed.ts';
import type { Reaching } from './reached.ts';

export const REFUSED_BREAK = 60_000;

type Stop = () => void;

// invariant: a press asks at once and works once per failure. The tries the window makes on its own say nothing until
// invariant: they answer or fail, so a list that keeps failing never flickers.
function watch(link: Link, heard: Parameters<Follow<readonly Listed[]>>[0]) {
    const breaks = breaking();
    let offer = 0;
    let quiet = false;
    let watching: Stop | undefined;
    let wait: Stop | undefined;
    function stop() {
        offer += 1;
        watching?.();
        wait?.();
    }
    function failed(said: string) {
        offer += 1;
        const mine = offer;
        quiet = true;
        const retry = () => {
            if (mine === offer) {
                stop();
                quiet = false;
                open();
            }
        };
        heard({ kind: 'unread', said, retry });
    }
    function report(read: Pending) {
        if (read.kind === 'unread') {
            failed(read.said);
        } else if (!quiet) {
            heard(read);
        }
    }
    function open() {
        let ended = false;
        const show = (told: Told) => {
            const read = watchedOf(told);
            if ('broke' in read) {
                ended = true;
                watching?.();
                const after = breaks.after(told.kind === 'absent');
                wait = link.timer.after(read.refused === true ? REFUSED_BREAK : after, open);
                failed(read.broke);
                return;
            }
            breaks.clear();
            offer += 1;
            quiet = false;
            heard({ kind: 'read', at: heardAt(link), kept: false, value: read.fleet });
        };
        watching = request(link, { call: 'machines.watch', input: {} }, show, {
            stream: true,
            report,
            resumeAfter: () => breaks.after(false),
        });
        if (ended) {
            watching();
        }
    }
    open();
    return stop;
}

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

// invariant: until a new watch answers, the last devices are kept with their date, those of a watch before it among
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

type Drawn = { fleet?: Fresh | undefined; remote?: Rows | undefined; state: Pending };

type Hearing = {
    readonly files: Parameters<typeof filesFollowed>[1];
    readonly peers: Parameters<typeof peersOf>[1];
    readonly watched: Parameters<typeof watch>[1];
};

function every(link: Link, { files, peers, watched }: Hearing): Stop {
    const stops = [watch(link, watched), peersOf(link, peers), filesFollowed(link, files)];
    return () => {
        for (const stop of stops) {
            stop();
        }
    };
}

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

function taken(now: Drawn, read: Read<readonly Listed[]>): void {
    now.fleet = undefined;
    if (read.kind === 'read') {
        now.fleet = read;
    } else {
        now.state = read;
    }
}

// invariant: the watch owns the local rows. The list and each detail can fail and recover independently.
function devicesFollowed(
    link: Link,
    reaching: Reaching,
    draw: (now: Drawn, details: Details) => void,
): Stop {
    const now: Drawn = { state: { kind: 'waiting' } };
    let stop: Stop | undefined;
    let files: Beside['files'] = new Map();
    const owed = owedOf();
    const details = detailsOf(link, status);
    function tell() {
        draw(now, { files, met: reaching.met, refresh: owed.first(), shown: details.shown });
    }
    function status(key: string, read?: Pending) {
        owed.set(key, read);
        if (now.fleet) {
            tell();
        }
    }
    function peers(rows: Rows | undefined, read?: Pending) {
        now.remote = rows;
        reaching.keep(rows?.[1]);
        status(LIST, read);
        if (!now.fleet && rows) {
            tell();
        }
    }
    function watched(read: Read<readonly Listed[]>) {
        taken(now, read);
        if (now.fleet) {
            details.update(now.fleet.value);
        }
        tell();
    }
    function filed(read: Beside['files']) {
        files = read;
        retell();
    }
    function renew() {
        stop?.();
        now.remote = undefined;
        owed.forget(LIST);
        stop = every(link, { files: filed, peers, watched });
    }
    function retell() {
        if (now.fleet ?? now.remote) {
            tell();
        }
    }
    renew();
    const off = link.acts?.heard(renew);
    const unheard = reaching.heard(retell);
    return () => {
        off?.();
        unheard();
        stop?.();
        now.fleet = undefined;
        details.update([]);
    };
}

type Details = Beside & {
    readonly refresh: Pending | undefined;
    readonly shown: ReadonlyMap<string, Shown>;
};

// invariant: what the window knows is set before any reader hears it, so no act slips in on a list not read again.
export function observed(link: Link, known: Seen, reaching: Reaching): Follow<readonly Device[]> {
    let last: Devices = { kind: 'waiting' };
    const coloured = colouring(link.colours);
    const follow: Follow<readonly Device[]> = (heard) =>
        devicesFollowed(
            link,
            reaching,
            ({ fleet, remote, state }, { refresh, shown, ...beside }) => {
                last = fleet
                    ? {
                          ...fleet,
                          value: devicesOf(fleet.value, shown, remote, {
                              ...beside,
                              coloured,
                          }),
                          ...(refresh ? { refresh } : {}),
                      }
                    : keptOf(last, state, remote, beside);
                known.pending = last.kind === 'read' && last.kept;
                known.peers = remote !== undefined;
                known.devices = last.kind === 'read' ? last.value : known.devices;
                heard(last);
            },
        );
    return shared(follow, link.visibility, () => {
        last = { kind: 'waiting' };
        known.devices = undefined;
        known.peers = false;
        known.pending = false;
    });
}
