import type { Call } from '../../../../application/fleet/model.ts';
import { list, text } from '../../../../application/fleet/viewed.ts';
import type { Asking } from './asking.ts';
import type { Known } from './placed.ts';

function counted(call: Call, names: readonly string[]): boolean {
    return (
        names.length <= 3 &&
        String(names.length) === call.inputs.count &&
        names[0] === call.inputs.name &&
        new Set(names).size === names.length
    );
}

// invariant: a typed image ties a computer to no preview, and each creation of a press has a word of its own.
function tiedTo(call: Call, names: readonly string[]): readonly string[] | undefined {
    if (call.inputs.preview === undefined) {
        return [];
    }
    const own = new Set(list(call, 'presses')).size === names.length;
    return own && call.inputs.image === undefined ? ['preview', 'presses'] : undefined;
}

// invariant: machines.create takes a new name, its source and explicit overrides, on the local engine with no target.
export function creating(
    call: Call,
    known: Known,
    given: (call: Call, keys: readonly string[]) => boolean,
): readonly Asking[] | undefined {
    const here = known.devices?.find((one) => one.local);
    const names = list(call, 'names');
    const key = call.inputs.from === undefined ? 'image' : 'from';
    const tied = tiedTo(call, names);
    const options = ['image', 'cpus', 'memory', 'disk'].filter(
        (one) => one !== key && call.inputs[one] !== undefined,
    );
    if (
        tied === undefined ||
        !given(call, ['count', key, 'name', 'names', 'on', ...options, ...tied]) ||
        options.some((one) => typeof call.inputs[one] !== 'string') ||
        here === undefined ||
        here.id !== call.inputs.on ||
        here.reach !== 'ok' ||
        !counted(call, names) ||
        typeof call.inputs[key] !== 'string'
    ) {
        return undefined;
    }
    return names.map((name, index) => ({
        call: call.name,
        input: {
            [key]: text(call, key),
            name,
            ...Object.fromEntries(options.map((one) => [one, text(call, one)])),
            ...(tied.length > 0
                ? { preview: text(call, 'preview'), press: list(call, 'presses')[index] ?? '' }
                : {}),
        },
        said: name,
        target: '',
        word: 'yes',
    }));
}
