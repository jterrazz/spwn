import { mountedIn, unchanged } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { fetchedImages } from '../../contract/acts.ts';
import { notFreed, unreadable } from '../../contract/storage.ts';
import type { FolderInput, Freed } from '../../contract/storage.ts';
import { clearing, leftBy, notThere, within } from '../domain/clearing.ts';
import { markOf } from './acts.ts';
import { chosen } from './chosen.ts';
import { asked, measured } from './disk.ts';
import { listedOf, markOfImages, reachOf, sourcesOf } from './left.ts';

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

// invariant: the yes empties the folders its question showed: another one at the place of any asks again, and none goes.
export async function free(context: Context, machine: Machine, input: FolderInput): Promise<Freed> {
    if (input.folder === fetchedImages) {
        return await freeImages(context, machine);
    }
    const folders = chosen(machine, input);
    const home = await asked(context, machine);
    unchanged(
        context,
        `${folders.join(', ')} of the home of ${machine.name()}`,
        await markOf(context, machine, folders),
    );
    const cleared = await clear(context, machine, folders, home);
    return await after(context, machine, cleared);
}

async function after(
    context: Context,
    machine: Machine,
    cleared: readonly string[],
): Promise<Freed> {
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

// invariant: the yes frees the images its question showed: another list asks again, and none goes. An image Spwn is not
// proved to have fetched is never asked to go.
async function freeImages(context: Context, machine: Machine): Promise<Freed> {
    const fetched = await reachOf(context, machine);
    const left = await listedOf(context, machine, fetched);
    unchanged(context, `the fetched images nothing uses on ${machine.name()}`, markOfImages(left));
    let gone: readonly string[];
    try {
        gone = await fetched.free(context, sourcesOf(left));
    } catch (error) {
        throw notFreed.because(`${machine.name()}: the fetched images nothing uses`, error);
    }
    return await after(context, machine, gone);
}
