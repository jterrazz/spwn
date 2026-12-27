import { thisMac } from '../../extension/machine.ts';
import { badInput } from '../../kernel/call/call.ts';
import { fold, keys, marshalMap } from '../../kernel/call/json.ts';
import { held as heldOf } from '../../kernel/call/meta.ts';

// value: the host adds this selector and strips it before the extension checks local paths.
export const machine = 'machine';

// value: a document's keys and values as Go decodes it into a map of raw values: the last writing of a key wins, a
// null is no map, and what is no document is an error.
function fieldsOf(raw: string): null | ReadonlyMap<string, string> {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null) {
        return null;
    }
    const written = keys(raw);
    if (written === undefined) {
        throw new TypeError('json: the input is no document');
    }
    return new Map(written.map((one) => [one.key, one.raw]));
}

export function hereOf(names: (raw: string) => boolean): (raw: string) => boolean {
    return (raw) => {
        let fields: null | ReadonlyMap<string, string> = new Map();
        if (raw !== '') {
            try {
                fields = fieldsOf(raw);
            } catch {
                return true;
            }
        }
        const rest =
            fields === null ? 'null' : marshalMap([...fields].filter(([key]) => key !== machine));
        return names(rest);
    };
}

// value: whether a call names no machine.
export function unnamed(raw: string): boolean {
    return heldOf(raw, machine).every((one) => one === 'null');
}

// value: the selector, defaulting to This Mac, and the extension's input without it.
export function split(name: string, raw: string): readonly [string, string] {
    let fields: null | ReadonlyMap<string, string> = new Map();
    if (raw !== '') {
        try {
            fields = fieldsOf(raw);
        } catch (error) {
            throw badInput.because(name, error);
        }
    }
    const given = heldOf(raw, machine);
    if (given.length > 1) {
        throw badInput.of(`${name}: the machine is named twice`);
    }
    const [one] = given;
    let opened = thisMac;
    if (one !== undefined && one !== 'null') {
        const parsed: unknown = JSON.parse(one);
        if (typeof parsed !== 'string') {
            throw badInput.because(name, new TypeError('json: the machine is no text'));
        }
        opened = parsed;
    }
    const rest =
        fields === null
            ? 'null'
            : marshalMap([...fields].filter(([key]) => fold(key) !== fold(machine)));
    return [opened, rest];
}
