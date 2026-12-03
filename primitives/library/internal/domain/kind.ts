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

// value: the words of a kind the Library no longer has, each with the words of its refusal: read only to be refused.
export const retired: ReadonlyMap<string, string> = new Map([
    ['kit', 'a kit is a plugin pack now: write `kind: pack`, in `packs/`'],
    ['kits', 'a kit is a plugin pack now: its folder is `packs/`'],
]);

// invariant: a kind is one of the list, by its word or its folder; a retired word is refused with the one it became,
// never read as it.
export function kindOf(written: string): Kind {
    const found = kinds.find((kind) => written === kind.word || written === kind.folder);
    if (found !== undefined) {
        return found;
    }
    const said = retired.get(written);
    if (said !== undefined) {
        throw badKind.of(`${written}: ${said}`);
    }
    throw badKind.of(written);
}

const encoder = new TextEncoder();

// value: the text a new file of a kind starts from: its kind and a summary to write, and nothing it would have to name.
export function starter(kind: Kind): Uint8Array {
    return encoder.encode(`kind: ${kind.word}\nsummary: 'What it is for, in one sentence.'\n`);
}
