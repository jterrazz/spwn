import type { Machine } from '../../../../extension/machine.ts';
import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { screen } from '../../../../kernel/secret/screen.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { SetInput } from '../../contract/settings.ts';
import { accept } from '../domain/setting.ts';
import { placement, said, withdrawal } from './blocks.ts';
import { here, rooted, stepsOf } from './settings.ts';
import type { Settings } from './settings.ts';
import type { Change } from './text.ts';

// value: where a change is foretold: the context of the ask, and the machine.
export type On = { readonly context: Context; readonly machine: Machine };

const longest = 200;

function plain(text: string): boolean {
    return !screen(text)[1] && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text);
}

function showable(value: string): boolean {
    return plain(value) && value.length <= longest;
}

// invariant: a value is shown as it is only when a line can hold it and nothing in it reads as a secret.
export function shown(value: string): string {
    return showable(value) ? JSON.stringify(value) : `a text of ${String(value.length)} characters`;
}

// invariant: the words of a step never show a value its plan hides, whatever the setting wrote in them: the value
// reads as its length there too, and words that still hold a secret or a control character are not shown at all.
function worded(words: string, value: string): string {
    const cleared = showable(value) ? words : words.replaceAll(value, shown(value));
    return plain(cleared)
        ? cleared
        : 'words that are not shown, for they hold a secret or a control character';
}

function keptAt(machine: Machine, name: string): string {
    return `settings.values/${machine.name()}/${name}`;
}

// value: the steps an effect runs, in their own words, and each file they write, or why the files are not known.
function stepped(machine: Machine, steps: readonly Step[], value: string): Plan {
    const unknown = steps.flatMap((step) => {
        const [why, blind] = step.unknown();
        return blind ? [`Which files that writes is not known: ${worded(why, value)}`] : [];
    });
    return {
        steps: [...steps.map((step) => worded(step.does(), value)), ...unknown],
        writes: steps
            .flatMap((step) => step.files())
            .map((file) => `${machine.name()}:${worded(file, value)}`),
    };
}

function blocked(machine: Machine, changes: readonly Change[], how: 'land' | 'take'): Plan {
    const verb = how === 'land' ? 'write the block of' : 'take back the block of';
    return {
        steps: changes.map((one) => said(one, how) ?? `${verb} ${one.block.file}`),
        writes: changes
            .filter((one) => said(one, how) === undefined)
            .map((one) => `${machine.name()}:${one.block.file}`),
    };
}

// invariant: a value foretold is judged as it is when it is set, by the same reads, and refused in the same words; no
// step of it runs, and nothing is kept.
export async function setting(
    settings: Settings,
    { context, machine }: On,
    { name, value }: SetInput,
): Promise<Plan> {
    const [given, declared] = await settings.find(name);
    here(machine, given);
    const [last, held] = await settings.kept(machine.name(), name);
    let does: Plan = { steps: [], writes: [] };
    if (given === undefined) {
        accept(declared, value);
    } else if (given.blocks === undefined) {
        const steps = stepsOf(given, value);
        rooted(name, steps, undefined);
        does = stepped(machine, steps, value);
    } else {
        const home = await settings.home(context, machine, name);
        const changes = await placement({ context, home }, given, value, { held, last });
        does = blocked(machine, changes, 'land');
    }
    const has = held ? shown(last) : 'no value of it';
    const head =
        held && last === value
            ? `Set ${name} again to ${shown(value)} on ${machine.name()}`
            : `Set ${name} to ${shown(value)} on ${machine.name()}, which has ${has}`;
    return { steps: [head, ...does.steps], writes: [keptAt(machine, name), ...does.writes] };
}

export async function taking(
    settings: Settings,
    { context, machine }: On,
    name: string,
): Promise<Plan> {
    const [given] = await settings.find(name);
    here(machine, given);
    rooted(name, given?.undo ?? [], undefined);
    const value = await settings.value(machine, name);
    let does = stepped(machine, given?.undo ?? [], value);
    if (given?.blocks !== undefined) {
        const home = await settings.home(context, machine, name);
        does = blocked(machine, await withdrawal({ context, home }, given, value), 'take');
    }
    const head = `Forget ${name} on ${machine.name()}, which has ${shown(value)}`;
    return { steps: [head, ...does.steps], writes: [keptAt(machine, name), ...does.writes] };
}
