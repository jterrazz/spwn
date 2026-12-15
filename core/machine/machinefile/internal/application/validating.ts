import { byBytes } from '../../../../kernel/call/json.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Refusal, Validated } from '../../contract/documents.ts';
import { badFile, keyRefused, unknownKey } from '../../contract/modes.ts';
import type { Declared } from '../domain/machinefile.ts';
import { errorOf } from './planning.ts';
import type { Owners } from './planning.ts';

// value: what a validation says of one file: the file that cannot be read, as one refusal of the whole, then each key
// nothing owns and each document its owner does not read, with what to write instead.
export async function validated(
    file: string,
    read: (file: string) => Promise<Declared>,
    owners: Pick<Owners, 'owner'>,
): Promise<Validated> {
    const refused: Refusal[] = [];
    let declared: Declared = new Map();
    try {
        declared = await read(file);
    } catch (error) {
        const failure = held(error);
        const says = errorOf(failure ?? error).message;
        refused.push({ place: '', says, write: failure?.mode.repair ?? badFile.repair });
    }
    for (const key of [...declared.keys()].toSorted(byBytes)) {
        const owner = owners.owner(key);
        const said = owner?.accepts?.(declared.get(key) ?? '');
        if (owner === undefined) {
            refused.push({ place: key, says: unknownKey.when, write: unknownKey.repair });
        } else if (said !== undefined) {
            refused.push({ place: key, says: said.message, write: keyRefused.repair });
        }
    }
    return { file, refused };
}
