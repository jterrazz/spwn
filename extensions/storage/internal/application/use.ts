import { thisMac } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { fetchedImages } from '../../contract/acts.ts';
import type { FolderInput } from '../../contract/storage.ts';
import { emptiedOn, looking } from '../domain/clearing.ts';
import { usedBy, useOf } from '../domain/using.ts';
import type { Use } from '../domain/using.ts';
import { chosen } from './chosen.ts';
import { asked } from './disk.ts';
import type { Bound } from './gateway/bound.ts';
import { listedOf, sizeOfImage } from './left.ts';

const unknown: Use = { known: false, names: [] };

// value: who uses the folders a cleanup is about to empty, said to the person who is asked.
export class InUse {
    readonly #bound: Bound;

    constructor(bound: Bound) {
        this.#bound = bound;
    }

    // invariant: a free the machine would refuse is refused here, before anyone is asked for a yes and before anything is
    // looked at: a folder that is not `.cache`, and on This Mac a free with none typed.
    readonly asking = async (
        context: Context,
        machine: Machine,
        input: FolderInput,
    ): Promise<string> => {
        if (input.folder === fetchedImages) {
            const left = await listedOf(context, machine);
            const going = left.filter((one) => one.ours);
            return going.length === 0
                ? 'none that Spwn fetched is left'
                : going.map((one) => `${one.source}: ${sizeOfImage(one)}`).join('; ');
        }
        const says = await this.#said(context, machine, chosen(machine, input));
        return says.join('; ');
    };

    readonly planned = async (context: Context, machine: Machine): Promise<readonly string[]> =>
        await this.#said(context, machine, emptiedOn(machine.name() === thisMac));

    // invariant: a look that fails, or is not answered in time, never stops the question: the person is told that it is
    // not known. The folders nobody can tell of are said in one sentence.
    async #said(
        context: Context,
        machine: Machine,
        folders: readonly string[],
    ): Promise<readonly string[]> {
        const says: string[] = [];
        const untold: string[] = [];
        for (const [folder, use] of await this.#looked(context, machine, folders)) {
            if (use.names.length === 0 && !use.known) {
                untold.push(folder);
            } else {
                says.push(usedBy(use, folder));
            }
        }
        const last = untold.length === 0 ? '' : usedBy(unknown, untold.join(', '));
        return [...says, last].filter((one) => one !== '');
    }

    async #looked(
        context: Context,
        machine: Machine,
        folders: readonly string[],
    ): Promise<readonly (readonly [string, Use])[]> {
        const [bounded, passed] = this.#bound(context);
        const looks: (readonly [string, Use])[] = [];
        for (const folder of folders) {
            let use = unknown;
            try {
                const home = await asked(bounded, machine);
                const ran = await machine.run(bounded, ...looking(home, folder));
                use = ran.exit === 0 && !passed() ? useOf(ran.output) : unknown;
            } catch {
                use = unknown;
            }
            looks.push([folder, use]);
        }
        return looks;
    }
}
