import { FailureError } from '../../../../kernel/failure/failure.ts';
import { anImage } from '../../../hypervisor/contract/hypervisor.ts';
import type { Maker } from '../../contract/documents.ts';
import {
    alreadyRunning,
    badCount,
    badLines,
    badMount,
    badSize,
    kept,
    noImage,
    noMachine,
    running as runningMode,
    smallDisk,
    twoMacs,
} from '../../contract/modes.ts';
import { whole } from './made.ts';
import { called, guestNamed } from './name.ts';
import type { Networking } from './network.ts';

// value: a machine's state; `not-made` is one whose make wrote its record and never its guest, `unread` one its record
// names while what runs it cannot be asked.
type State = 'not-made' | 'running' | 'stopped' | 'unread';

// value: a machine as a host holds it: its id, which every program knows it by, and its name, as the owner typed it;
// its state, the system it runs, `macos` or `linux`, left out when it is not known here; the size of its disk in
// gigabytes, left out when the host said none; and whether it is a throwaway, which `machines cleanup` deletes once it
// is stopped, any other being kept.
export type Machine = {
    // value: a guest an image is built in, which the engine reaches as a machine while its image phase runs, and which
    // is never listed as one.
    readonly build?: true;
    readonly disk?: number;
    readonly ephemeral?: boolean;
    readonly id: string;
    readonly maker?: Maker;
    readonly name: string;
    readonly state: State;
    readonly system?: string;
};

// value: what a machine is given to run: processors, memory in megabytes, disk in gigabytes; zero leaves each as the
// image or the machine has it.
export type Size = { readonly cpus: number; readonly disk: number; readonly memory: number };

// value: a machine to make: the id it is asked under, its name, the image it is made from, the size it is given,
// whether it is a throwaway, the folders of the owner's home it shares, each by its path from the home, and the
// network it runs on.
export type Order = {
    readonly ephemeral: boolean;
    readonly id: string;
    readonly image: string;
    readonly mounts: readonly string[];
    readonly name: string;
    readonly network: Networking;
    readonly size: Size;
};

export const macOS = 'macos';

// value: the folders of a home no machine shares, each with all it holds: keys, the Mac's own data, and the roots the
// system gives a program, which hold this program's tree, whose data holds the disks of the machines. A folder that
// holds one of them is refused too, so the home is never shared whole.
export const unshared: readonly string[] = ['.ssh', '.gnupg', 'Library', '.config', '.local'];

const mountWord = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/u;

function lastName(folder: string): string {
    return folder.slice(folder.lastIndexOf('/') + 1);
}

function under(at: string, keptFolder: string): boolean {
    return at === keptFolder || at.startsWith(`${keptFolder}/`) || keptFolder.startsWith(`${at}/`);
}

// invariant: the folders a machine shares are written apart by commas, each a clean path from the home in letters,
// digits, `.`, `_` and `-` alone, never `.`, `..`, absolute or climbing, never one of unshared nor inside nor above
// one, compared caseless as a Mac reads them; no two share a folder or the last name the guest mounts it by. Empty
// shares nothing.
export function mounts(raw: string, keptFolders: readonly string[]): readonly string[] {
    if (raw === '') {
        return [];
    }
    const tags = new Set<string>();
    return raw.split(',').map((folder) => {
        const words = folder.split('/');
        const at = folder.toLowerCase();
        const tag = lastName(at);
        if (
            !mountWord.test(folder) ||
            words.includes('.') ||
            words.includes('..') ||
            keptFolders.some((one) => under(at, one.toLowerCase())) ||
            tags.has(tag)
        ) {
            throw badMount.of(folder);
        }
        tags.add(tag);
        return folder;
    });
}

// value: the smallest disk a machine running macOS is given, in gigabytes, whatever its image says.
export const macDisk = 256;

// value: a bad quantity keeps the same refusal through a Machinefile's key validation.
// Structural errors in the file still identify the key and the file that contains it.
export class InvalidQuantityError extends FailureError {
    constructor(raw: string, field: 'cpus' | 'storage' = 'storage') {
        super(field === 'cpus' ? badCount : badSize, raw);
        this.name = 'InvalidQuantityError';
    }
}

const sized = /^(?<count>[1-9][0-9]{0,5})(?<unit>[MGT])$/u;

const unit: Readonly<Record<string, number>> = { G: 1024, M: 1, T: 1024 * 1024 };

// invariant: a size is a whole number then `M`, `G` or `T`, read in megabytes; empty is no size, zero.
export function megabytes(raw: string): number {
    if (raw === '') {
        return 0;
    }
    const read = sized.exec(raw)?.groups;
    if (read === undefined) {
        throw new InvalidQuantityError(raw);
    }
    return Number(read.count) * (unit[read.unit ?? ''] ?? 0);
}

// invariant: a disk is a whole number of gigabytes, so a size of a disk under one gigabyte, or not a whole one, is
// refused.
export function gigabytes(raw: string): number {
    const read = megabytes(raw);
    if (read % 1024 !== 0) {
        throw new InvalidQuantityError(raw);
    }
    return read / 1024;
}

// invariant: a disk only grows: a disk asked under the one a machine or its image has is refused, and so is a disk
// of a machine running macOS under macDisk. The disk asked is the one to give; zero keeps the one there.
export function disk(name: string, system: string, has: number, asked: number): number {
    const floor = system === macOS ? Math.max(has, macDisk) : has;
    if (asked === 0) {
        return has >= floor ? 0 : floor;
    }
    if (asked < floor) {
        throw smallDisk.of(`${name}: ${String(asked)}G asked, ${String(floor)}G at least`);
    }
    return asked;
}

