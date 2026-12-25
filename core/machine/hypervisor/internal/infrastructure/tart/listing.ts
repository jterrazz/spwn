import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Guest } from '../../../contract/hypervisor.ts';
import { stalled } from '../../../contract/modes.ts';
import type { Runs } from './run.ts';
import { absent } from './said.ts';
import { listed, stampOf, takesOf } from './system.ts';

// value: how many lists after one that hung are read from the folder of the guests, so an act that looks several times
// waits for one hung list and no more.
const mistrust = 10;

// value: the megabytes of a gigabyte, rounded so a disk is never said smaller than it is.
const gigabyte = 950;

const guests = `${machines}/vms`;

// value: whether a guest runs, from the lock `tart run` holds on its configuration, which is what `tart list` reads
// too; none for a folder that holds no configuration.
async function runs(context: Context, files: Files, name: string): Promise<boolean | undefined> {
    try {
        const stamp: unknown = JSON.parse((await stampOf(context, files, name)) ?? '[]');
        const writer: unknown = Array.isArray(stamp) ? stamp.at(3) : undefined;
        if (typeof writer !== 'number') {
            throw new TypeError(`${name}: its lock could not be read`);
        }
        return writer !== 0;
    } catch (error) {
        if (absent(error)) {
            return undefined;
        }
        throw error;
    }
}

// value: the guests as `tart` lists them.
// invariant: a list that hangs is no reason to hold an act on a machine whose state can be told: the folder of the
// guests and the lock of each say who is there and who runs. What they cannot say whole is never guessed: the hung
// list is the answer then. The size a guest was given is the one last listed, or what its disk takes when none was.
export class Listing {
    readonly #runs: Runs;
    #last: readonly Guest[] = [];
    #mistrusted = 0;

    constructor(runner: Runs) {
        this.#runs = runner;
    }

    async guests(context: Context): Promise<readonly Guest[]> {
        if (this.#mistrusted > 0) {
            this.#mistrusted -= 1;
            const read = await this.#read(context);
            if (read !== undefined) {
                return read;
            }
        }
        try {
            const ran = await this.#runs.ask(context, '', ['list', '--format', 'json']);
            this.#last = listed(ran.output);
            return this.#last;
        } catch (error) {
            if (held(error)?.mode.code !== stalled.code) {
                throw error;
            }
            this.#mistrusted = mistrust;
            const instead = await this.#read(context);
            if (instead === undefined) {
                throw error;
            }
            return instead;
        }
    }

    async #read(context: Context): Promise<readonly Guest[] | undefined> {
        const { files } = this.#runs;
        if (files === undefined) {
            return undefined;
        }
        try {
            const found: Guest[] = [];
            const names = await files.list(context, guests);
            for (const name of names.filter((one) => !one.startsWith('.')).toSorted()) {
                const running = await runs(context, files, name);
                if (running !== undefined) {
                    const taken = await takesOf(context, files, name);
                    const known = this.#last.find((one) => one.name === name);
                    const disk = known?.disk ?? Math.ceil((taken ?? 0) / gigabyte);
                    found.push({ disk, name, running, ...(taken === undefined ? {} : { taken }) });
                }
            }
            return found;
        } catch {
            return undefined;
        }
    }
}

// value: the bytes every clone under way has put on the disk so far, in the folder `tart` makes a machine in before it
// gives it its name; none when it cannot be read.
export async function fetchedIn(
    context: Context,
    files: Files | undefined,
): Promise<number | undefined> {
    if (files?.fileTakes === undefined) {
        return undefined;
    }
    const at = `${machines}/tmp`;
    let bytes = 0;
    try {
        for (const name of await files.list(context, at)) {
            const disk = `${at}/${name}/disk.img`;
            bytes += (await files.fileTakes(context, disk).catch(() => 0)) ?? 0;
        }
    } catch {
        return undefined;
    }
    return bytes;
}
