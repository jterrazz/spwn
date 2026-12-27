import type { AsRoot } from '../../../../extension/key.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { adminStep, badValue, notHere } from '../../contract/errors.ts';
import type { SetInput } from '../../contract/settings.ts';
import { accept } from '../domain/setting.ts';
import type { Settings } from './settings.ts';

// invariant: a setting that changes files changes none of This Mac's, but by an effect that says it may (`thisMac`);
// a setting that is a value alone is kept for This Mac as for any machine.
export function here(machine: Machine, given: Effect | undefined): void {
    if (given !== undefined && !given.thisMac && machine.name() === thisMac) {
        throw notHere.of(given.name);
    }
}

// invariant: an admin step runs only through the rights a Machinefile's plan was given for it (`root`), never through
// the handle; a call that holds none, `settings set` or `settings unset`, is refused before any step of the value runs.
export function rooted(name: string, steps: readonly Step[], root: AsRoot | undefined): void {
    if (root === undefined && steps.some((step) => step.root())) {
        throw adminStep.of(name);
    }
}

// value: the steps of a value of an effect set by steps, a value it does not take refused in its words.
export function stepsOf(given: Effect, value: string): readonly Step[] {
    try {
        return given.set?.(value) ?? [];
    } catch (error) {
        throw badValue.because(`${given.name}=${value}`, error);
    }
}

// value: a change judged: the effect it goes through, if any, and the steps it runs.
type Judged = { readonly given: Effect | undefined; readonly steps: readonly Step[] };

// invariant: a set and its plan are judged here alone, in one order, before anything is reached, so what refuses the
// one refuses the other in the same words. A value of managed blocks is judged by the files it lands in, after this.
export async function toSet(
    settings: Pick<Settings, 'find'>,
    machine: Machine,
    { name, value }: SetInput,
    root?: AsRoot,
): Promise<Judged> {
    const [given, declared] = await settings.find(name);
    here(machine, given);
    if (given === undefined) {
        accept(declared, value);
        return { given, steps: [] };
    }
    const steps = given.blocks === undefined ? stepsOf(given, value) : [];
    rooted(name, steps, root);
    return { given, steps };
}

// invariant: an unset and its plan are judged here alone, in one order, before anything is reached.
export async function toUnset(
    settings: Pick<Settings, 'find' | 'value'>,
    machine: Machine,
    name: string,
    root?: AsRoot,
): Promise<Judged & { readonly value: string }> {
    const [given] = await settings.find(name);
    here(machine, given);
    const undo = given?.undo ?? [];
    rooted(name, undo, root);
    const value = await settings.value(machine, name);
    return { given, steps: given?.blocks === undefined ? undo : [], value };
}
