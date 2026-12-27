import type { Context, Machine } from '@spwn/core/extension';

import { fetchedImages } from '../../contract/acts.ts';
import type { FolderInput, PluginInput } from '../../contract/storage.ts';
import { unreadable } from '../../contract/storage.ts';
import { leftBy, looking, notThere, within } from '../domain/clearing.ts';
import { sizeSaid, unread } from '../domain/disk.ts';
import type { Sized } from '../domain/disk.ts';
import { usedBy, useOf } from '../domain/using.ts';
import { erasable, markOf, movable } from './acts.ts';
import { chosen } from './chosen.ts';
import { asked } from './disk.ts';
import type { Disk } from './disk.ts';
import { foretoldImages } from './left.ts';

type Plan = {
    readonly seen?: string;
    readonly steps: readonly string[];
    readonly writes: readonly string[];
};

const rest = 'Keep everything else in the home, and stop nothing';

// value: what a free, an erase and a move would do. Each is judged by what judges the act itself, and only looks: a
// folder is sized and looked at, and nothing is removed, moved, stopped or started.
export class Foretold {
    readonly #disk: Disk;

    constructor(disk: Disk) {
        this.#disk = disk;
    }

    // invariant: a folder the free would leave is said with why, as the free itself would refuse it.
    readonly free = async (
        context: Context,
        machine: Machine,
        input: FolderInput,
    ): Promise<Plan> => {
        if (input.folder === fetchedImages) {
            const { steps: said, ...images } = await foretoldImages(context, machine);
            return { ...images, steps: [...said, rest] };
        }
        const folders = chosen(machine, input);
        const home = await asked(context, machine);
        const seen = await markOf(context, machine, folders);
        const steps: string[] = [];
        const writes: string[] = [];
        for (const folder of folders) {
            const path = within(home, folder);
            const on = `${path} on ${machine.name()}`;
            const ran = await looked(context, machine, looking(home, folder));
            if (ran.exit !== 0) {
                steps.push(`Leave ${on}: ${leftBy(ran.exit)}, so the free fails`);
            } else if (ran.output.trim() === notThere) {
                steps.push(`Find nothing to empty at ${on}`);
            } else {
                const size = sizeSaid(await this.#disk.sized(context, machine, path));
                const use = usedBy(useOf(ran.output), 'it');
                steps.push(`Empty ${on}: ${size}${use === '' ? '' : `; ${use}`}`);
                writes.push(path);
            }
        }
        return { ...(seen === '' ? {} : { seen }), steps: [...steps, rest], writes };
    };

    readonly erase = async (
        context: Context,
        machine: Machine,
        input: PluginInput,
    ): Promise<Plan> => {
        const { folders: there, seen } = await erasable(context, machine, input);
        const folders = there.map((one) => one.folder);
        const steps: string[] = [];
        for (const folder of folders) {
            const size = sizeSaid(await this.#sized(context, machine, folder));
            steps.push(`Delete ${folder} in the home of ${machine.name()}: ${size}`);
        }
        const none = `Find nothing of ${input.plugin} in the home of ${machine.name()}`;
        return { seen, steps: [...(steps.length === 0 ? [none] : steps), rest], writes: folders };
    };

    readonly move = async (
        context: Context,
        machine: Machine,
        input: PluginInput,
    ): Promise<Plan> => {
        const { from, seen, to } = await movable(context, machine, input);
        const size = sizeSaid(await this.#sized(context, machine, from));
        return {
            ...(seen === '' ? {} : { seen }),
            steps: [
                `Copy ${from} to ${to} in the home of ${machine.name()}: ${size}`,
                `Check each file at ${to}, then delete ${from}`,
                rest,
            ],
            writes: [to, from],
        };
    };

    // invariant: a machine that names no home still erases and moves through its door, so its size alone is not known.
    async #sized(context: Context, machine: Machine, folder: string): Promise<Sized> {
        let home: string;
        try {
            home = await asked(context, machine);
        } catch {
            return unread;
        }
        return await this.#disk.sized(context, machine, within(home, folder));
    }
}

async function looked(
    context: Context,
    machine: Machine,
    argv: readonly string[],
): Promise<{ readonly exit: number; readonly output: string }> {
    try {
        return await machine.run(context, ...argv);
    } catch (error) {
        throw unreadable.because(machine.name(), error);
    }
}
