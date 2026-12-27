import { declare, kept as keeping, open } from '../../../../kernel/record/record.ts';
import type { Book, Carry, Shelf } from '../../../../kernel/record/record.ts';
import { switchDocument } from '../../contract/switches.ts';
import type { Switch } from '../../contract/switches.ts';
import { store as factsStore } from './facts.ts';

// value: the store of the switches, one row per machine and extension turned by its owner, and
// one per extension chosen for several machines, under a word no machine may bear (`Chosen`); a machine and an
// extension with no row is on. Only the owner can turn one again, so a reset never reaches it.
export const store = declare('extensions.switches', keeping, switchDocument, (key) =>
    key.slice(0, Math.max(0, key.indexOf('/'))),
);

// value: the stores of what the engine keeps by machine for the extensions: the switches, and what each machine says it
// is, which the extensions' adapters resolve on.
export const extensionStores = [store, factsStore];

export function openSwitches(shelf: Shelf): Book<Switch> {
    return open(store, switchDocument, shelf);
}

function kept(machine: string, name: string): string {
    return `${machine}/${name}`;
}

// invariant: a machine renamed takes the switches its owner turned on it: a row keyed under the old name moves to the
// same extension under the new one, and the rows of every other machine stay as they are.
export const carried: Carry = (from, to) => ({
    row: (key, document) => {
        const prefix = `${from}/`;
        return key.startsWith(prefix)
            ? [kept(to, key.slice(prefix.length)), document, true]
            : [key, document, false];
    },
    store: store.name,
});
