import type { Extension } from '../../../../extension/extension.ts';
import { Key } from '../../../../extension/key.ts';
import type { Removal } from '../../../../extension/key.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Step } from '../../../../extension/vocabulary.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { Effect, said } from '../../../../plugin/plugin.ts';
import { refused } from '../../../host/host.ts';
import { escalates } from '../../../system/composition.ts';
import { escalates as escalating, notAdmin } from '../../../system/contract/errors.ts';
import { appliesTo } from './kinds.ts';
import type { Job } from './life.ts';
import type { Switches } from './switches.ts';

// value: the handle of a part on the machine of that name, scoped by what the part declared.
export type Opened = (part: Extension) => (context: Context, machine: string) => Promise<Machine>;

// value: a check a part gave, as the needs read it on a machine by its name.
export type Check = {
    readonly name: string;
    readonly read: (
        context: Context,
        machine: string,
    ) => Promise<readonly { readonly repair: string; readonly says: string }[]>;
};

// invariant: the checks of every part, each read through the handle the part is opened with on the machine named,
// scoped by what the part declared: a check reaches no more than its part's grants.
export function checksOf(parts: readonly Extension[], open: Opened): readonly Check[] {
    return parts.flatMap((part) =>
        (part.checks ?? []).map((check): Check => ({
            name: check.name,
            read: async (context, machine) =>
                await check.read(context, await open(part)(context, machine)),
        })),
    );
}

// invariant: a job reaches its machine through the handle of the part that gave it, scoped by what that part declared.
// It applies to a machine where its part runs on the machine's kind and is switched on there, as the tree lists its
// pages: a part of a space, which no switch turns, everywhere its kind allows; a switch that cannot be read lets it run
// (plan amendment 158: a switch off stops its extension's work).
export function jobsOf(
    parts: readonly Extension[],
    open: Opened,
    switches: Pick<Switches, 'holds' | 'turnedOn'>,
): readonly Job[] {
    return parts.flatMap((part) =>
        (part.jobs ?? []).map((job): Job => ({
            applies: async (context, machine) => {
                if (!appliesTo(part, machine)) {
                    return false;
                }
                if (!switches.holds(part.name)) {
                    return true;
                }
                return await switches.turnedOn(context, machine, part.name).catch(() => true);
            },
            name: `${part.name}.${job.name}`,
            run: async (context, machine, at) => {
                await job.run(context, await open(part)(context, machine), at);
            },
        })),
    );
}

type Planned = NonNullable<Key['plan']>;

// invariant: every step an extension or an effect plans runs as the user. A step is an admin step only where the
// manifest of its plugin says `needs: sudo`, and neither an extension nor an effect is handed one, so a step that
// claims root is refused; so is a step that reaches root by itself, which only an admin step may do, through the one
// port of root. Either refuses its whole plan before anything runs.
function asUser(steps: readonly Step[]): void {
    for (const step of steps) {
        const [program] = step.run();
        if (step.root()) {
            throw notAdmin.of(step.does());
        }
        if (program !== undefined && escalates(program)) {
            throw escalating.of(step.does());
        }
    }
}

function refusalOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// invariant: each value an effect sets is planned in steps that say their writes and run as the user, or refused
// before anything runs.
function settingAsUser(effect: Effect, set: (value: string) => readonly Step[]): Effect {
    return new Effect({
        ...(effect.blocks === undefined ? {} : { blocks: effect.blocks }),
        name: effect.name,
        set: (value) => {
            const steps = set(value);
            for (const [at, step] of steps.entries()) {
                const wrong = said(step);
                if (wrong !== undefined) {
                    throw refused.of(
                        `the effect ${effect.name}, step ${String(at + 1)}: ${wrong.message}`,
                    );
                }
            }
            asUser(steps);
            return steps;
        },
        summary: effect.summary,
        undo: effect.undo,
    });
}

