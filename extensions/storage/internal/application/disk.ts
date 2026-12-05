import { configurationOf, thisMac, writesUnknown } from '@spwn/core/extension';
import type { Context, Finding, Machine, Step } from '@spwn/core/extension';

import { rebuilt } from '../../contract/acts.ts';
import {
    cacheFolder,
    configuration,
    couldNotRead,
    homeCache,
    notFreed,
    tooSlow,
    unreadable,
} from '../../contract/storage.ts';
import type {
    FolderInput,
    Freed,
    Rebuildable,
    Unread,
    Usage,
    Wanted,
} from '../../contract/storage.ts';
import {
    absent,
    caches,
    home as homeOf,
    megabytes,
    unread as notRead,
    read as readDisk,
    size as sizeOf,
    slow,
    nearlyFull as tight,
    volume,
} from '../domain/disk.ts';
import type { Disk as Read, Sized } from '../domain/disk.ts';
import type { Bound } from './gateway/bound.ts';
import type { Images } from './gateway/images.ts';

// value: the one line a free runs, each folder a word of its own below the home: every folder of the table, or on This
// Mac the home's `.cache` alone, the one folder its owner typed (plan amendment 97).
function clean(machine: Machine): readonly string[] {
    const folders = machine.name() === thisMac ? [cacheFolder] : rebuilt;
    return ['sh', '-c', 'for folder; do rm -rf -- "$HOME/$folder"; done', 'sh', ...folders];
}

function within(home: string, folder: string): string {
    return home === '/' ? `/${folder}` : `${home}/${folder}`;
}

