import type { Extension } from '../../extension/extension.ts';
import { thisMac } from '../../extension/machine.ts';
import type { Machine } from '../../extension/machine.ts';
import { ask, bind, Router } from '../../kernel/call/call.ts';
import type { Reads } from '../../kernel/call/call.ts';
import { withheld } from '../../kernel/confirmation/confirmation.ts';
import { exclusiveMaintenance } from '../../kernel/confirmation/context.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { System } from '../system/contract/local.ts';
import { disable, enable, hours, list, nights, set, show, switches } from './contract/rules.ts';
import { Actions } from './internal/application/actions.ts';
import { Rules } from './internal/application/rules.ts';
import type { Journal } from './internal/application/rules.ts';
import { security } from './internal/application/security.ts';

export { security } from './internal/application/security.ts';
export type { Journal } from './internal/application/rules.ts';
export const stores = [switches, hours, nights];

export function compose(shelf: Shelf, journal: Journal, now: () => number = () => 0) {
    const rules = new Rules(shelf, journal);
    return {
        actions: new Actions(shelf, rules, now),
        calls: [
            bind(list, async (context) => await rules.list(context)),
            bind(enable, async (context, input) => await rules.switch(context, input.rule, true)),
            bind(disable, async (context, input) => await rules.switch(context, input.rule, false)),
            bind(show, async (context) => await rules.show(context)),
            bind(set, async (context, input) => await rules.set(context, input.at)),
        ],
    };
}

type Declared = (
    context: Context,
    name: string,
    key: string,
) => Promise<readonly [string, string, boolean]>;
type Listing = Reads<
    Record<never, never>,
    { readonly files: readonly { readonly matches: boolean; readonly refused?: string }[] }
>;
type Inventory = (
    shelf: Shelf,
    context: Context,
) => Promise<
    readonly {
        readonly id: string;
        readonly name: string;
        readonly made: string;
        readonly image: string;
        readonly ephemeral: boolean;
        readonly bench: boolean;
    }[]
>;
type Host = {
    readonly shelf: Shelf;
    readonly open: (context: Context) => Promise<{
        readonly guests: (
            context: Context,
        ) => Promise<readonly { readonly name: string; readonly running: boolean }[]>;
    }>;
};
type Reclaim = {
    readonly candidates: (context: Context) => Promise<readonly string[]>;
    readonly free: (context: Context, image: string) => Promise<void>;
};
type Configured = ReturnType<typeof compose>;
type Creation = (context: Context, machine: string) => Promise<string>;
type Jobs = Pick<
    Parameters<Configured['actions']['night']>[1],
    'free' | 'images' | 'machines' | 'remove'
>;

export class Upkeep {
    rules?: Configured;
    jobs?: (context: Context) => Jobs;
    readonly #clock: undefined | { readonly now: () => Date };
    readonly #inventory: Inventory;
    readonly listing: Listing;
    creation?: Creation;
    constructor(
        inventory: Inventory,
        listing: Listing,
        clock: undefined | { readonly now: () => Date },
    ) {
        this.#clock = clock;
        this.#inventory = inventory;
        this.listing = listing;
    }

    setup(given: { readonly shelf: Shelf }, journal: Journal | undefined): void {
        const clock = this.#clock;
        const configured = compose(
            given.shelf,
            journal ?? {
                keep: async () => {
                    throw new Error('The journal is unavailable.');
                },
                lines: async () => await Promise.resolve([]),
            },
            () => clock?.now().getTime() ?? 0,
        );
        this.rules = configured;
        this.#denied = async (context, machine) =>
            await configured.actions.denied(context, async () => {
                const rows = await this.#inventory(given.shelf, context);
                return rows.some(
                    (row) => row.bench && (row.id === machine || row.name === machine),
                );
            });
    }

    #denied?: (context: Context, machine: string) => Promise<boolean>;
    readonly denied = async (context: Context, machine: string): Promise<boolean> => {
        if (this.#denied === undefined) {
            throw new Error('The rules are unavailable.');
        }
        return await this.#denied(context, machine);
    };

    connect(
        imageGrounds: Host,
        remove: (context: Context, id: string) => Promise<void>,
        reclaim: Reclaim,
        creation: Creation,
    ): void {
        this.creation = creation;
        this.jobs = (context) => ({
            machines: async () => {
                const rows = await this.#inventory(imageGrounds.shelf, context);
                const host = await imageGrounds.open(context);
                const guests = await host.guests(context);
                return rows.map((row) => ({
                    ...row,
                    stopped: guests.some((guest) => guest.name === row.id && !guest.running),
                }));
            },
            images: async () => await reclaim.candidates(context),
            free: async (image) => {
                await reclaim.free(context, image);
            },
            remove: async (id) => {
                await remove(context, id);
            },
        });
    }

    pressure(system: System, home: string) {
        return async (context: Context, disk: number) => {
            const { rules } = this;
            if (rules === undefined) {
                throw new Error('The rules are unavailable.');
            }
            return await rules.actions.disk(context, disk, async () => {
                const result = await system.programs.run(context, {
                    program: '/bin/df',
                    args: ['-Pk', home],
                });
                const fields = result.output.trim().split('\n').at(-1)?.split(/\s+/u) ?? [];
                return {
                    free: Number(fields[3]) / 1_048_576,
                    total: result.exit === 0 ? Number(fields[1]) / 1_048_576 : 0,
                };
            });
        };
    }

    maintain(files: Extension, declared: Declared): Extension {
        const { rules } = this;
        if (rules === undefined) {
            throw new Error('The rules are unavailable.');
        }
        return upkeep(files, declared, rules, this);
    }
}
function upkeep(
    files: Extension,
    declared: Declared,
    configured: Configured,
    builds: Upkeep,
): Extension {
    const { actions } = configured;
    const differs = async (context: Context, machine: Machine): Promise<boolean> => {
        const router = new Router();
        router.list(...(files.calls ?? []).map((one) => one(machine)));
        const read = await ask(context, router, builds.listing, {});
        return read.files.some((file) => !file.matches && file.refused === undefined);
    };
    return {
        ...files,
        checks: [
            ...(files.checks ?? []),
            {
                name: 'difference',
                read: async (context, machine) =>
                    await actions.findings(context, async () => await differs(context, machine)),
            },
        ],
        jobs: [
            {
                name: 'upkeep',
                acts: { bound: 1800 },
                run: async (parent, machine, at) => {
                    const context = withheld(parent);
                    const jobs = builds.jobs?.(context);
                    const { creation } = builds;
                    if (jobs === undefined || creation === undefined) {
                        return;
                    }
                    const name = machine.name();
                    await actions.night(context, {
                        ...jobs,
                        at,
                        creation: async (given) => await creation(given, name),
                        host: name === thisMac,
                        alone: () => exclusiveMaintenance(context),
                        differs: async () => await differs(context, machine),
                        hour: async () => {
                            const [, raw] = await declared(context, name, 'update-at');
                            const value: unknown = raw === '' ? undefined : JSON.parse(raw);
                            return typeof value === 'string' ? value : undefined;
                        },
                        security: async () => {
                            if (machine.facts().system === 'linux') {
                                await security(context, machine.run);
                            }
                        },
                    });
                },
            },
            ...(files.jobs ?? []),
        ],
    };
}
