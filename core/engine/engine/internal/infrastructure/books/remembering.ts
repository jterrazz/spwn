import type { Extension } from '../../../../../extension/extension.ts';
import type { Store } from '../../../../../kernel/record/record.ts';
import { compose, disk } from '../../../../memory/composition.ts';
import type { Given, Memory, Place } from '../../../../memory/composition.ts';
import type { Held } from '../../../../system/contract/local.ts';
import { lastWords } from './histories.ts';

// value: how the memory is reached in a folder held under the engine's lock: opened to be written, answering what
// closes it; or read with no engine, no folder being none, answering its calls and what closes it.
export type Remembering = {
    readonly recall: (folder: Held | undefined, uid: number) => ReturnType<Memory['recall']>;
    readonly remember: (folder: Held, uid: number) => Promise<() => Promise<void>>;
};

// value: the place the memory opens in: the folder held, and the user it runs as.
function placeOf(folder: Held, uid: number): Place {
    const { here, made, names, path, remove, renamed, stat } = folder;
    return { at: stat, here, made, names, path, remove, renamed, uid };
}

// value: the memory on the disk over the stores handed, told which of the parts' histories a reset leaves.
export function keeping(
    parts: readonly Extension[],
    stores: readonly Store[],
    forgetting: Pick<Given, 'forget'>,
): Memory {
    return compose({ driver: disk, lasting: lastWords(parts), stores, ...forgetting });
}

export function remembering(memory: Memory): Remembering {
    return {
        recall: async (folder, uid) =>
            await memory.recall(folder === undefined ? undefined : placeOf(folder, uid)),
        remember: async (folder, uid) => await memory.open(placeOf(folder, uid)),
    };
}
