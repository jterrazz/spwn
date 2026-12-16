import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { adminStep, badLevel, badValue, notSet } from '../../contract/errors.ts';
import type { Changes, Levels } from '../../contract/levels.ts';
import type { Applied, Cleared, Scope, SetInput } from '../../contract/settings.ts';
import { afterRemoval, resolve } from '../domain/level.ts';
import { accept } from '../domain/setting.ts';
import type { Born, Shelf } from './gateway/contract.ts';
import { inspect, tracked } from './inheritance.ts';
import type { Choices } from './inheritance.ts';
import { scopeOf, wanted, watched } from './scope.ts';
import { stepsOf } from './settings.ts';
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
type Upper = { readonly all: string | undefined; readonly withMachines: string | undefined };
type Row = Levels['settings'][number]['machines'][number];
type Change = Changes[number];

async function publicNames(shelf: Shelf, effects: readonly string[]): Promise<string[]> {
    const names = (await shelf.names?.()) ?? [];
    return [...new Set([...names, ...effects])].toSorted();
}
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

    async #public(name: string, value?: string): Promise<void> {
        const [effect, declared] = await this.#over.settings.visible(name);
        if (declared.hidden === true) {
            throw badLevel.of(name);
        }
        if (effect?.admin === true) {
            throw adminStep.of(name);
        }
        if (value === undefined) {
            return;
        }
        if (effect === undefined) {
            accept(declared, value);
            return;
        }
        if (
            stepsOf(effect, value).some((step) => step.root()) ||
            effect.undo.some((step) => step.root())
        ) {
            throw adminStep.of(name);
        }
        try {
            effect.blocks?.(value);
        } catch {
            throw badValue.of(name);
        }
    }

    async #upper(context: Context, name: string): Promise<Upper> {
        const { get } = this.#over.choices;
        return {
            all: await get(context, `all:${name}`),
            withMachines: await get(context, `with:${name}`),
        };
    }

    async #row(context: Context, place: Place, upper: Upper) {
        const { machine, name } = place;
        const state = await inspect(this.#over, context, place);
        const host = machine === thisMac;
        const file = wanted(await this.#over.wanted(context, machine), name);
        const local = file ?? state.local;
        const { resolved, from } = resolve({ ...upper, host, device: local, machine: local });
        const pending = state.interrupted || (file === undefined && resolved !== state.current);
        const row: Row = {
            machine,
            device: thisMac,
            from,
            ...(local === undefined ? {} : { value: local }),
            ...(resolved === undefined ? {} : { resolved }),
            ...(pending ? { pending: true } : {}),
        };
        return { state, row, file };
    }

    async read(context: Context, only: string): Promise<Levels> {
        const { names, shelf, effects } = this.#over;
        const machines = await names(context);
        const list = only === '' ? await publicNames(shelf, effects) : [only];
        const settings: Levels['settings'][number][] = [];
        for (const name of list) {
            const [, declared] = await this.#over.settings.visible(name);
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
                    const { row } = await this.#row(context, { machine, name }, upper);
                    rows.push(row);
                } catch {
                    rows.push({ machine, device: thisMac, from: 'none', pending: true });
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

    async #apply(
        context: Context,
        place: Place,
        upper: Upper,
        removeAll?: boolean,
    ): Promise<Change> {
        const { machine, name } = place;
        const { settings, stopped, open } = this.#over;
        const { state, row, file } = await this.#row(context, place, upper);
        const value =
            removeAll === undefined ? row.resolved : afterRemoval(row, removeAll, upper.all);
        if (removeAll !== undefined && value === row.resolved) {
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
        await state.write(value, true, async () =>
            value === undefined
                ? await settings.unset(context, handle, { name })
                : await settings.set(context, handle, { name, value }),
        );
        return { machine, status: 'set' };
    }

    async refresh(
        context: Context,
        machine: Machine,
        name: string,
    ): Promise<{ machines: Changes }> {
        watched(context);
        await this.#public(name);
        return {
            machines: [
                await this.#apply(
                    context,
                    { machine: machine.name(), name },
                    await this.#upper(context, name),
                ),
            ],
        };
    }

    async #change(context: Context, name: string, scope: string, value?: string): Promise<Changes> {
        await this.#public(name, value);
        const before = await this.#upper(context, name);
        const key = `${scope}:${name}`;
        if (
            value === undefined &&
            (scope === 'all' ? before.all : before.withMachines) === undefined
        ) {
            throw notSet.of(name);
        }
        const names = await this.#over.names(context);
        await this.#over.choices.keep(context, key, value);
        const removeAll = value === undefined ? scope === 'all' : undefined;
        const upper = value === undefined ? before : await this.#upper(context, name);
        const results: Change[] = [];
        for (const machine of names) {
            try {
                results.push(await this.#apply(context, { machine, name }, upper, removeAll));
            } catch (error) {
                results.push({
                    machine,
                    status: 'not reached',
                    ...(held(error) === undefined ? {} : { code: held(error)?.mode.code ?? '' }),
                });
            }
        }
        return results;
    }

    async set(context: Context, machine: Machine, input: Scope & SetInput): Promise<Applied> {
        const scope = scopeOf(context, machine, input);
        const { name, value } = input;
        if (scope !== undefined) {
            const machines = await this.#change(context, name, scope, value);
            return { name, value, machine: machine.name(), effect: 'kept', machines };
        }
        const run = async () => await this.#over.settings.set(context, machine, input);
        const place = { name, machine: machine.name() };
        if (!(await tracked(this.#over, context, place))) {
            return await run();
        }
        watched(context);
        await this.#public(name, value);
        const state = await inspect(this.#over, context, place);
        return await state.write(value, false, run);
    }

    async unset(context: Context, machine: Machine, input: Scope): Promise<Cleared> {
        const scope = scopeOf(context, machine, input);
        const { name } = input;
        if (scope !== undefined) {
            const machines = await this.#change(context, name, scope);
            return { name, machine: machine.name(), effect: 'forgotten', machines };
        }
        const upper = await this.#upper(context, name);
        if (upper.all !== undefined || upper.withMachines !== undefined) {
            watched(context);
            await this.#public(name);
            const { row, file, state } = await this.#row(
                context,
                { machine: machine.name(), name },
                upper,
            );
            if (file !== undefined || row.value === undefined) {
                throw notSet.of(name);
            }
            const value = upper.withMachines ?? upper.all;
            if (value !== undefined) {
                const applied = await state.write(
                    value,
                    true,
                    async () => await this.#over.settings.set(context, machine, { name, value }),
                );
                return { name, machine: machine.name(), effect: applied.effect };
            }
        }
        const run = async () => await this.#over.settings.unset(context, machine, input);
        const place = { name, machine: machine.name() };
        if (!(await tracked(this.#over, context, place))) {
            return await run();
        }
        watched(context);
        await this.#public(name);
        const state = await inspect(this.#over, context, place);
        return await state.write(undefined, false, run);
    }
}
