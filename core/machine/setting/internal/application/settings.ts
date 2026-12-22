import { unmade } from '../../../../engine/host/told.ts';
import { ranStep } from '../../../../extension/given.ts';
import type { AsRoot } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import {
    adminStep,
    badValue,
    noHome,
    notApplied,
    notHere,
    notSet,
    storeFailed,
    unknownSetting,
} from '../../contract/errors.ts';
import type { Applied, Cleared, NameInput, SetInput, Setting } from '../../contract/settings.ts';
import { accept, atHome, effect, homeless, named } from '../domain/setting.ts';
import type { Declared } from '../domain/setting.ts';
import { land, takeBack, undo } from './blocks.ts';
import type { Reviewed } from './blocks.ts';
import type { HomeFiles, Homes, Shelf, Values } from './gateway/contract.ts';
import { Turns } from './turns.ts';

// value: what makes a name a setting: a setting given by code under that name, or else an entry of the store.
export type Found = readonly [given: Effect | undefined, declared: Declared];

// invariant: a setting that changes files changes none of This Mac's, but by an effect that says it may (`thisMac`);
// a setting that is a value alone is kept for This Mac as for any machine.
export function here(machine: Machine, given: Effect | undefined): void {
    if (given !== undefined && !given.thisMac && machine.name() === thisMac) {
        throw notHere.of(given.name);
    }
}

// invariant: an admin step runs only through the rights a Machinefile's plan was given for it (`root`), never through
// the handle; a call that holds none, `settings set` or `settings unset`, is refused before any step of the value runs.
export function rooted(name: string, steps: readonly Step[], root: AsRoot | undefined): void {
    if (root === undefined && steps.some((step) => step.root())) {
        throw adminStep.of(name);
    }
}

// invariant: the steps run in order, on the machine, each in the home of its user (`atHome`) through the handle, or,
// an admin step, as it is through the rights of the plan; the first that does not succeed stops the rest, and nothing
// is kept. Its exit is said, and an exit of 70 with what it means: the user's HOME could not be entered (plan amendment
// 204).
async function run(
    context: Context,
    on: { readonly machine: Machine; readonly root: AsRoot | undefined },
    name: string,
    steps: readonly Step[],
): Promise<readonly string[]> {
    const { machine, root } = on;
    rooted(name, steps, root);
    const did: string[] = [];
    for (const step of steps) {
        let ran: Awaited<ReturnType<Machine['run']>>;
        try {
            ran =
                step.root() && root !== undefined
                    ? await root(context, step)
                    : await ranStep(context, machine, step, atHome(step.run()));
        } catch (error) {
            throw notApplied.because(name, error);
        }
        if (ran.exit !== 0) {
            const means =
                ran.exit === homeless
                    ? ": the shell ends a step so, before it runs, when the user's HOME is unset or names no folder it can enter"
                    : '';
            throw notApplied.of(`${name}: ${step.does()} (exit ${String(ran.exit)}${means})`);
        }
        did.push(step.does());
    }
    return did;
}

// value: the steps of a value of an effect set by steps, a value it does not take refused in its words.
export function stepsOf(given: Effect, value: string): readonly Step[] {
    try {
        return given.set?.(value) ?? [];
    } catch (error) {
        throw badValue.because(`${given.name}=${value}`, error);
    }
}

// value: what a change runs under: the rights of a plan for its admin steps, and what its review read, none for a
// change asked directly.
export type Under = { readonly reviewed?: Reviewed; readonly root?: AsRoot };

async function nothing(): Promise<void> {
    await Promise.resolve();
}

export class Settings {
    readonly #shelf: Shelf;
    readonly #values: Values;
    // invariant: the effects of the plugins of the store are found by their name, and no name is written in this
    // brick.
    readonly #given: readonly Effect[];
    readonly #homes: Homes | undefined;
    readonly #turns = new Turns();

    constructor(shelf: Shelf, values: Values, homes: Homes | undefined, given: readonly Effect[]) {
        this.#shelf = shelf;
        this.#values = values;
        this.#homes = homes;
        this.#given = given;
    }