// value: the lines of a console read when none are asked, and the most that may be asked.
const consoleLines = 200;
const mostLines = 10_000;

// invariant: the lines asked of a console are a whole number from 0, every line, to mostLines, written as Go writes
// it; empty is consoleLines.
export function lines(raw: string): number {
    if (raw === '') {
        return consoleLines;
    }
    const n = /^(?:0|[1-9][0-9]*)$/u.test(raw) ? Number(raw) : -1;
    if (n < 0 || n > mostLines) {
        throw badLines.of(raw);
    }
    return n;
}

// value: what is left of a cleanup: the throwaways it deletes, and the ones it leaves because they run.
export type Cleanup = { readonly deleted: readonly string[]; readonly running: readonly string[] };

function chosen(fleet: readonly Machine[], given: readonly string[]): readonly Machine[] {
    if (given.length === 0) {
        return fleet.filter((one) => one.maker === undefined);
    }
    return given.map((raw) => {
        const machine = find(fleet, called(raw));
        if (machine.ephemeral !== true) {
            throw kept.of(machine.name);
        }
        return machine;
    });
}

// invariant: a cleanup touches throwaways alone: every one that is stopped is deleted and every one that runs is left
// and named, each by its id, and one a machine made only when it is named; a machine given that is not a throwaway is
// refused, and so the whole cleanup, before anything is deleted.
export function clean(fleet: readonly Machine[], given: readonly string[]): Cleanup {
    const throwaways = chosen(fleet, given).filter((one) => one.ephemeral === true);
    return {
        deleted: throwaways.filter((one) => one.state !== 'running').map((one) => one.id),
        running: throwaways.filter((one) => one.state === 'running').map((one) => one.id),
    };
}

// value: how a machine's run ends when it is stopped: by its own shutdown, waited for, or by the hypervisor's hard
// stop at once.
export type Ending = 'hard-stop' | 'own-shutdown';

export const ownShutdown: Ending = 'own-shutdown';
const hardStop: Ending = 'hard-stop';

// value: the program and words that power a guest off from inside, run as root through the port of root, and answer
// before the guest goes: macOS's own shutdown, systemd's poweroff not waited for.
export function powerOff(system: string): readonly [program: string, words: readonly string[]] {
    if (system === macOS) {
        return ['/sbin/shutdown', ['-h', 'now']];
    }
    return ['systemctl', ['--no-block', 'poweroff']];
}

// value: the line that ends with status zero when a guest is already going down: systemd stopping, or logind holding
// a poweroff; macOS refuses its line only for its sudo rule, so it has none.
export function goingDown(system: string): readonly string[] | undefined {
    if (system === macOS) {
        return undefined;
    }
    return [
        'sh',
        '-c',
        '[ "$(systemctl is-system-running)" = stopping ] || busctl get-property org.freedesktop.login1 /org/freedesktop/login1 org.freedesktop.login1.Manager PreparingForShutdown | grep -qx "b true"',
    ];
}

// value: what a guest answered a line through its dial: dropped when the dial ended before the status came back.
export type Answer = { readonly dropped: boolean; readonly exit: number };

// invariant: a guest is left to its own shutdown when it took its poweroff, or refused it while it is already going
// down, which a dial dropped on the question of going down says too; a poweroff that never answered, or one refused
// by a guest that is not going down, goes to the hard stop at once.
export function ends(poweroff: Answer, down: Answer | undefined): Ending {
    if (poweroff.dropped) {
        return hardStop;
    }
    if (poweroff.exit === 0) {
        return ownShutdown;
    }
    if (down === undefined) {
        return hardStop;
    }
    return down.dropped || down.exit === 0 ? ownShutdown : hardStop;
}

// value: how many virtual machines running macOS a Mac runs at once: the most macOS lets one Mac run.
const mostMacs = 2;

// invariant: an image is judged by the hypervisor's grammar of an image, before the hypervisor is asked.
export function imageNamed(raw: string): string {
    if (anImage(raw)) {
        return raw;
    }
    throw noImage.of(raw);
}

// invariant: a guest is found by current name, then by id, in any case.
export function find(fleet: readonly Machine[], wanted: string): Machine {
    const found = guestNamed(fleet, wanted);
    if (found === undefined) {
        throw noMachine.of(wanted);
    }
    return found;
}

// invariant: a running machine cannot be started.
export function start(machine: Machine): Machine {
    whole(machine);
    if (machine.state === 'running') {
        throw alreadyRunning.of(machine.name);
    }
    return { ...machine, state: 'running' };
}

// invariant: a machine running macOS is not started while two others run on this Mac, since macOS runs two at most;
// the refusal names the two that run. One that moves, being started or not stopped yet, runs as far as macOS counts.
export function roomless(
    fleet: readonly Machine[],
    machine: Pick<Machine, 'id' | 'name' | 'system'>,
    moves: (id: string) => boolean = () => false,
): FailureError | undefined {
    if (machine.system !== macOS) {
        return undefined;
    }
    const others = fleet
        .filter((one) => one.id !== machine.id && one.system === macOS)
        .filter((one) => one.state === 'running' || moves(one.id))
        .map((one) => one.name);
    return others.length < mostMacs
        ? undefined
        : twoMacs.of(`${machine.name}: ${others.join(' and ')} run`);
}

// invariant: a running machine is not deleted: what it holds in memory would be lost with its disk, so it is stopped
// first, by its owner.
export function deletable(machine: Machine): void {
    if (machine.state === 'running') {
        throw runningMode.of(machine.name);
    }
}