// invariant: the system is asked before the disk, so a Mac's is read on the volume its data is on; a machine whose
// system is not said, or is neither Linux nor a Mac, is unreadable and its disk is never read.
async function volumeOf(context: Context, machine: Machine): Promise<string> {
    let ran: { readonly exit: number; readonly output: string };
    try {
        ran = await machine.run(context, 'uname', '-s');
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
    if (ran.exit !== 0) {
        throw unreadable.of(`${machine.name()}: \`uname -s\` answered exit ${String(ran.exit)}`);
    }
    const [at, known] = volume(ran.output);
    if (!known) {
        throw unreadable.of(
            `${machine.name()}: no disk is known of the system ${ran.output.trim()}`,
        );
    }
    return at;
}

async function measured(context: Context, machine: Machine): Promise<Read> {
    const at = await volumeOf(context, machine);
    let ran: { readonly exit: number; readonly output: string };
    try {
        ran = await machine.run(context, 'df', '-Pk', at);
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
    if (ran.exit !== 0) {
        throw unreadable.of(`${machine.name()}: \`df\` answered exit ${String(ran.exit)}`);
    }
    try {
        return readDisk(ran.output);
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
}

// invariant: the home is asked of the machine once, by name, since a command of the machine may start in another
// folder; a machine that names no whole path names no home, and its caches are never read as absent.
export async function asked(context: Context, machine: Machine): Promise<string> {
    let ran: { readonly exit: number; readonly output: string };
    try {
        ran = await machine.run(context, 'printenv', 'HOME');
    } catch (error) {
        throw unreadable.because(`${machine.name()}: the home`, error);
    }
    if (ran.exit !== 0) {
        throw unreadable.of(
            `${machine.name()}: \`printenv HOME\` answered exit ${String(ran.exit)}`,
        );
    }
    const [home, named] = homeOf(ran.output);
    if (!named) {
        throw unreadable.of(`${machine.name()}: the machine named no home`);
    }
    return home;
}

// value: the use cases of a machine's disk: the host's images, and how long one folder may take to size.
export class Disk {
    readonly #images: Images;
    readonly #bound: Bound;

    constructor(given: { readonly images: Images; readonly bound: Bound }) {
        this.#images = given.images;
        this.#bound = given.bound;
    }

    readonly usage = async (context: Context, machine: Machine): Promise<Usage> => {
        const disk = await measured(context, machine);
        const kept = machine.guest() ? 0 : await this.#kept(context, machine);
        const home = await asked(context, machine);
        const rows: Rebuildable[] = [];
        const missed: Unread[] = [];
        for (const cache of caches) {
            const size = await this.#size(context, machine, within(home, cache.folder));
            if (size === notRead || size === slow) {
                missed.push({ folder: cache.folder, why: size === slow ? tooSlow : couldNotRead });
            } else if (size !== absent) {
                rows.push({ plugin: cache.plugin, goes: cache.goes, size });
            }
        }
        return {
            machine: machine.name(),
            used: disk.used,
            free: disk.free,
            images: megabytes(kept),
            rebuilt: rows,
            unread: missed,
        };
    };

    // invariant: the images are the host's, read for a machine that is no virtual machine alone: a virtual machine
    // keeps none of its own, so its read says none and the host's folder is never read for it (plan amendment 158
    // (S1)).
    async #kept(context: Context, machine: Machine): Promise<number> {
        try {
            return await this.#images.kept(context, configurationOf(configuration, machine).images);
        } catch (error) {
            throw unreadable.because('the images', error);
        }
    }

    // invariant: a folder is named by its whole path and sized by `du` on its own file system with no link followed, so
    // nothing outside the folder is counted as its; a size not answered within the bound is too slow, whatever came
    // back.
    async #size(context: Context, machine: Machine, folder: string): Promise<Sized> {
        const [bounded, passed] = this.#bound(context);
        let ran: undefined | { readonly exit: number; readonly output: string };
        try {
            ran = await machine.run(bounded, 'du', '-skPx', folder);
        } catch {
            ran = undefined;
        }
        if (passed()) {
            return slow;
        }
        return ran === undefined ? notRead : sizeOf(ran.exit, ran.output);
    }
}

// invariant: on This Mac the home's `.cache` holds the caches of every program of its owner, so a free empties it only
// when the owner types its name as `--folder .cache`, beside the yes the call asks, and nothing but it goes; a yes alone
// empties nothing there. Another machine empties every folder of the table, its `.cache` named or not.
export async function free(context: Context, machine: Machine, input: FolderInput): Promise<Freed> {
    const named = input.folder === cacheFolder;
    if ((input.folder !== '' && !named) || (machine.name() === thisMac && !named)) {
        throw homeCache.of(
            `${machine.name()}: the home's .cache holds the caches of every program of its owner`,
        );
    }
    let exit: number;
    try {
        ({ exit } = await machine.run(context, ...clean(machine)));
    } catch (error) {
        throw notFreed.because(machine.name(), error);
    }
    if (exit !== 0) {
        throw notFreed.of(`${machine.name()}: exit ${String(exit)}`);
    }
    const disk = await measured(context, machine);
    return { machine: machine.name(), free: disk.free };
}

// value: the key `storage` of a Machinefile. The plan is one step, when the machine has less free than the file
// declares; the core runs it.
export async function plan(
    context: Context,
    machine: Machine,
    wanted: Wanted,
): Promise<readonly Step[]> {
    const disk = await measured(context, machine);
    if (disk.free >= wanted.free) {
        return [];
    }
    const does = `free the caches of ${machine.name()}: ${String(disk.free)} MB free, ${String(wanted.free)} wanted`;
    return [
        writesUnknown(
            does,
            clean(machine),
            'the caches it frees are whatever the system holds then',
        ),
    ];
}

export async function nearlyFull(context: Context, machine: Machine): Promise<readonly Finding[]> {
    let disk: Read;
    try {
        disk = await measured(context, machine);
    } catch {
        return [
            {
                repair: 'check that the machine is running',
                says: `the disk of ${machine.name()} could not be read`,
            },
        ];
    }
    if (!tight(disk, configurationOf(configuration, machine).nearlyFull)) {
        return [];
    }
    return [
        {
            repair:
                machine.name() === thisMac
                    ? `run \`storage free --folder ${cacheFolder}\``
                    : `run \`storage free --on ${machine.name()}\``,
            says: `${machine.name()} is nearly full: ${String(disk.free)} MB free of ${String(disk.used + disk.free)}`,
        },
    ];
}
