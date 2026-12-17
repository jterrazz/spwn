import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { targeted } from '../../../../kernel/confirmation/context.ts';
import {
    adminStep,
    badLevel,
    badValue,
    levelUnwatched,
    storeFailed,
} from '../../contract/errors.ts';
import type { Scope } from '../../contract/settings.ts';
import { accept } from '../domain/setting.ts';
import { valueOf } from './key.ts';
import { stepsOf } from './settings.ts';
import type { Settings } from './settings.ts';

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

export async function checkPublic(settings: Settings, name: string, value?: string): Promise<void> {
    const [effect, declared] = await settings.visible(name);
    if (declared.hidden === true) {
        throw badLevel.of(name);
    }
    if (effect?.admin === true) {
        throw adminStep.of(name);
    }
    if (value === undefined) {
        return;
    }
    if (effect === undefined) {
        accept(declared, value);
        return;
    }
    if (
        stepsOf(effect, value).some((step) => step.root()) ||
        effect.undo.some((step) => step.root())
    ) {
        throw adminStep.of(name);
    }
    try {
        effect.blocks?.(value);
    } catch {
        throw badValue.of(name);
    }
}
