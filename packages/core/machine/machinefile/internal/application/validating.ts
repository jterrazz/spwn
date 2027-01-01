import { byBytes } from '../../../../kernel/call/json.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { nearest } from '../../../../kernel/schema/wording.ts';
import type { Refusal, Validated, Validation } from '../../contract/documents.ts';
import { InvalidFor } from '../../contract/invalid.ts';
import { badFile, invalid, keyRefused, unknownKey } from '../../contract/modes.ts';
import type { Declared } from '../domain/machinefile.ts';
import { errorOf } from './planning.ts';
import type { Owners } from './planning.ts';
import { retiredOf } from './retired.ts';

// value: a failure as a person reads it in a validation: its sentence, then what it is about, never its code; an error
// that is no failure by its own words.
export function worded(error: unknown): string {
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

// value: what is wrong with one key of a file: nothing owns it, or its owner does not read its document.
function keyRefusal(
    key: string,
    text: string,
    owners: Pick<Owners, 'owned' | 'owner'>,
): readonly Refusal[] {
    const owner = owners.owner(key);
    if (owner === undefined) {
        return [{ place: key, says: stranger(key, owners.owned), write: unknownKey.repair }];
    }
    const said = owner.accepts?.(text);
    return said === undefined
        ? []
        : [{ place: key, says: worded(said), write: held(said)?.mode.repair ?? keyRefused.repair }];
}

// value: what a validation says of one file: the file that cannot be read, as one refusal of the whole, then each key
// nothing owns and each document its owner does not read, with what to write instead; and what it holds that does nothing.
async function validated(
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
        refused.push(...keyRefusal(key, declared.get(key) ?? '', owners));
    }
    const notices = retiredOf(declared);
    return { file, refused, ...(notices.length === 0 ? {} : { notices }) };
}

// value: why a plan is refused: the key whose owner refuses it, or the whole file.
function planRefusal(error: unknown): Refusal {
    const failure = held(error);
    if (failure?.mode.code !== keyRefused.code) {
        return { place: '', says: worded(error), write: failure?.mode.repair ?? badFile.repair };
    }
    const cause = failure.unwrap();
    const says = cause === undefined ? failure.subject : worded(cause);
    return { place: failure.subject, says, write: held(cause)?.mode.repair ?? keyRefused.repair };
}

// value: the refusal of the key whose owner refuses the plan of a file; none when it plans, or when the plan is refused
// for something else than a key.
async function planRefused(plan: () => Promise<unknown>): Promise<readonly Refusal[]> {
    try {
        await plan();
        return [];
    } catch (error) {
        return held(error)?.mode.code === keyRefused.code ? [planRefusal(error)] : [];
    }
}

type Asked = {
    readonly plan: (file: string) => Promise<unknown>;
    readonly read: (file: string) => Promise<Declared>;
};

// value: everything that leaves a file with no plan: what its keys refuse, or, when every owner reads it, whatever its
// plan is refused for.
export async function refusals(
    file: string,
    owners: Pick<Owners, 'owned' | 'owner'>,
    asked: Asked,
): Promise<readonly Refusal[]> {
    const { refused } = await validated(file, asked.read, owners);
    if (refused.length > 0) {
        return refused;
    }
    try {
        await asked.plan(file);
        return [];
    } catch (error) {
        return [planRefusal(error)];
    }
}

// value: what to do about a validation refused: what each cause says of itself, once, and to write the keys right only
// when a key is what is wrong.
function repairOf(files: readonly Validated[]): string {
    const all = new Set(files.flatMap((one) => one.refused.map((no) => no.write)));
    const causes = [...all].filter((one) => one !== unknownKey.repair && one !== keyRefused.repair);
    return causes.length === all.size ? causes.join('; ') : [...causes, invalid.repair].join('; ');
}

// invariant: a validation reads each file the words name where its word says, the project or the Library; a file every
// owner reads is then planned as a plan reads it, and a key its owner refuses there is said too; a plan refused for
// another reason than a key is no word on the file. Any file refused refuses the validation, `machinefile.invalid`, its
// refusals said in its subject.
export async function validation(
    words: null | readonly string[],
    owners: Pick<Owners, 'owned' | 'owner'>,
    asked: Asked,
): Promise<Validation> {
    const files: Validated[] = [];
    for (const file of words ?? []) {
        const one = await validated(file, asked.read, owners);
        const planning = async (): Promise<unknown> => await asked.plan(file);
        files.push(
            one.refused.length === 0 ? { ...one, refused: await planRefused(planning) } : one,
        );
    }
    const said = files.flatMap((one) =>
        one.refused.map((no) => `${one.file}${no.place === '' ? '' : `: ${no.place}`}: ${no.says}`),
    );
    if (said.length > 0) {
        throw new InvalidFor(repairOf(files)).of(said.join('; '));
    }
    return { valid: true, files };
}
