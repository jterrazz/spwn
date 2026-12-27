import { keyRefused } from '../../contract/modes.ts';
import { ordered } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import type { Owners } from './planning.ts';

// invariant: a file a machine is to follow is read as `follow` reads it, and each key's owner accepts what it
// declares, with no machine in mind: a key nothing owns is `machinefile.unknown-key`, a document its owner does not
// read `machinefile.key-refused` by the key, so a machine made to follow it is made only when it can.
export function followable(declared: Declared, owners: Owners): Declared {
    for (const key of ordered([...declared.keys()], owners.owned)) {
        const said = owners.owner(key)?.accepts?.(declared.get(key) ?? '');
        if (said !== undefined) {
            throw keyRefused.because(key, said);
        }
    }
    return declared;
}
