import {
    configurationOf,
    isWithheld,
    mountedIn,
    thisMac,
    writesUnknown,
} from '@spwn/core/extension';
import type { Context, Finding, Machine, Step } from '@spwn/core/extension';

import { cacheFolder, emptied } from '../../contract/acts.ts';
import {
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
    clearing,
    clearingUnused,
    emptiedOn,
    leftBy,
    notThere,
    within,
} from '../domain/clearing.ts';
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

// invariant: the system is the one the machine's facts name, never asked of it, so a Mac's disk is read on the volume
// its data is on and a guest that answers no command costs no probe; a machine whose facts name no system, or one
// neither Linux nor a Mac, is unreadable and nothing runs on it.
function volumeOf(machine: Machine): string {
    const { system } = machine.facts();
    if (system === '') {
        throw unreadable.of(`${machine.name()}: its facts name no system`);
    }
    const [at, known] = volume(system);
    if (!known) {
        throw unreadable.of(`${machine.name()}: no disk is known of the system ${system}`);
    }
    return at;
}

async function measured(context: Context, machine: Machine): Promise<Read> {
    const at = volumeOf(machine);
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
            const size = await this.sized(context, machine, within(home, cache.folder));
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
    async sized(context: Context, machine: Machine, folder: string): Promise<Sized> {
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

// value: what a free did so far, each folder by its whole path: the ones cleared, and the ones left, each with why.
type Progress = { readonly cleared: readonly string[]; readonly left: readonly string[] };

// value: the way out of a folder with a mount in it, which no later cleanup empties either.
const byHand =
    'emptying by hand the folder with something mounted in it, which Spwn never does, and lowering `storage` in a Machinefile that asks for its space';

function told(machine: Machine, { cleared, left }: Progress): string {
    const gone = cleared.length === 0 ? 'nothing else is gone' : `gone: ${cleared.join(', ')}`;
    return `${machine.name()}: not cleared whole: ${left.join(', ')}; ${gone}`;
}

// invariant: every folder is tried whatever became of the one before it, and one left fails the free, by name; a
// machine that stops answering ends it there, the folders after it said not tried.
async function clear(
    context: Context,
    machine: Machine,
    folders: readonly string[],
    home: string,
): Promise<readonly string[]> {
    const cleared: string[] = [];
    const left: string[] = [];
    let mounted = false;
    for (const [at, folder] of folders.entries()) {
        const path = within(home, folder);
        let ran: { readonly exit: number; readonly output: string };
        try {
            ran = await machine.run(context, ...clearing(home, folder));
        } catch (error) {
            const untried = folders.slice(at + 1).map((one) => `${within(home, one)} (not tried)`);
            left.push(`${path} (no answer)`, ...untried);
            throw notFreed.because(told(machine, { cleared, left }), error);
        }
        mounted ||= ran.exit === mountedIn;
        if (ran.exit !== 0) {
            left.push(`${path} (${leftBy(ran.exit)})`);
        } else if (ran.output.trim() !== notThere) {
            cleared.push(path);
        }
    }
    if (left.length > 0) {
        throw notFreed.of(told(machine, { cleared, left }), mounted ? byHand : undefined);
    }
    return cleared;
}

// invariant: on This Mac the home's `.cache` holds the caches of every program of its owner, so a free empties it only
// when the owner types its name as `--folder .cache`, beside the yes the call asks; a yes alone empties nothing there.
// A folder typed is the one folder emptied, on every machine, and none typed is every folder of the table: what the
// question names is what goes. The space free is said only once every folder went.
export function chosen(machine: Machine, input: FolderInput): readonly string[] {
    const named = input.folder === cacheFolder;
    if ((input.folder !== '' && !named) || (machine.name() === thisMac && !named)) {
        throw homeCache.of(
            input.folder !== '' && !named
                ? `${machine.name()}: ${JSON.stringify(input.folder)} is no folder a free empties alone`
                : `${machine.name()}: the home's .cache holds the caches of every program of its owner`,
        );
    }
    return emptied(input.folder);
}

export async function free(context: Context, machine: Machine, input: FolderInput): Promise<Freed> {
    const folders = chosen(machine, input);
    const home = await asked(context, machine);
    const cleared = await clear(context, machine, folders, home);
    const gone =
        cleared.length === 0 ? 'nothing was there to empty' : `gone: ${cleared.join(', ')}`;
    try {
        const disk = await measured(context, machine);
        return { machine: machine.name(), free: disk.free };
    } catch (error) {
        throw unreadable.because(
            `${machine.name()}: ${gone}; the space free after is not known`,
            error,
        );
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
