import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { badLevel, stillWaits } from '../../contract/errors.ts';
import type { Changes, Levels } from '../../contract/levels.ts';
import { decide } from '../domain/level.ts';
import type { Shared as Upper } from '../domain/level.ts';
import type { Born, Shelf } from './gateway/contract.ts';
import { inspect } from './inheritance.ts';
import type { Choices, Looks } from './inheritance.ts';
import type { Step, Way } from './review.ts';
import { wanted } from './scope.ts';
import type { Settings } from './settings.ts';

export type Fleet = {
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly born: Born;
    readonly wanted: (context: Context, name: string) => Promise<string>;
    readonly stopped: (context: Context, name: string) => Promise<boolean>;
};
export type Inputs = Fleet & {
    readonly open: (context: Context, name: string) => Promise<Machine>;
    readonly choices: Choices;
    readonly shelf: Shelf;
    readonly settings: Settings;
    readonly effects: readonly string[];
};
type Place = { readonly machine: string; readonly name: string };
export type Row = Levels['settings'][number]['machines'][number];
type Change = Changes[number];

// value: what a choice made above a machine comes to on each machine, read and not yet done.
export class Steps {
    readonly #over: Inputs;

    constructor(over: Inputs) {
        this.#over = over;
    }

    async upper(context: Context, name: string): Promise<Upper> {
        const { get } = this.#over.choices;
        return {
            all: await get(context, `all:${name}`),
            withMachines: await get(context, `with:${name}`),
        };
    }

    async row(
        context: Context,
        place: Place & { readonly followed?: Fleet['wanted']; readonly ports?: Looks },
        upper: Upper,
        before: Upper = upper,
    ) {
        const { machine, name, followed = this.#over.wanted, ports = this.#over } = place;
        const state = await inspect(ports, context, place);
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

    async step(context: Context, place: Place, upper: Upper, before?: Upper): Promise<Step> {
        const { machine, name } = place;
        const { settings, stopped, open } = this.#over;
        const { state, row, file, changed, snapshot } = await this.row(
            context,
            place,
            upper,
            before,
        );
        const value = row.resolved;
        // invariant: what becomes of one machine is decided once, by what was read alone, for the act and for its plan.
        const way = async (): Promise<Way> => {
            if (before !== undefined && !changed) {
                // invariant: the choice asked again never runs what an earlier change left: that is the refresh's, so
                // a machine that takes a level asked about and does not have its value yet is said, and never called done.
                if (upper.asked?.includes(row.from) !== true || state.current === value) {
                    return { kind: 'left' };
                }
                return { kind: (await stopped(context, machine)) ? 'stopped' : 'waits' };
            }
            if (file !== undefined || state.current === value) {
                return { kind: 'settled', repairs: state.interrupted };
            }
            if (await stopped(context, machine)) {
                return { kind: 'stopped' };
            }
            const handle = await open(context, machine);
            if (handle.name() !== machine) {
                throw badLevel.of(name);
            }
            return { handle, kind: 'changes' };
        };
        const apply = async (): Promise<Change> => {
            const chosen = await way();
            if (chosen.kind === 'stopped') {
                return { machine, status: 'stopped' };
            }
            if (chosen.kind === 'waits') {
                throw stillWaits.of(name);
            }
            if (chosen.kind === 'settled') {
                await state.repair();
            }
            if (chosen.kind !== 'changes') {
                return { machine, status: 'unchanged' };
            }
            const { handle } = chosen;
            const under = { reviewed: state.reviewed };
            await state.write(value, true, async () =>
                value === undefined
                    ? await settings.unset(context, handle, { name }, under)
                    : await settings.set(context, handle, { name, value }, under),
            );
            return { machine, status: 'set' };
        };
        return { machine, changed, apply, snapshot, value, way };
    }

    async all(context: Context, name: string, before: Upper, after: Upper): Promise<Step[]> {
        const steps: Step[] = [];
        for (const machine of await this.#over.names(context)) {
            try {
                steps.push(await this.step(context, { machine, name }, after, before));
            } catch (error) {
                steps.push({
                    machine,
                    changed: undefined,
                    snapshot: ['unknown'],
                    apply: async () => {
                        throw error;
                    },
                    value: undefined,
                    way: async () => {
                        throw error;
                    },
                });
            }
        }
        return steps;
    }
}
