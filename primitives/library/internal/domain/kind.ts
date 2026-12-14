import { badKind } from '../../contract/modes.ts';

// value: one kind of the Library: the word a file says under `kind:`, and the folder of a source that holds them.
export type Kind = { readonly folder: string; readonly word: string };

// value: the kinds of the Library, closed: four that nest for a machine, and its Machinefile. The kinds of the Agent
// and OS spaces left with those spaces (`DECISIONS "beta 1.0 is the Machine domain alone"`).
export const kinds: readonly Kind[] = [
    { folder: 'images', word: 'image' },
    { folder: 'plugins', word: 'plugin' },
    { folder: 'packs', word: 'pack' },
    { folder: 'templates', word: 'template' },
    { folder: 'machinefiles', word: 'machinefile' },
];

// invariant: a kind is one of the list, by its word or its folder, and any other word is refused.
export function kindOf(written: string): Kind {
    const found = kinds.find((kind) => written === kind.word || written === kind.folder);
    if (found !== undefined) {
        return found;
    }
    throw badKind.of(written);
}

const encoder = new TextEncoder();

// value: the text a new file of a kind starts from: its kind and a summary to write, and nothing it would have to name.
export function starter(kind: Kind): Uint8Array {
    return encoder.encode(`kind: ${kind.word}\nsummary: 'What it is for, in one sentence.'\n`);
}
