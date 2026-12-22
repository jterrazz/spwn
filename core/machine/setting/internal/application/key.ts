import { recording } from '../../../../extension/filed.ts';
import type { Prepared, Removal } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isGiven } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { writes, writesUnknown } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { restartOf } from '../../../../plugin/restart.ts';
import { badValue, notApplied } from '../../contract/errors.ts';
import { accept } from '../domain/setting.ts';
import { Alone } from './alone.ts';
import type { Last, Reviewed } from './blocks.ts';
import { carried } from './carrying.ts';
import type { Pending } from './carrying.ts';
import { managed } from './managed.ts';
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

// invariant: the record of the file keeps the name of a setting that writes managed text, which is all a removal
// reads of it, and never the text; none when no such setting is wanted, and the document is recorded as it is.
async function recordable(
    settings: Settings,
    wanted: Readonly<Record<string, unknown>>,
): Promise<string | undefined> {
    const kept: [string, unknown][] = [];
    let managing = false;
    for (const [name, value] of Object.entries(wanted)) {
        const [given] = await settings.find(name);
        const text = given?.blocks !== undefined;
        managing ||= text;
        kept.push([name, text ? '' : value]);
    }
    return managing ? JSON.stringify(Object.fromEntries(kept)) : undefined;
}

// invariant: the key `settings` of a Machinefile changes a setting through the path of `settings set` and `settings
// unset` alone: a value refused there refuses the whole plan before anything runs, a setting that changes files of
// This Mac is refused there as `settings set` refuses it, and a block lands between its markers as `settings set` lands
// it. A setting whose kept value is the one the file says plans nothing. Each setting is one step of the plan, the
// files it writes named. Asked to take back, only a setting whose value this Mac keeps for the machine is taken back,
// as `settings unset` takes it back: a block is taken only while it is still exactly Spwn's.
type Target = { readonly machine: Machine; readonly context: Context };

export async function prepare(
    settings: Settings,
    target: Target,
    wanted: Readonly<Record<string, unknown>> | undefined,
    gone: readonly string[],
): Promise<Prepared> {
    const alone = new Alone(target.machine.name());
    const [steps, setting] = await setsOf(settings, target, wanted ?? {}, alone);
    const [removes, taking] = await removalsOf(settings, target, gone, alone);
    const changes = [...setting, ...taking];
    const recorded = changes.length === 0 ? undefined : await recordable(settings, wanted ?? {});
    const plan: Prepared = {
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
            const on = { context, machine: target.machine, root };
            const [done, stopped] = await carried(settings, on, changes, alone);
            return [done, alone.failure(stopped)];
        },
        notices: alone.notices,
        removes,
        steps,
    };
    return recorded === undefined ? plan : recording(plan, recorded);
}

function checkValue(name: string, structured: boolean, known: boolean) {
    if (structured && !known) {
        throw badValue.of(
            `${name}: it holds a list or a map, and only a setting given by code reads one; this one takes a text`,
        );
    }
}

// value: one setting as its plan looks at it: its name, its effect, the value kept, and the one asked, none when it is
// taken back.
type Look = {
    readonly given: Effect | undefined;
    readonly last: Last;
    readonly name: string;
    readonly value?: string;
};

type Seen = {
    readonly block?: Step;
    readonly changes?: Reviewed['changes'];
    readonly failing?: Step;
    readonly nothing?: boolean;
};

async function looked(
    settings: Settings,
    { machine, context }: Target,
    { given, last, name, value }: Look,
    alone: Alone,
): Promise<Seen> {
    const nothing = value !== undefined && last.held && last.last === value;
    if (given?.blocks === undefined) {
        return { nothing };
    }
    try {
        const home = await settings.home(context, machine, name);
        const [block, changes] = await managed(
            { context, home, mark: machine.mark },
            given,
            last,
            value,
        );
        return { block, changes, nothing };
    } catch (error) {
        if (nothing) {
            alone.kept(name, error);
            return { nothing };
        }
        return { failing: alone.failing(name, value === undefined ? 'take back' : 'set', error) };
    }
}

async function setsOf(
    settings: Settings,
    { machine, context }: Target,
    wanted: Readonly<Record<string, unknown>>,
    alone: Alone,
): Promise<readonly [readonly Step[], readonly Pending[]]> {
    const steps: Step[] = [];
    const changes: Pending[] = [];
    for (const name of named(wanted)) {
        const [value, structured] = valueOf(wanted[name] ?? '');
        const [given, declared] = await settings.find(name);
        checkValue(name, structured, given !== undefined);
        here(machine, given);
        const [last, held] = await settings.kept(machine.name(), name);
        const seen = await looked(
            settings,
            { context, machine },
            { given, last: { held, last }, name, value },
            alone,
        );
        if (seen.nothing === true) {
            continue;
        }
        if (seen.failing !== undefined) {
            steps.push(seen.failing);
            continue;
        }
        if (given === undefined) {
            accept(declared, value);
        }
        const actions = given?.set === undefined ? [] : stepsOf(given, value);
        const step =
            seen.block ??
            shown(`set ${name} to ${value}`, ['settings', 'set', name, value], stepped(actions));
        const [admin, restarts] = besideOf(actions);
        const change: Pending = {
            admin,
            does: step.does(),
            name,
            restarts,
            reviewed: { changes: seen.changes, held, last },
            set: true,
            value,
        };
        steps.push(step, ...change.admin, ...change.restarts);
        changes.push(change);
    }
    return [steps, changes];
}

async function removalsOf(
    settings: Settings,
    { machine, context }: Target,
    gone: readonly string[],
    alone: Alone,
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
        const actions = given?.blocks === undefined ? (given?.undo ?? []) : [];
        const [admin, restarts] = besideOf(actions);
        const seen = await looked(
            settings,
            { context, machine },
            { given, last: { held, last }, name },
            alone,
        );
        if (seen.failing !== undefined) {
            removes.push({ item: name, steps: [seen.failing] });
            continue;
        }
        const step =
            seen.block ?? shown(`take back ${name}`, ['settings', 'unset', name], stepped(actions));
        const change: Pending = {
            admin,
            does: step.does(),
            name,
            restarts,
            reviewed: { changes: seen.changes, held, last },
            set: false,
            value: '',
        };
        removes.push({
            item: name,
            steps: [step, ...change.admin, ...change.restarts],
        });
        changes.push(change);
    }
    return [removes, changes];
}
