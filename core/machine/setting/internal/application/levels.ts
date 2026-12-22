import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import { needed } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { badLevel, notSet } from '../../contract/errors.ts';
import type { Changes, Levels } from '../../contract/levels.ts';
import type { Applied, Cleared, Removal, Scope, SetInput } from '../../contract/settings.ts';
import { decide, replacing } from '../domain/level.ts';
import type { Shared as Upper } from '../domain/level.ts';
import { declarations } from './declarations.ts';
import type { Born, Shelf } from './gateway/contract.ts';
import { inspect, tracked } from './inheritance.ts';
import type { Choices } from './inheritance.ts';
import { release } from './release.ts';
import { perform, shared } from './review.ts';
import type { Step } from './review.ts';
import { checkPublic, scopeOf, wanted, watched } from './scope.ts';
import type { Settings } from './settings.ts';

export type Fleet = {
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly born: Born;
    readonly wanted: (context: Context, name: string) => Promise<string>;
    readonly stopped: (context: Context, name: string) => Promise<boolean>;
};
type Inputs = Fleet & {
    readonly open: (context: Context, name: string) => Promise<Machine>;
    readonly choices: Choices;
    readonly shelf: Shelf;
    readonly settings: Settings;
    readonly effects: readonly string[];
};
type Place = { readonly machine: string; readonly name: string };
type Row = Levels['settings'][number]['machines'][number];
type Change = Changes[number];

export class Inheritance {
    readonly #over: Inputs;
    #last: Promise<void> = Promise.resolve();

    constructor(over: Inputs) {
        this.#over = over;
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

    async #upper(context: Context, name: string): Promise<Upper> {
        const { get } = this.#over.choices;
        return {
            all: await get(context, `all:${name}`),
            withMachines: await get(context, `with:${name}`),
        };
    }

    async #row(
        context: Context,
        place: Place & { readonly followed?: Fleet['wanted'] },
        upper: Upper,
        before: Upper = upper,
    ) {
        const { machine, name, followed = this.#over.wanted } = place;
        const state = await inspect(this.#over, context, place);
        const host = machine === thisMac;
        const file = wanted(await followed(context, machine), name);
        const local = file ?? state.local;
        const decision = decide({ host, device: local, machine: local }, before, upper);
        const { resolved, from, changed } = decision;
        const pending = state.interrupted || (file === undefined && resolved !== state.current);
        const row: Row = {
            machine,
            device: thisMac,
            from,
            ...(local === undefined ? {} : { value: local }),
            ...(resolved === undefined ? {} : { resolved }),
            ...(pending ? { pending: true } : {}),
        };
        return { state, row, file, changed, snapshot: [state.identity, file, decision] };
    }

    async read(context: Context, only: string): Promise<Levels> {
        const machines = await this.#over.names(context);
        const { view, list, followed } = await declarations(context, this.#over, only);
        const settings: Levels['settings'][number][] = [];
        for (const name of list) {
            const [, declared] = await this.#over.settings.visible(name, view);
            if (declared.hidden === true) {
                if (only !== '') {
                    throw badLevel.of(name);
                }
                continue;
            }
            const upper = await this.#upper(context, name);
            const rows: Row[] = [];
            for (const machine of machines) {
                try {
                    const { row } = await this.#row(context, { machine, name, followed }, upper);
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
        return { settings };
    }

    async #step(context: Context, place: Place, upper: Upper, before?: Upper): Promise<Step> {
        const { machine, name } = place;
        const { settings, stopped, open } = this.#over;
        const { state, row, file, changed, snapshot } = await this.#row(
            context,
            place,
            upper,
            before,
        );
        const value = row.resolved;
        const apply = async (): Promise<Change> => {
            if (before !== undefined && !changed) {
                return { machine, status: 'unchanged' };
            }
            if (file !== undefined || state.current === value) {
                await state.repair();
                return { machine, status: 'unchanged' };
            }
            if (await stopped(context, machine)) {
                return { machine, status: 'not reached' };
            }
            const handle = await open(context, machine);
            if (handle.name() !== machine) {
                throw badLevel.of(name);
            }
            const under = { reviewed: state.reviewed };
            await state.write(value, true, async () =>
                value === undefined
                    ? await settings.unset(context, handle, { name }, under)
                    : await settings.set(context, handle, { name, value }, under),
            );
            return { machine, status: 'set' };
        };
        return { machine, changed, apply, snapshot };
    }

    async #plan(context: Context, name: string, before: Upper, after: Upper): Promise<Step[]> {
        const steps: Step[] = [];
        for (const machine of await this.#over.names(context)) {
            try {
                steps.push(await this.#step(context, { machine, name }, after, before));
            } catch (error) {
                steps.push({
                    machine,
                    changed: undefined,
                    snapshot: ['unknown'],
                    apply: async () => {
                        throw error;
                    },
                });
            }
        }
        return steps;
    }

    async question(
        context: Context,
        machine: Machine,
        name: string,
        scope?: string,
    ): Promise<string | undefined> {
        const before = await this.#upper(context, name);
        if (scope === undefined) {
            if (before.all === undefined && before.withMachines === undefined) {
                return undefined;
            }
            const plan = await release(this.#over, context, { machine, name }, before);
            return plan.question;
        }
        await checkPublic(this.#over.settings, name);
        const steps = await this.#plan(context, name, before, replacing(before, scope));
        return shared(`${scope}:${name}`, before, steps).question;
    }

    async refresh(
        context: Context,
        machine: Machine,
        name: string,
    ): Promise<{ machines: Changes }> {
        watched(context);
        await checkPublic(this.#over.settings, name);
        const step = await this.#step(
            context,
            { machine: machine.name(), name },
            await this.#upper(context, name),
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
        const before = await this.#upper(context, name);
        const key = `${scope}:${name}`;
        if (
            value === undefined &&
            (scope === 'all' ? before.all : before.withMachines) === undefined
        ) {
            throw notSet.of(name);
        }
        const steps = await this.#plan(context, name, before, replacing(before, scope, value));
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
        const upper = await this.#upper(context, name);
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
