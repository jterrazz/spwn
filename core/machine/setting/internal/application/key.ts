import type { Carried, Prepared, Removal } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { writes, writesUnknown } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Block } from '../../../../plugin/block.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { badValue, notApplied } from '../../contract/errors.ts';
import { accept } from '../domain/setting.ts';
import { here, stepsOf } from './settings.ts';
import type { Settings } from './settings.ts';

// value: one setting a plan of the key changes: the value it is set to, or none when it is taken back.
type Pending = {
    readonly does: string;
    readonly name: string;
    readonly set: boolean;
    readonly value: string;
};

function blocked(blocks: readonly Block[]): readonly string[] {
    return [...new Set(blocks.map((block) => block.file))];
}

function stepped(steps: readonly Step[]): readonly [readonly string[], string] {
    const files = new Set<string>();
    for (const step of steps) {
        const [why, unknown] = step.unknown();
        if (unknown) {
            return [[], why];
        }
        for (const file of step.files()) {
            files.add(file);
        }
    }
    return [[...files], ''];
}

function blocksOf(
    given: Effect,
    value: string,
    refused: (error: unknown) => Error,
): readonly Block[] {
    try {
        return given.blocks?.(value) ?? [];
    } catch (error) {
        throw refused(error);
    }
}

// value: the files a value of a setting writes: the files of its blocks, or of its steps; none for a value kept alone.
// A value refused is refused here, as `settings set` refuses it.
function writing(
    given: Effect | undefined,
    value: string,
    kept: () => void,
): readonly [readonly string[], string] {
    if (given === undefined) {
        kept();
        return [[], ''];
    }
    if (given.blocks !== undefined) {
        return [
            blocked(
                blocksOf(given, value, (error) =>
                    badValue.because(`${given.name}=${value}`, error),
                ),
            ),
            '',
        ];
    }
    return stepped(stepsOf(given, value));
}

// value: the files taking a setting back writes: the files of the blocks its kept value wrote, or of its undo.
function undoes(given: Effect | undefined, last: string): readonly [readonly string[], string] {
    if (given === undefined) {
        return [[], ''];
    }
    if (given.blocks !== undefined) {
        return [
            blocked(blocksOf(given, last, (error) => notApplied.because(given.name, error))),
            '',
        ];
    }
    return stepped(given.undo);
}

function shown(
    does: string,
    run: readonly string[],
    [files, unknown]: readonly [readonly string[], string],
): Step {
    return unknown === '' ? writes(does, run, ...files) : writesUnknown(does, run, unknown);
}

// value: the names a document of the key lists: the settings it sets.
export function named(wanted: Readonly<Record<string, string>>): readonly string[] {
    return Object.keys(wanted).toSorted();
}

function failure(error: unknown): Error {
    return error instanceof Error ? error : new Error(String(error));
}

// invariant: the key `settings` of a Machinefile changes a setting through the path of `settings set` and `settings
// unset` alone: a value refused there refuses the whole plan before anything runs, a setting that changes files of
// This Mac is refused there as `settings set` refuses it, and a block lands between its markers as `settings set` lands
// it. A setting whose kept value is the one the file says plans nothing. Each setting is one step of the plan, the
// files it writes named. Asked to take back, only a setting whose value this Mac keeps for the machine is taken back,
// as `settings unset` takes it back: a block is taken only while it is still exactly Spwn's.
export async function prepare(
    settings: Settings,
    machine: Machine,
    wanted: Readonly<Record<string, string>> | undefined,
    gone: readonly string[],
): Promise<Prepared> {
    const [steps, setting] = await setsOf(settings, machine, wanted ?? {});
    const [removes, taking] = await removalsOf(settings, machine, gone);
    const changes = [...setting, ...taking];
    return {
        carry: async (context) => await carried(settings, { context, machine }, changes),
        removes,
        steps,
    };
}

async function setsOf(
    settings: Settings,
    machine: Machine,
    wanted: Readonly<Record<string, string>>,
): Promise<readonly [readonly Step[], readonly Pending[]]> {
    const steps: Step[] = [];
    const changes: Pending[] = [];
    for (const name of named(wanted)) {
        const value = wanted[name] ?? '';
        const [given, declared] = await settings.find(name);
        here(machine, given);
        const [last, held] = await settings.kept(machine.name(), name);
        if (held && last === value) {
            continue;
        }
        const files = writing(given, value, () => {
            accept(declared, value);
        });
        const change: Pending = { does: `set ${name} to ${value}`, name, set: true, value };
        steps.push(shown(change.does, ['settings', 'set', name, value], files));
        changes.push(change);
    }
    return [steps, changes];
}

async function removalsOf(
    settings: Settings,
    machine: Machine,
    gone: readonly string[],
): Promise<readonly [readonly Removal[], readonly Pending[]]> {
    const removes: Removal[] = [];
    const changes: Pending[] = [];
    for (const name of gone) {
        const [given] = await settings.find(name);
        const [last, held] = await settings.kept(machine.name(), name);
        if (!held) {
            continue;
        }
        here(machine, given);
        const change: Pending = { does: `take back ${name}`, name, set: false, value: '' };
        removes.push({
            item: name,
            steps: [shown(change.does, ['settings', 'unset', name], undoes(given, last))],
        });
        changes.push(change);
    }
    return [removes, changes];
}

// value: where the key carries its plan out: the context of the act, and the machine it acts on.
type On = { readonly context: Context; readonly machine: Machine };

async function carriedOne(
    settings: Settings,
    { context, machine }: On,
    change: Pending,
): Promise<string> {
    if (change.set) {
        const applied = await settings.set(context, machine, {
            name: change.name,
            value: change.value,
        });
        return applied.effect;
    }
    const cleared = await settings.unset(context, machine, { name: change.name });
    return cleared.effect;
}

async function carried(
    settings: Settings,
    on: On,
    changes: readonly Pending[],
): Promise<readonly [readonly Carried[], Error | undefined]> {
    const done: Carried[] = [];
    for (const change of changes) {
        try {
            done.push({ does: change.does, output: await carriedOne(settings, on, change) });
        } catch (error) {
            return [done, failure(error)];
        }
    }
    return [done, undefined];
}
