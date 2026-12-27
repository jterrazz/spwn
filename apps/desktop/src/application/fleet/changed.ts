// value: one way the real plan of a computer parts from the one shown: its kind and what it is about, as the engine
// value: says them, empty from an engine that says neither, and the engine's whole sentence.
export type Change = { readonly kind: string; readonly about: string; readonly says: string };

type Named = (about: string) => string;

// invariant: one edit is one thing to a person, however many rows it gives; the first of these kinds says it best.
const SAID: readonly (readonly [string, (name: string) => string])[] = [
    ['press', () => 'Spwn can no longer tie this computer to what you approved.'],
    ['target', () => 'The computer is not the system you were shown.'],
    ['added', (name) => `${name} was not on the list.`],
    ['source', (name) => `${name} was edited since.`],
    ['command', (name) => `${name} would be set up another way.`],
    ['version', (name) => `${name} is at another version.`],
    ['order', (name) => `${name} would come at another moment.`],
];

function sentence(rows: readonly Change[], named: Named): string | undefined {
    const [first] = rows;
    const said = SAID.find(([kind]) => rows.some((row) => row.kind === kind));
    return said && first ? said[1](named(first.about)) : first?.says;
}

// value: what changed, one plain sentence a thing, and none when the engine says no kind.
export function changesSaid(changes: readonly Change[], named: Named): readonly string[] {
    if (changes.every(({ kind }) => kind === '')) {
        return [];
    }
    const things = Map.groupBy(changes, ({ about, says }) => about || says);
    return [...new Set([...things.values()].flatMap((rows) => sentence(rows, named) ?? []))];
}
