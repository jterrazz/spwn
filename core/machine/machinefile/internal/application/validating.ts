import { byBytes } from '../../../../kernel/call/json.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { nearest } from '../../../../kernel/schema/wording.ts';
import type { Refusal, Validated } from '../../contract/documents.ts';
import { badFile, keyRefused, unknownKey } from '../../contract/modes.ts';
import type { Declared } from '../domain/machinefile.ts';
import { errorOf } from './planning.ts';
import type { Owners } from './planning.ts';

// value: a failure as a person reads it in a validation: its sentence, then what it is about, never its code; an error
// that is no failure by its own words.
function worded(error: unknown): string {
    const failure = held(error);
    if (failure === undefined) {
        return errorOf(error).message;
    }
    return failure.subject === '' ? failure.mode.when : `${failure.mode.when}: ${failure.subject}`;
}

// value: an unknown key as a person reads it: the sentence, then the key this build owns that is nearest to it.
function stranger(key: string, owned: readonly string[]): string {
    const near = nearest(key, owned);
    return near === ''
        ? unknownKey.when
        : `${unknownKey.when}; the nearest key it owns is \`${near}\``;
}

// value: what a validation says of one file: the file that cannot be read, as one refusal of the whole, then each key
// nothing owns and each document its owner does not read, with what to write instead.
export async function validated(
    file: string,
    read: (file: string) => Promise<Declared>,
    owners: Pick<Owners, 'owned' | 'owner'>,
): Promise<Validated> {
    const refused: Refusal[] = [];
    let declared: Declared = new Map();
    try {
        declared = await read(file);
    } catch (error) {
        refused.push({
            place: '',
            says: worded(error),
            write: held(error)?.mode.repair ?? badFile.repair,
        });
    }
    for (const key of [...declared.keys()].toSorted(byBytes)) {
        const owner = owners.owner(key);
        const said = owner?.accepts?.(declared.get(key) ?? '');
        if (owner === undefined) {
            refused.push({
                place: key,
                says: stranger(key, owners.owned),
                write: unknownKey.repair,
            });
        } else if (said !== undefined) {
            refused.push({
                place: key,
                says: worded(said),
                write: held(said)?.mode.repair ?? keyRefused.repair,
            });
        }
    }
    return { file, refused };
}