// invariant: an effect is held once it is sound, listed once, and its taking back runs as the user; a program handed
// one that is not refuses the program.
export function heldEffects(given: readonly Effect[]): readonly Effect[] {
    const names = new Set<string>();
    return given.map((effect) => {
        const unsound = effect.sound();
        if (unsound !== undefined) {
            throw refused.of(`the effect ${effect.name}: ${unsound.message}`);
        }
        if (names.has(effect.name)) {
            throw refused.of(`the effect ${effect.name}: it is listed twice`);
        }
        try {
            asUser(effect.undo);
        } catch (error) {
            throw refused.of(`the effect ${effect.name}: ${refusalOf(error)}`);
        }
        names.add(effect.name);
        return effect.set === undefined ? effect : settingAsUser(effect, effect.set);
    });
}

// value: a plan of a key, asked through the handle of the part that gave it, whose steps all run as the user.
function owned(opened: Opened, part: Extension, planned: Planned): Planned {
    return async (context, machine, wanted) => {
        const own = await opened(part)(context, machine.name());
        const steps = await planned(context, own, wanted);
        asUser(steps);
        return steps;
    };
}

// value: the removals of a key, asked through the handle of the part that gave it, whose steps all run as the user.
function removing(
    opened: Opened,
    part: Extension,
    remove: NonNullable<Key['remove']>,
): NonNullable<Key['remove']> {
    return async (context, machine, items): Promise<readonly Removal[]> => {
        const own = await opened(part)(context, machine.name());
        const removals = await remove(context, own, items);
        for (const removal of removals) {
            asUser(removal.steps);
        }
        return removals;
    };
}

// invariant: only a brick of the core carries out its own steps: an extension's key that would refuses the program.
// Every other key of an extension is planned through the handle of the extension, opened on the machine it is planned
// for, and a plan, an update or a removal with a step that does not run as the user is refused.
export function heldKeys(extensions: readonly Extension[], opened: Opened): readonly Key[] {
    return extensions.flatMap((part) =>
        (part.keys ?? []).map((key) => {
            if (key.prepare !== undefined) {
                throw refused.of(
                    `the key ${key.name} of ${part.name} carries out its own steps, which only a brick of the core does`,
                );
            }
            const { plan, remove, update } = key;
            return new Key(key, {
                plan: plan === undefined ? undefined : owned(opened, part, plan),
                remove: remove === undefined ? undefined : removing(opened, part, remove),
                update: update === undefined ? undefined : owned(opened, part, update),
            });
        }),
    );
}

// invariant: as the engine opens, each part sets right on This Mac what an engine killed with no word left set,
// through its handle there; a part This Mac is not found for is passed over, and the first that fails is answered once
// every part ran.
export function opensOf(
    parts: readonly Extension[],
    opened: Opened,
): (context: Context) => Promise<void> {
    return async (context) => {
        let failed: Error | undefined;
        for (const part of parts) {
            const { opens } = part;
            if (opens === undefined) {
                continue;
            }
            let mac: Machine;
            try {
                mac = await opened(part)(context, thisMac);
            } catch {
                continue;
            }
            try {
                await opens(context, mac);
            } catch (error) {
                failed ??= refused.because(`${part.name}: as the engine opens`, error);
            }
        }
        if (failed !== undefined) {
            throw failed;
        }
    };
}

// invariant: as the engine ends, every part that lets something go does, in the order the parts are held, each waited
// for before the next; what one fails with is no reason to skip the next, and nothing of it is said (Go
// `composition.go:985`).
export function endsOf(parts: readonly Extension[]): (context: Context) => Promise<void> {
    return async (context) => {
        for (const { ends } of parts) {
            await ends?.(context).then(
                () => undefined,
                () => undefined,
            );
        }
    };
}

// invariant: as the engine opens, the owner's ssh files are written again first, then every part sets right what it
// sets on This Mac; a failure of the first is said once every part had its turn, as the oracle does
// (`composition.go:957`).
export function spelledFirst(
    spell: ((context: Context) => Promise<void>) | undefined,
    opens: (context: Context) => Promise<void>,
): (context: Context) => Promise<void> {
    if (spell === undefined) {
        return opens;
    }
    return async (context) => {
        let failed: Error | undefined;
        try {
            await spell(context);
        } catch (error) {
            failed = refused.because("the owner's ssh files, as the engine opens", error);
        }
        try {
            await opens(context);
        } catch (error) {
            failed ??=
                error instanceof Error ? error : refused.because('as the engine opens', error);
        }
        if (failed !== undefined) {
            throw failed;
        }
    };
}
