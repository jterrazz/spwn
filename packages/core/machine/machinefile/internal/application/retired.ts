import { Key } from '../../../../extension/key.ts';

// value: the key older files still hold: the hour an engine once applied them at. Nothing applies a file by itself now.
const updateAt = 'update-at';

// value: what a validation says of a file that still holds it.
const updateAtSaid =
    '`update-at` does nothing now, so you can delete it: a machine changes only when you apply its file';

// invariant: a file that still holds the key keeps its plan and its apply: any value is accepted, and none does anything.
// The brick adds the key itself, unless the program gave one of that name.
export function retiredKeys(given: readonly Key[]): readonly Key[] {
    return given.some((key) => key.name === updateAt)
        ? []
        : [new Key({ name: updateAt, plan: async () => await Promise.resolve([]) })];
}

// value: what a validation says of the retired keys a file holds, none when it holds none.
export function retiredOf(declared: ReadonlyMap<string, string>): readonly string[] {
    return declared.has(updateAt) ? [updateAtSaid] : [];
}
