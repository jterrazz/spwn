import { posix } from 'node:path';

import { account, machineUser } from './owner.ts';
import type { Owner } from './owner.ts';
import { copied } from './records.ts';
import { fieldsOf, readOf, takenBy } from './state.ts';
import type { State } from './state.ts';

type Port = number;

// value: a TCP port a program of the machine listens on, the address it listens at (`0.0.0.0` or `::` for every
// interface of its family), and the status it answers HTTP with, 0 for a program that speaks no HTTP.

interface Listener {
    readonly address: string;
    readonly http: number;
    readonly port: Port;
}

interface Memory {
    readonly available: number;
    readonly total: number;
}

export interface Disk {
    readonly size: number;
    readonly used: number;
}

// value: the machine at work as its kernel reports it, every size in bytes; a data volume of size 0 is none.

export interface Hardware {
    readonly data: Disk;
    readonly kernel: string;
    readonly load: readonly [number, number, number];
    readonly memory: Memory;
    readonly processors: number;
    readonly received: number;
    readonly root: Disk;
    readonly written: number;
}

interface Power {
    readonly battery: boolean;
    readonly onBattery: boolean;
    readonly percent: number;
}

interface Job {
    readonly exit: number;
    readonly pid: number;
}

type Activity = 'active' | 'inactive';
export const active: Activity = 'active';
export const inactive: Activity = 'inactive';

type Startup = 'disabled' | 'enabled';
export const enabled: Startup = 'enabled';
export const disabled: Startup = 'disabled';

interface Service {
    readonly activity: Activity;
    readonly startup: Startup;
}

// value: what a port the tailnet is served on reaches: a port of the machine's own loopback, by Funnel from the
// internet too or from the tailnet alone, over plain http or https.

interface Target {
    readonly funnel: boolean;
    readonly plain: boolean;
    readonly port: Port;
}

export function targetString(target: Pick<Target, 'port'>): string {
    return `http://127.0.0.1:${target.port}`;
}

interface User {
    readonly home: string;
    readonly name: string;
    readonly shell: string;
    readonly uid: number;
}

// value: two words in the order of their bytes, as Go's `strings.Compare` orders them.

export function compare(a: string, b: string): number {
    if (a === b) {
        return 0;
    }
    return a < b ? -1 : 1;
}

// value: a path made clean as Go's `path.Clean` makes it: no trailing slash but the root's, `.` for nothing.

export function clean(at: string): string {
    const cleaned = posix.normalize(at === '' ? '.' : at);
    return cleaned.length > 1 && cleaned.endsWith('/') ? cleaned.slice(0, -1) : cleaned;
}

// value: a decimal number from 0 to 65535, as Go's `strconv.ParseUint(word, 10, 16)` reads it; none for another word.

export function uint16(word: string): number | undefined {
    if (!/^\d+$/u.test(word)) {
        return undefined;
    }
    const number = Number(word);
    return number <= 65_535 ? number : undefined;
}

// value: whether a mode lets that class of user read: its bit of 0o400 for the owner, of 0o004 for everyone.

export function reads(mode: number, everyone: boolean): boolean {
    return Math.floor(mode / (everyone ? 4 : 256)) % 2 === 1;
}

// value: the permission bits of a mode, written in octal as `%o` writes them.

export function octal(mode: number): string {
    return (mode % 512).toString(8);
}

// value: the fields of a state, as a proof lays them and a bin on the PATH keeps them between two runs; the modes
// are permission bits, and the moment is UTC to the second, none for a clock that says none.

export interface Fields {
    casks: string[];
    files: Record<string, string>;
    folders: Record<string, boolean>;
    hardware: Hardware;
    held: string[];
    home: string;
    jobs: Record<string, Job>;
    listening: Listener[];
    loginUser: string;
    modes: Record<string, number>;
    moment: string;
    node: string;
    owners: Record<string, string>;
    packages: Record<string, string>;
    power: Power;
    services: Record<string, Service>;
    shares: Record<string, Target>;
    signed: Record<string, string>;
    uid: number;
    upgradable: string[];
    users: User[];
    workdir: string;
}

const nothing: Disk = { size: 0, used: 0 };

