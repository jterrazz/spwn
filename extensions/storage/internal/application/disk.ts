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
} from '../domain/disk.ts';
import type { Disk as Read, Sized } from '../domain/disk.ts';
import type { Bound } from './gateway/bound.ts';
import type { Images } from './gateway/images.ts';

const measure = ['df', '-Pk', '/'];

const clean = ['sh', '-c', 'for folder; do rm -rf -- "$HOME/$folder"; done', 'sh', ...rebuilt];

function within(home: string, folder: string): string {
    return home === '/' ? `/${folder}` : `${home}/${folder}`;
}

async function measured(context: Context, machine: Machine): Promise<Read> {
    let ran: { readonly exit: number; readonly output: string };
    try {
        ran = await machine.run(context, ...measure);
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
async function asked(context: Context, machine: Machine): Promise<string> {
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
        let kept: number;
        try {
            kept = await this.#images.kept(context, configurationOf(configuration, machine).images);
        } catch (error) {
            throw unreadable.because('the images', error);
        }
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
// when the owner types its name as `--folder .cache`, beside the yes the call asks; a yes alone empties nothing there.
// A folder named is `.cache` on every machine, the one a free empties.
export async function free(context: Context, machine: Machine, input: FolderInput): Promise<Freed> {
    const named = input.folder === cacheFolder;
    if ((input.folder !== '' && !named) || (machine.name() === thisMac && !named)) {
        throw homeCache.of(
            `${machine.name()}: the home's .cache holds the caches of every program of its owner`,
        );
    }
    let exit: number;
    try {
        ({ exit } = await machine.run(context, ...clean));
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
    return [writesUnknown(does, clean, 'the caches it frees are whatever the system holds then')];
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
