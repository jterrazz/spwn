import type { Extension } from '../../../../../extension/extension.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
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

// value: the stores of the bricks whose rows each stand alone, with what is lost when one that cannot be read is set
// aside: what a plugin installed on one machine, a source followed, and the vault's book, whose values stay in the
// keychain.
const alone: NonNullable<Given['lasting']> = [
    {
        loses: 'Spwn no longer knows what that plugin installed on that machine, so it takes none of it away: remove by hand what you do not want there. The other machines and plugins keep theirs',
        store: 'plugins.installs',
    },
    {
        loses: `this computer no longer follows that source, and no other one changes: add it again with \`${program} sources add\`, or open its folder again with \`${program} sources open\``,
        store: 'sources.followed',
    },
    {
        // invariant: a mark of a removal is never set aside: the grants it holds back would stand again.
        instead: (key) =>
            key === 'book'
                ? undefined
                : `\`${program} vault remove ${key.replace(/^removing\./u, '')} --yes\`, which finishes that removal`,
        loses: 'the vault lists no secret and gives none to a machine until you add them again: the values stay in the keychain, and a machine that runs keeps the copies it holds until it stops',
        store: 'vault.book',
    },
];

// value: the memory on the disk over the stores handed, told which of them a reset leaves and sets aside row by row.
export function keeping(
    parts: readonly Extension[],
    stores: readonly Store[],
    forgetting: Pick<Given, 'forget'>,
): Memory {
    return compose({
        driver: disk,
        lasting: [...lastWords(parts), ...alone],
        stores,
        ...forgetting,
    });
}

export function remembering(memory: Memory): Remembering {
    return {
        recall: async (folder, uid) =>
            await memory.recall(folder === undefined ? undefined : placeOf(folder, uid)),
        remember: async (folder, uid) => await memory.open(placeOf(folder, uid)),
    };
}