const unreported: Hardware = {
    data: nothing,
    kernel: '',
    load: [0, 0, 0],
    memory: { available: 0, total: 0 },
    processors: 0,
    received: 0,
    root: nothing,
    written: 0,
};

function fields(state: Fields): Fields {
    return {
        casks: [...state.casks],
        files: copied(state.files),
        folders: copied(state.folders),
        hardware: state.hardware,
        held: [...state.held],
        home: state.home,
        jobs: copied(state.jobs),
        listening: [...state.listening],
        loginUser: state.loginUser,
        modes: copied(state.modes),
        moment: state.moment,
        node: state.node,
        owners: copied(state.owners),
        packages: copied(state.packages),
        power: state.power,
        services: copied(state.services),
        shares: copied(state.shares),
        signed: copied(state.signed),
        uid: state.uid,
        upgradable: [...state.upgradable],
        users: [...state.users],
        workdir: state.workdir,
    };
}

// value: what a system holds that a program reads and writes, each file by its absolute path. Two programs meet here
// and nowhere else.

export class Condition implements Fields {
    casks: string[] = [];
    files: Record<string, string> = {};
    folders: Record<string, boolean> = {};
    hardware: Hardware = unreported;
    held: string[] = [];
    home = '';
    jobs: Record<string, Job> = {};
    listening: Listener[] = [];
    loginUser = '';
    modes: Record<string, number> = {};
    moment = '';
    node = '';
    owners: Record<string, string> = {};
    packages: Record<string, string> = {};
    power: Power = { battery: false, onBattery: false, percent: 0 };
    services: Record<string, Service> = {};
    shares: Record<string, Target> = {};
    signed: Record<string, string> = {};
    states: Record<string, unknown> = {};
    uid = 0;
    upgradable: string[] = [];
    users: User[] = [];
    workdir = '';

    constructor(given: Partial<Fields> = {}) {
        Object.assign(this, given);
        Object.assign(this, fields(this));
    }

    clone(): Condition {
        const next = new Condition(fields(this));
        next.states = copied(this.states);
        return next;
    }

    read<T>(state: State<T>): T {
        const viewed = fieldsOf(state);
        return readOf(
            state,
            viewed
                ? Object.fromEntries(viewed.map((field) => [field, this[field]]))
                : (this.states[state.name] ?? state.initial()),
        );
    }

    write<T>(state: State<T>, value: T): void {
        const taken = takenBy(state, value);
        if (fieldsOf(state)) {
            Object.assign(this, taken);
        } else {
            this.states[state.name] = taken;
        }
    }

    // invariant: a path the state names no owner of is the machine's user's, whose name no case says.

    owner(at: string): Owner {
        const name = this.owners[clean(at)];
        return name === undefined ? machineUser : account(name);
    }

    // invariant: a path the state names no mode of has the one the user's umask 0002 lays: 0664 a file, 0775 a folder.

    mode(at: string): number {
        const path = clean(at);
        return this.modes[path] ?? (path in this.files ? 0o664 : 0o775);
    }

    exists(at: string): boolean {
        const path = clean(at);
        return path in this.files || path in this.owners || this.holds(path);
    }

    // invariant: a folder is there when it is the home or holds it, when it was made, or when a file is under it.

    holds(at: string): boolean {
        const folder = clean(at);
        if (folder === this.home || `${this.home}/`.startsWith(`${folder}/`) || folder === '/') {
            return true;
        }
        return (
            this.folders[folder] === true ||
            Object.keys(this.files).some((file) => file.startsWith(`${folder}/`))
        );
    }

    // value: the listener the loopback of IPv4 reaches at that port: one at `127.0.0.1`, or at `0.0.0.0`.

    loopback(port: Port): Listener | undefined {
        return this.listening.find(
            (l) => l.port === port && (l.address === '127.0.0.1' || l.address === '0.0.0.0'),
        );
    }

    listeners(): Listener[] {
        return this.listening.toSorted((a, b) =>
            a.port === b.port ? compare(a.address, b.address) : a.port - b.port,
        );
    }

    toJSON(): Fields {
        return fields(this);
    }
}
