import type { Machine } from '../../../../extension/machine.ts';
import type { Plan } from '../../../../kernel/call/call.ts';
import { pasted } from '../../../../kernel/command/pasted.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import { needed } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { notSet } from '../../contract/errors.ts';
import type { Removal, Scope, SetInput } from '../../contract/settings.ts';
import { replacing } from '../domain/level.ts';
import { setting, shown, taking } from './foretold.ts';
import type { On } from './foretold.ts';
import { tracked } from './inheritance.ts';
import { release } from './release.ts';
import type { Step } from './review.ts';
import { checkPublic, scopeOf, watched } from './scope.ts';
import type { Inputs, Steps } from './steps.ts';

// value: whom a choice made above a machine is for, by the word of its scope.
const whom: Readonly<Record<string, string>> = {
    all: 'every machine',
    with: 'This Mac and its machines',
};

function joined(steps: readonly string[], ...plans: readonly Plan[]): Plan {
    return {
        steps: [...steps, ...plans.flatMap((one) => one.steps)],
        writes: [...new Set(plans.flatMap((one) => one.writes))],
    };
}

function noted(write: string): Plan {
    return { steps: [], writes: [`setting.levels/${write}`] };
}

// value: what each change of the settings would do, on one machine or on every machine a choice above them reaches,
// read as the change reads it.
export class Foretelling {
    readonly #over: Inputs;
    readonly #steps: Steps;

    constructor(over: Inputs, steps: Steps) {
        this.#over = over;
        this.#steps = steps;
    }

    async set(context: Context, machine: Machine, input: Scope & SetInput): Promise<Plan> {
        const scope = scopeOf(context, machine, input);
        const { name, value } = input;
        if (scope !== undefined) {
            return await this.#above(context, name, scope, value);
        }
        const on = { context, machine };
        const marks = await this.#marked(on, name, value);
        return joined([], await setting(this.#over.settings, on, input), marks);
    }

    // invariant: a removal foretold says what each machine is left with: the level above, or no value.
    async unset(context: Context, machine: Machine, input: Removal): Promise<Plan> {
        const scope = scopeOf(context, machine, input);
        const { name } = input;
        if (scope !== undefined) {
            return await this.#above(context, name, scope);
        }
        const on = { context, machine };
        const upper = await this.#steps.upper(context, name);
        if (upper.all !== undefined || upper.withMachines !== undefined) {
            watched(context);
            return await this.#inherited(on, name, upper);
        }
        if (input.seen !== null) {
            throw needed.of('The inherited choice is gone. Review the local removal again.');
        }
        const marks = await this.#marked(on, name);
        return joined([], await taking(this.#over.settings, on, name), marks);
    }

    async refresh(context: Context, machine: Machine, name: string): Promise<Plan> {
        watched(context);
        await checkPublic(this.#over.settings, name);
        const place = { machine: machine.name(), name };
        const upper = await this.#steps.upper(context, name);
        return await this.#reached(context, name, await this.#steps.step(context, place, upper));
    }

    async #inherited(
        on: On,
        name: string,
        upper: Awaited<ReturnType<Steps['upper']>>,
    ): Promise<Plan> {
        const { context, machine } = on;
        const given = await release(this.#over, context, { machine, name }, upper);
        const { changed, resolved } = given;
        const at = machine.name();
        const head = `Forget the choice of ${at} for ${name}, which then has the one above it, ${shown(resolved)}`;
        const marks = noted(`${name}/${at}`);
        return changed
            ? joined(
                  [head],
                  await setting(this.#over.settings, on, { name, value: resolved }),
                  marks,
              )
            : joined([head], marks);
    }

    // value: the note of a level kept beside a value, when the machine has one, checked as the change checks it.
    async #marked({ context, machine }: On, name: string, value?: string): Promise<Plan> {
        const at = machine.name();
        if (!(await tracked(this.#over, context, { machine: at, name }))) {
            return { steps: [], writes: [] };
        }
        watched(context);
        await checkPublic(this.#over.settings, name, value);
        return noted(`${name}/${at}`);
    }

    async #above(context: Context, name: string, scope: string, value?: string): Promise<Plan> {
        await checkPublic(this.#over.settings, name, value);
        const before = await this.#steps.upper(context, name);
        const was = scope === 'all' ? before.all : before.withMachines;
        if (value === undefined && was === undefined) {
            throw notSet.of(name);
        }
        const after = replacing(before, scope, value);
        const plans: Plan[] = [];
        for (const step of await this.#steps.all(context, name, before, after)) {
            plans.push(await this.#tried(context, name, step));
        }
        const has = was === undefined ? 'none so far' : `${shown(was)} so far`;
        const head =
            value === undefined
                ? `Forget the choice of ${name} for ${whom[scope] ?? scope}, ${has}`
                : `Choose ${shown(value)} as ${name} for ${whom[scope] ?? scope}, ${has}`;
        return joined([head], noted(`${scope}:${name}`), ...plans);
    }

    // invariant: a machine that cannot be changed stops no other, in the plan as in the change.
    async #tried(context: Context, name: string, step: Step): Promise<Plan> {
        try {
            return await this.#reached(context, name, step);
        } catch (error) {
            const code = held(error)?.mode.code;
            const why = code === undefined ? '' : ` (${code})`;
            return {
                steps: [`Leave ${step.machine}, which cannot be changed now${why}`],
                writes: [],
            };
        }
    }

    async #reached(context: Context, name: string, step: Step): Promise<Plan> {
        const { machine, value } = step;
        const way = await step.way();
        if (way.kind === 'changes') {
            const on = { context, machine: way.handle };
            const plan =
                value === undefined
                    ? await taking(this.#over.settings, on, name)
                    : await setting(this.#over.settings, on, { name, value });
            return joined([], plan, noted(`${name}/${machine}`));
        }
        if (way.kind === 'stopped' || way.kind === 'waits') {
            const later = `\`${program} settings refresh ${name} --on ${pasted(machine)}\``;
            const left =
                way.kind === 'stopped'
                    ? `which is stopped, until ${later} once it runs`
                    : `which did not take it yet, until ${later}`;
            return { steps: [`Leave ${machine}, ${left}`], writes: [] };
        }
        const has = value === undefined ? 'with no value' : `at ${shown(value)}`;
        const leave = `Leave ${machine} as it is, ${has}`;
        // invariant: the note an interrupted change left is repaired by the command, so its plan says the repair.
        return way.kind === 'settled' && way.repairs
            ? joined(
                  [`${leave}, and repair the note of its level, which an interrupted change left`],
                  noted(`${name}/${machine}`),
              )
            : { steps: [leave], writes: [] };
    }
}
