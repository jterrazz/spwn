import { stands } from '../../../../extension/filed.ts';
import type { Key } from '../../../../extension/key.ts';
import { ordered, waiting } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import type { Owners } from './planning.ts';

// value: the names a plan reads: the ones the file holds; the keys whose absence means none; and the ones it left whose
// key still answers for what it kept or installed (`left`).
function namesOf(
    declared: Declared,
    owners: Owners,
    left: (key: Key) => boolean,
): readonly string[] {
    const names = ordered([...declared.keys()], owners.owned);
    const more = owners.keys.filter(
        (key) => !names.includes(key.name) && (stands(key) || left(key)),
    );
    return [...names, ...more.map((key) => key.name)];
}

// invariant: what a machine may do is read before what is done to it: the keys whose absence means none come first, as
// the program lists them; the others follow in the order of their names, each after the keys it waits on.
export function readNames(
    declared: Declared,
    owners: Owners,
    left: (key: Key) => boolean,
): readonly string[] {
    const names = waiting(namesOf(declared, owners, left), owners.waits);
    const first = owners.keys.filter(stands).map((key) => key.name);
    return [...first, ...names.filter((name) => !first.includes(name))];
}