    async #unmoved(machine: Machine, name: string, reviewed: Reviewed | undefined): Promise<void> {
        if (reviewed === undefined) {
            return;
        }
        const [last, held] = await this.#kept(machine.name(), name);
        if (held !== reviewed.held || last !== reviewed.last) {
            throw notApplied.of(`${name}: its value changed since the plan was made`);
        }
    }

    async set(
        context: Context,
        machine: Machine,
        input: SetInput,
        under: Under = {},
    ): Promise<Applied> {
        return await this.#turns.alone(
            machine.name(),
            async () => await this.#set(context, machine, input, under),
        );
    }

    async #set(
        context: Context,
        machine: Machine,
        input: SetInput,
        { reviewed, root }: Under,
    ): Promise<Applied> {
        await this.#unmoved(machine, input.name, reviewed);
        const [given, declared] = await this.find(input.name);
        here(machine, given);
        let steps: readonly Step[] = [];
        let did: readonly string[] = [];
        let back = nothing;
        if (given === undefined) {
            accept(declared, input.value);
        } else if (given.blocks === undefined) {
            steps = stepsOf(given, input.value);
            rooted(input.name, steps, root);
        } else {
            const [last, held] = await this.#kept(machine.name(), input.name);
            const home = await this.home(context, machine, input.name);
            const [landed, changes] = await land({ context, home }, given, input.value, {
                changes: reviewed?.changes,
                held,
                last,
            });
            did = landed;
            back = async () => {
                await undo(context, home, changes);
            };
        }
        const ran = await run(context, { machine, root }, input.name, steps);
        // invariant: a block is never left unrecorded: when its value cannot be kept, every file the value wrote is put
        // back as it was read, so the next set finds no block of the owner's where Spwn wrote one.
        try {
            await this.#values.set(machine.name(), input.name, input.value);
        } catch (error) {
            await back();
            throw storeFailed.because(input.name, error);
        }
        return {
            machine: machine.name(),
            name: input.name,
            value: input.value,
            effect: effect([...did, ...ran], 'kept'),
        };
    }

    async get(_context: Context, machine: Machine, input: NameInput): Promise<Setting> {
        await this.find(input.name);
        const value = await this.value(machine, input.name);
        return { machine: machine.name(), name: input.name, value };
    }

    async unset(
        context: Context,
        machine: Machine,
        input: NameInput,
        under: Under = {},
    ): Promise<Cleared> {
        return await this.#turns.alone(
            machine.name(),
            async () => await this.#unset(context, machine, input, under),
        );
    }

    async #unset(
        context: Context,
        machine: Machine,
        input: NameInput,
        { reviewed, root }: Under,
    ): Promise<Cleared> {
        await this.#unmoved(machine, input.name, reviewed);
        const [given] = await this.find(input.name);
        here(machine, given);
        rooted(input.name, given?.undo ?? [], root);
        const value = await this.value(machine, input.name);
        let steps: readonly Step[] = [];
        let did: readonly string[] = [];
        if (given?.blocks !== undefined) {
            const home = await this.home(context, machine, input.name);
            did = await takeBack({ context, home }, given, value, reviewed?.changes);
        } else if (given !== undefined) {
            steps = given.undo;
        }
        const ran = await run(context, { machine, root }, input.name, steps);
        try {
            await this.#values.unset(machine.name(), input.name);
        } catch (error) {
            throw storeFailed.because(input.name, error);
        }
        return {
            machine: machine.name(),
            name: input.name,
            effect: effect([...did, ...ran], 'forgotten'),
        };
    }

    // value: both declarations, including visibility even when an effect handles the setting.
    async visible(raw: string, shelf = this.#shelf): Promise<Found> {
        return await this.#lookup(raw, true, shelf);
    }

    async find(raw: string): Promise<Found> {
        return await this.#lookup(raw, false);
    }

    async #lookup(raw: string, checkVisibility: boolean, shelf = this.#shelf): Promise<Found> {
        const name = named(raw);
        const given = this.#given.find((one) => one.name === name);
        if (given !== undefined && !checkVisibility) {
            return [given, { name: '', values: [] }];
        }
        let found: readonly [Declared, boolean];
        try {
            found = await shelf.setting(name);
        } catch (error) {
            throw storeFailed.because(name, error);
        }
        if (given !== undefined) {
            return [given, found[0]];
        }
        if (!found[1]) {
            throw unknownSetting.of(name);
        }
        return [undefined, found[0]];
    }

    // value: the value kept for a setting on a machine, and whether one is.
    async kept(machine: string, name: string): Promise<readonly [string, boolean]> {
        return await this.#kept(machine, name);
    }

    async value(machine: Machine, name: string): Promise<string> {
        const [value, set] = await this.#kept(machine.name(), name);
        if (!set) {
            throw notSet.of(name);
        }
        return value;
    }

    async #kept(machine: string, name: string): Promise<readonly [string, boolean]> {
        if (machine === unmade) {
            return ['', false];
        }
        try {
            return await this.#values.get(machine, name);
        } catch (error) {
            throw storeFailed.because(name, error);
        }
    }

    async home(context: Context, machine: Machine, name: string): Promise<HomeFiles> {
        if (this.#homes === undefined) {
            throw noHome.of(`${name} on ${machine.name()}`);
        }
        try {
            return await this.#homes(context, machine);
        } catch (error) {
            throw noHome.because(`${name} on ${machine.name()}`, error);
        }
    }
}
