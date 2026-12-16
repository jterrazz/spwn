import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { targeted } from '../../../../kernel/confirmation/context.ts';
import { badLevel, levelUnwatched, storeFailed } from '../../contract/errors.ts';
import type { Scope } from '../../contract/settings.ts';
import { valueOf } from './key.ts';

export function watched(context: Context): void {
    if (isWithheld(context)) {
        throw levelUnwatched.of('settings');
    }
}

export function scopeOf(context: Context, machine: Machine, input: Scope): string | undefined {
    const all = input.all === 'true';
    const withMachines = input['with-machines'] === 'true';
    if (!all && !withMachines) {
        return undefined;
    }
    watched(context);
    if (machine.name() !== thisMac || (all && (withMachines || targeted(context)))) {
        throw badLevel.of(input.name);
    }
    return all ? 'all' : 'with';
}

export function wanted(raw: string, name: string): string | undefined {
    if (raw === '') {
        return undefined;
    }
    const map: unknown = JSON.parse(raw);
    if (typeof map !== 'object' || map === null || Array.isArray(map)) {
        throw storeFailed.of(name);
    }
    if (!Object.hasOwn(map, name)) {
        return undefined;
    }
    return valueOf(Reflect.get(map, name) ?? '')[0];
}
