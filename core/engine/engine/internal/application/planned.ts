import type { Extension } from '../../../../extension/extension.ts';
import { stoppable } from '../../../../extension/filed.ts';
import { Key } from '../../../../extension/key.ts';
import type { Removal } from '../../../../extension/key.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Step } from '../../../../extension/vocabulary.ts';
import type { Fresh } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { Effect, said } from '../../../../plugin/plugin.ts';
import type { Check } from '../../../findings/composition.ts';
import { refused } from '../../../host/host.ts';
import { escalates } from '../../../system/composition.ts';
import { escalates as escalating, notAdmin } from '../../../system/contract/errors.ts';
import { here, working } from './active.ts';
import type { Gate } from './active.ts';
import { stoppedBy } from './entries.ts';
import type { Job } from './life.ts';

// value: the handle of a part on the machine of that name, scoped by what the part declared.
export type Opened = (part: Extension) => (context: Context, machine: string) => Promise<Machine>;

// value: what an extension's check that says nothing of its worth is held to: any act may change it, and it is read
// again in time for the notices, which read the needs every five minutes.
const unsaid: Fresh = { after: ['*'], most: 240 };

// invariant: the checks of every part, each read through the handle the part is opened with on the machine named,
// scoped by what the part declared: a check reaches no more than its part's grants. A check of a part that is not
// active on the machine, off or not applying there by the one gate, is not read and finds nothing: turning it off or on
// changes the word of each of its checks.
export function checksOf(parts: readonly Extension[], open: Opened, gate: Gate): readonly Check[] {
    return parts.flatMap((part) =>
        (part.checks ?? []).map(({ fresh: { after, most } = unsaid, name, read }): Check => ({
            kept:
                most === 0
                    ? undefined
                    : {
                          fresh: { after: [...after, 'extensions.*'], most },
                          name: `${part.name}.${name}`,
                      },
            name,
            read: async (context, machine) =>
                (await working(gate, context, part, machine))
                    ? await read(context, await open(part)(context, machine))
                    : [],
        })),
    );
}

// invariant: a job reaches its machine through the handle of the part that gave it, scoped by what that part declared,
// and is due every `every` seconds it says. It applies to a machine where its part is active by the one gate, as the
// tree lists its pages (a switch off stops its extension's work). One the program itself lists as releasing runs
// wherever its part applies, whatever its switch says or fails to say: a hold never outlives what ends it. An extension
// cannot ask it for its own job.
export function jobsOf(
    parts: readonly Extension[],
    open: Opened,
    gate: Gate,
    releasing: readonly string[],
): readonly Job[] {
    return parts.flatMap((part) =>
        (part.jobs ?? []).map((job): Job => ({
            ...(job.acts === undefined ? {} : { acts: { bound: job.acts.bound } }),
            applies: async (context, machine) =>
                await (releasing.includes(`${part.name}.${job.name}`) ? here : working)(
                    gate,
                    context,
                    part,
                    machine,
                ),
            ...(job.every === undefined ? {} : { every: job.every }),
            name: `${part.name}.${job.name}`,
            run: async (context, machine, at) => {
                await job.run(context, await open(part)(context, machine), at);
            },
        })),
    );
}

type Planned = NonNullable<Key['plan']>;

// invariant: every step an extension or an effect plans runs as the user. A step is an admin step only where the
// manifest of its plugin says `sudo: true`, and neither an extension nor an effect is handed one, so a step that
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

// invariant: an admin effect's steps are each an admin step of its own, by the absolute path of its program, which
// never reaches root by itself and never opens with a dash: the Machinefile's plan names each with its exact command and
// runs it only through the one authorization the owner gives by day (ADR-011, ADR-035 and ADR-038).
function asAdmin(effect: Effect, steps: readonly Step[]): void {
    for (const step of steps) {
        const wrong = effect.rooted(step);
        if (wrong !== undefined) {
            throw notAdmin.of(`${step.does()}: ${wrong.message}`);
        }
        const [program = '', ...words] = step.run();
        if (escalates(program) || words.some((word) => escalates(word))) {
            throw escalating.of(step.does());
        }
    }
}

// value: the steps of an effect held to what it is: an admin effect's to `asAdmin`, every other's to `asUser`.
function heldTo(effect: Effect, steps: readonly Step[]): void {
    if (effect.admin) {
        asAdmin(effect, steps);
    } else {
        asUser(steps);
    }
}

// invariant: each value an effect sets is planned in steps that say their writes and run as the user, or, an admin
// effect's, as admin steps; or refused before anything runs.
function settingHeld(effect: Effect, set: (value: string) => readonly Step[]): Effect {
    return new Effect({
        ...(effect.blocks === undefined ? {} : { blocks: effect.blocks }),
        admin: effect.admin,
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
            heldTo(effect, steps);
            return steps;
        },
        summary: effect.summary,
        thisMac: effect.thisMac,
        undo: effect.undo,
    });
}

// invariant: an effect is held once it is sound, listed once, and its taking back runs as the user, or, an admin
// effect's, as admin steps; a program handed one that is not refuses the program.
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
            heldTo(effect, effect.undo);
        } catch (error) {
            throw refused.of(`the effect ${effect.name}: ${refusalOf(error)}`);
        }
        names.add(effect.name);
        return effect.set === undefined ? effect : settingHeld(effect, effect.set);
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
// for, and a plan, an update or a removal with a step that does not run as the user is refused. The file that turns the
// extension off stops its key (`stoppedBy`).
export function heldKeys(extensions: readonly Extension[], opened: Opened): readonly Key[] {
    const names = extensions.map((part) => part.name);
    return extensions.flatMap((part) =>
        (part.keys ?? []).map((key) => {
            if (key.prepare !== undefined) {
                throw refused.of(
                    `the key ${key.name} of ${part.name} carries out its own steps, which only a brick of the core does`,
                );
            }
            const { plan, remove, update } = key;
            const held = new Key(key, {
                plan: plan === undefined ? undefined : owned(opened, part, plan),
                remove: remove === undefined ? undefined : removing(opened, part, remove),
                update: update === undefined ? undefined : owned(opened, part, update),
            });
            return stoppable(held, stoppedBy(part.name, names));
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
// for before the next; what one fails with is no reason to skip the next, and nothing of it is said.
export function endsOf(parts: readonly Extension[]): (context: Context) => Promise<void> {
    return async (context) => {
        for (const { ends } of parts) {
            await ends?.(context)
                .then(() => undefined)
                .catch(() => undefined);
        }
    };
}

// invariant: as the engine opens, the owner's ssh files are written again first, then every part sets right what it
// sets on This Mac; a failure of the first is said once every part had its turn.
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
