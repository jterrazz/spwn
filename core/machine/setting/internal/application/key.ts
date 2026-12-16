import type { AsRoot, Carried, Prepared, Removal } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isGiven } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { writes, writesUnknown } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Block } from '../../../../plugin/block.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { restartOf } from '../../../../plugin/restart.ts';
import { badValue, notApplied } from '../../contract/errors.ts';
import { accept } from '../domain/setting.ts';
import { here, stepsOf } from './settings.ts';
import type { Settings } from './settings.ts';

// value: the admin steps and the restarts among steps, each shown beside its setting, an admin step with its exact
// command, so the plan names it before the one authorization (ADR-027).
function besideOf(steps: readonly Step[]): readonly [admin: Step[], restarts: Step[]] {
    return [
        steps.filter((step) => step.root()),
        steps.filter((step) => restartOf(step) !== undefined),
    ];
}

// value: one setting a plan of the key changes: the value it is set to, or none when it is taken back.
type Pending = {
    readonly admin: readonly Step[];
    readonly does: string;
    readonly restarts: readonly Step[];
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
export function named(wanted: Readonly<Record<string, unknown>>): readonly string[] {
    return Object.keys(wanted).toSorted();
}

// value: a text as it is, and a list or a map, which only an effect reads, as its JSON with its keys sorted.
export function valueOf(value: unknown): readonly [text: string, structured: boolean] {
    return typeof value === 'string' ? [value, false] : [sortedJson(value), true];
}

function sortedJson(value: unknown): string {
    if (Array.isArray(value)) {
        return `[${value.map(sortedJson).join(',')}]`;
    }
    if (typeof value === 'object' && value !== null) {
        return `{${Object.entries(value)
            .toSorted(([one], [other]) => (one < other ? -1 : 1))
            .map(([key, held]) => `${JSON.stringify(key)}:${sortedJson(held)}`)
            .join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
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
    wanted: Readonly<Record<string, unknown>> | undefined,
    gone: readonly string[],
): Promise<Prepared> {
    const [steps, setting] = await setsOf(settings, machine, wanted ?? {});
    const [removes, taking] = await removalsOf(settings, machine, gone);
    const changes = [...setting, ...taking];
    return {
        carry: async (context, root) => {
            const all = [...steps, ...removes.flatMap((one) => one.steps)];
            const byDay =
                all.find((step) => restartOf(step) !== undefined) ??
                all.find((step) => step.root());
            if (byDay !== undefined && !isGiven(context)) {
                const [what, how] = byDay.root()
                    ? ['an admin step', 'names']
                    : ['a restart', 'shows'];
                return [
                    [],
                    notApplied.of(
                        `${byDay.does()}: ${what} runs only on the word given to the day's apply of the plan that ${how} it, which the night never gives`,
                    ),
                ];
            }
            return await carried(settings, { context, machine, root }, changes);
        },
        removes,
        steps,
    };
}

async function setsOf(
    settings: Settings,
    machine: Machine,
    wanted: Readonly<Record<string, unknown>>,
): Promise<readonly [readonly Step[], readonly Pending[]]> {
    const steps: Step[] = [];
    const changes: Pending[] = [];
    for (const name of named(wanted)) {
        const [value, structured] = valueOf(wanted[name] ?? '');
        const [given, declared] = await settings.find(name);
        if (structured && given === undefined) {
            throw badValue.of(
                `${name}: it holds a list or a map, and only a setting given by code reads one; this one takes a text`,
            );
        }
        here(machine, given);
        const [last, held] = await settings.kept(machine.name(), name);
        if (held && last === value) {
            continue;
        }
        const files = writing(given, value, () => {
            accept(declared, value);
        });
        const [admin, restarts] = besideOf(given?.set === undefined ? [] : stepsOf(given, value));
        const change: Pending = {
            admin,
            does: `set ${name} to ${value}`,
            name,
            restarts,
            set: true,
            value,
        };
        steps.push(
            shown(change.does, ['settings', 'set', name, value], files),
            ...change.admin,
            ...change.restarts,
        );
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
        const [admin, restarts] = besideOf(given?.blocks === undefined ? (given?.undo ?? []) : []);
        const change: Pending = {
            admin,
            does: `take back ${name}`,
            name,
            restarts,
            set: false,
            value: '',
        };
        removes.push({
            item: name,
            steps: [
                shown(change.does, ['settings', 'unset', name], undoes(given, last)),
                ...change.admin,
                ...change.restarts,
            ],
        });
        changes.push(change);
    }
    return [removes, changes];
}

// value: where the key carries its plan out: the context of the act, the machine it acts on, and the rights of the
// plan an admin step runs through.
type On = { readonly context: Context; readonly machine: Machine; readonly root: AsRoot };

async function carriedOne(
    settings: Settings,
    { context, machine, root }: On,
    change: Pending,
): Promise<string> {
    if (change.set) {
        const applied = await settings.set(
            context,
            machine,
            { name: change.name, value: change.value },
            root,
        );
        return applied.effect;
    }
    const cleared = await settings.unset(context, machine, { name: change.name }, root);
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
            done.push(
                { does: change.does, output: await carriedOne(settings, on, change) },
                ...[...change.admin, ...change.restarts].map((step) => ({
                    does: step.does(),
                    output: '',
                })),
            );
        } catch (error) {
            return [done, failure(error)];
        }
    }
    return [done, undefined];
}
