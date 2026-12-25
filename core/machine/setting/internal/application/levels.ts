import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import { needed } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { badLevel, notSet } from '../../contract/errors.ts';
import type { Changes, Levels } from '../../contract/levels.ts';
import type { Applied, Cleared, Removal, Scope, SetInput } from '../../contract/settings.ts';
import { replacing } from '../domain/level.ts';
import { declarations } from './declarations.ts';
import { Foretelling } from './foretelling.ts';
import { inspect, tracked } from './inheritance.ts';
import { once } from './once.ts';
import { release } from './release.ts';
import { perform, shared } from './review.ts';
import { checkPublic, scopeOf, watched } from './scope.ts';
import { Steps } from './steps.ts';
import type { Inputs, Row } from './steps.ts';

export class Inheritance {
    readonly plans: Foretelling;
    readonly #over: Inputs;
    readonly #steps: Steps;
    #last: Promise<void> = Promise.resolve();

    constructor(over: Inputs) {
        this.#over = over;
        this.#steps = new Steps(over);
        this.plans = new Foretelling(over, this.#steps);
    }

    async serial<T>(run: () => Promise<T>): Promise<T> {
        const before = this.#last;
        const lock = Promise.withResolvers<undefined>();
        this.#last = lock.promise;
        await before;
        try {
            return await run();
        } finally {
            lock.resolve(undefined);
        }
    }

    async read(context: Context, only: string): Promise<Levels> {
        const machines = await this.#over.names(context);
        const { view, list, followed, lacking } = await declarations(context, this.#over, only);
        const settings: Levels['settings'][number][] = [];
        const ports = once(context, this.#over);
        for (const name of list) {
            const [, declared] = await this.#over.settings.visible(name, view);
            if (declared.hidden === true) {
                if (only !== '') {
                    throw badLevel.of(name);
                }
                continue;
            }
            const upper = await this.#steps.upper(context, name);
            const rows: Row[] = [];
            for (const machine of machines) {
                try {
                    const { row } = await this.#steps.row(
                        context,
                        { machine, name, followed, ports },
                        upper,
                    );
                    rows.push(row);
                } catch {
                    rows.push({
                        machine,
                        device: thisMac,
                        from: 'none',
                        pending: true,
                        unknown: true,
                    });
                }
            }
            const own = rows.find((row) => row.machine === thisMac)?.value;
            settings.push({
                name,
                ...(upper.all === undefined ? {} : { all: upper.all }),
                devices: [
                    {
                        device: thisMac,
                        ...(own === undefined ? {} : { value: own }),
                        ...(upper.withMachines === undefined ? {} : { with: upper.withMachines }),
                    },
                ],
                machines: rows,
            });
        }
        return { settings, ...lacking };
    }

    async question(
        context: Context,
        machine: Machine,
        name: string,
        scope?: string,
    ): Promise<string | undefined> {
        const before = await this.#steps.upper(context, name);
        if (scope === undefined) {
            if (before.all === undefined && before.withMachines === undefined) {
                return undefined;
            }
            const plan = await release(this.#over, context, { machine, name }, before);
            return plan.question;
        }
        await checkPublic(this.#over.settings, name);
        const steps = await this.#steps.all(context, name, before, replacing(before, scope));
        return shared(`${scope}:${name}`, before, steps).question;
    }

    async refresh(
        context: Context,
        machine: Machine,
        name: string,
    ): Promise<{ machines: Changes }> {
        watched(context);
        await checkPublic(this.#over.settings, name);
        const step = await this.#steps.step(
            context,
            { machine: machine.name(), name },
            await this.#steps.upper(context, name),
        );
        return { machines: [await step.apply()] };
    }

    async #change(
        context: Context,
        name: string,
        scope: string,
        change: { readonly seen: null | string } | { readonly value: string },
    ): Promise<Changes> {
        const value = 'value' in change ? change.value : undefined;
        await checkPublic(this.#over.settings, name, value);
        const before = await this.#steps.upper(context, name);
        const key = `${scope}:${name}`;
        if (
            value === undefined &&
            (scope === 'all' ? before.all : before.withMachines) === undefined
        ) {
            throw notSet.of(name);
        }
        const steps = await this.#steps.all(context, name, before, replacing(before, scope, value));
        if ('seen' in change) {
            shared(key, before, steps).check(change.seen);
        }
        await this.#over.choices.keep(context, key, value);
        return await perform(steps);
    }

    async set(context: Context, machine: Machine, input: Scope & SetInput): Promise<Applied> {
        const scope = scopeOf(context, machine, input);
        const { name, value } = input;
        if (scope !== undefined) {
            const machines = await this.#change(context, name, scope, { value });
            return { name, value, machine: machine.name(), effect: 'kept', machines };
        }
        const run = async () => await this.#over.settings.set(context, machine, input);
        const place = { name, machine: machine.name() };
        if (!(await tracked(this.#over, context, place))) {
            return await run();
        }
        watched(context);
        await checkPublic(this.#over.settings, name, value);
        const state = await inspect(this.#over, context, place);
        return await state.write(value, false, run);
    }

    async unset(context: Context, machine: Machine, input: Removal): Promise<Cleared> {
        const scope = scopeOf(context, machine, input);
        const { name } = input;
        if (scope !== undefined) {
            const machines = await this.#change(context, name, scope, { seen: input.seen });
            return { name, machine: machine.name(), effect: 'forgotten', machines };
        }
        const upper = await this.#steps.upper(context, name);
        if (upper.all !== undefined || upper.withMachines !== undefined) {
            watched(context);
            const plan = await release(this.#over, context, { machine, name }, upper);
            return await plan.apply(input.seen);
        }
        if (input.seen !== null) {
            throw needed.of('The inherited choice is gone. Review the local removal again.');
        }
        const run = async () => await this.#over.settings.unset(context, machine, input);
        const place = { name, machine: machine.name() };
        if (!(await tracked(this.#over, context, place))) {
            return await run();
        }
        watched(context);
        await checkPublic(this.#over.settings, name);
        const state = await inspect(this.#over, context, place);
        return await state.write(undefined, false, run);
    }
}
