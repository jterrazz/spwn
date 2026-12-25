import {
    configurationOf,
    isWithheld,
    mountedIn,
    pasted,
    program,
    thisMac,
    writesUnknown,
} from '@spwn/core/extension';
import type { Context, Finding, Machine, Ran, Step } from '@spwn/core/extension';

import { cacheFolder } from '../../contract/acts.ts';
import { configuration, unreadable } from '../../contract/storage.ts';
import type { Wanted } from '../../contract/storage.ts';
import { couldNotRead, tooSlow } from '../../contract/usage.ts';
import type { FetchedImages, Rebuildable, Unread, Usage } from '../../contract/usage.ts';
import { clearing, clearingUnused, emptiedOn, within } from '../domain/clearing.ts';
import {
    absent,
    caches,
    home as homeOf,
    megabytes,
    unread as notRead,
    read as readDisk,
    size as sizeOf,
    sizing,
    slow,
    nearlyFull as tight,
    volume,
} from '../domain/disk.ts';
import type { Disk as Read, Sized } from '../domain/disk.ts';
import type { Bound } from './gateway/bound.ts';
import type { Images } from './gateway/images.ts';
import { allOn, fetchedOn, leftSaid, sumOf } from './left.ts';
import { isUnmade, nameless, unanswered, unborn } from './resting.ts';

// invariant: the system is the one the machine's facts name, never asked of it, so a Mac's disk is read on the volume
// its data is on and a guest that answers no command costs no probe; a machine whose facts name no system, or one
// neither Linux nor a Mac, is unreadable and nothing runs on it.
async function volumeOf(context: Context, machine: Machine): Promise<string> {
    const { system } = machine.facts();
    if (system === '') {
        throw await nameless(context, machine);
    }
    const [at, known] = volume(system);
    if (!known) {
        throw unreadable.of(`${machine.name()}: no disk is known of the system ${system}`);
    }
    return at;
}

export async function measured(context: Context, machine: Machine): Promise<Read> {
    return await measuredAt(context, machine, await volumeOf(context, machine));
}

async function measuredAt(context: Context, machine: Machine, at: string): Promise<Read> {
    let ran: { readonly exit: number; readonly output: string };
    try {
        ran = await machine.run(context, 'df', '-Pk', at);
    } catch (error) {
        throw unanswered(machine, machine.name(), error);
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
        throw unanswered(machine, `${machine.name()}: the home`, error);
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

// value: what the images the host keeps take: its folder's and those fetched, the latter said apart too, and nothing
// when those fetched could not be read.
function imagesOf(
    kept: number,
    fetched: 'none' | 'unread' | FetchedImages,
): Pick<Usage, 'fetched' | 'images'> {
    if (fetched === 'unread') {
        return {};
    }
    return fetched === 'none' ? { images: kept } : { fetched, images: kept + fetched.size };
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
        const at = await volumeOf(context, machine);
        // invariant: what waits for nothing is asked at once, then the folders of the home together. The first that
        // failed is the one said, in the order they stand here, and only once each has ended.
        const asking = [
            measuredAt(context, machine, at),
            this.#kept(context, machine),
            asked(context, machine),
            fetchedOn(context, machine),
            allOn(context, machine),
        ] as const;
        await Promise.allSettled(asking);
        const [disk, kept, home, left, all] = await Promise.all(asking);
        const rows: Rebuildable[] = [];
        const missed: Unread[] = [];
        const sizes = await Promise.all(
            caches.map(
                async (cache) => await this.sized(context, machine, within(home, cache.folder)),
            ),
        );
        for (const [index, cache] of caches.entries()) {
            const size = sizes[index] ?? notRead;
            if (size === notRead || size === slow) {
                missed.push({ folder: cache.folder, why: size === slow ? tooSlow : couldNotRead });
            } else if (size !== absent) {
                rows.push({ plugin: cache.plugin, goes: cache.goes, size });
            }
        }
        const fetched = sumOf(all, left);
        return {
            machine: machine.name(),
            used: disk.used,
            free: disk.free,
            ...imagesOf(megabytes(kept), fetched),
            rebuilt: rows,
            unread: missed,
            ...(machine.guest() || disk.volume === undefined ? {} : { volume: disk.volume }),
            ...(left === undefined ? {} : { left: leftSaid(left) }),
        };
    };

    // invariant: the images are the host's, read for a machine that is no virtual machine alone: a virtual machine
    // keeps none of its own, so its read says none and the host's folder is never read for it.
    async #kept(context: Context, machine: Machine): Promise<number> {
        if (machine.guest()) {
            return 0;
        }
        try {
            return await this.#images.kept(context, configurationOf(configuration, machine).images);
        } catch (error) {
            throw unreadable.because('the images', error);
        }
    }

    // invariant: a folder is named by its whole path and sized by the system's own `du` on its own file system with no link followed, so
    // nothing outside the folder is counted as its; a size not answered within the bound is too slow, whatever came
    // back.
    async sized(context: Context, machine: Machine, folder: string): Promise<Sized> {
        const [bounded, passed] = this.#bound(context);
        let ran: Ran | undefined;
        try {
            ran = await machine.run(bounded, ...sizing(folder));
        } catch {
            ran = undefined;
        }
        if (passed()) {
            return slow;
        }
        return ran === undefined ? notRead : sizeOf(ran.exit, ran.output, ran.errors ?? '');
    }
}

// value: the key `storage` of a Machinefile: when the machine has less free than the file declares, one step for each
// folder a free empties there, named by its whole path, so the plan reviewed is the list removed and a folder left
// stops the steps after it by name. It says what the home's `.cache` is shared by, and that an apply repeats it. With
// nobody there, each step leaves a folder a program is using, and is said by `leftWhole`.
export async function plan(
    context: Context,
    machine: Machine,
    wanted: Wanted,
): Promise<readonly Step[]> {
    const disk = await measured(context, machine);
    if (disk.free >= wanted.free) {
        return [];
    }
    const home = await asked(context, machine);
    const again = `every apply, a scheduled one too, does it again while under ${String(wanted.free)} MB is free, but a scheduled one leaves a folder a program is using; exit ${String(mountedIn)} says something is mounted in it, so nothing went: empty it by hand, or lower \`storage\` in the file`;
    const command = isWithheld(context) ? clearingUnused : clearing;
    return emptiedOn(machine.name() === thisMac).map((folder) => {
        const shared = folder === cacheFolder ? ', which every program of the user shares' : '';
        return writesUnknown(
            `empty ${within(home, folder)}${shared}; ${again}`,
            command(home, folder),
            'everything in the folder goes, whatever it holds then',
        );
    });
}

export async function nearlyFull(context: Context, machine: Machine): Promise<readonly Finding[]> {
    let disk: Read;
    try {
        disk = await measured(context, machine);
    } catch (error) {
        if (isUnmade(error)) {
            return [unborn(machine)];
        }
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
                    ? `run \`${program} storage free --folder ${cacheFolder}\``
                    : `run \`${program} storage free --on ${pasted(machine.name())}\``,
            says: `${machine.name()} is nearly full: ${String(disk.free)} MB free of ${String(disk.used + disk.free)}`,
        },
    ];
}
