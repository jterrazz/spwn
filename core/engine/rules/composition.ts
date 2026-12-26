import type { Finding } from '../../extension/concepts.ts';
import type { Extension } from '../../extension/extension.ts';
import { thisMac } from '../../extension/machine.ts';
import type { Machine } from '../../extension/machine.ts';
import { ask, bind, Router } from '../../kernel/call/call.ts';
import type { Reads } from '../../kernel/call/call.ts';
import { withheld } from '../../kernel/confirmation/confirmation.ts';
import { exclusiveMaintenance, machineTurn } from '../../kernel/confirmation/context.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { System } from '../system/contract/local.ts';
import {
    choose,
    disable,
    enable,
    hours,
    list,
    nights,
    set,
    show,
    switches,
} from './contract/rules.ts';
import { Actions } from './internal/application/actions.ts';
import { Rules } from './internal/application/rules.ts';
import type { Journal } from './internal/application/rules.ts';
import { security } from './internal/application/security.ts';
import { override } from './internal/application/window.ts';
import type { Candidate } from './internal/domain/policy.ts';

export { security } from './internal/application/security.ts';
export type { Journal } from './internal/application/rules.ts';
export const stores = [switches, hours, nights];

export function compose(
    shelf: Shelf,
    journal: Journal,
    now: () => number = () => 0,
    creation?: Creation,
) {
    const rules = new Rules(shelf, journal, creation);
    return {
        actions: new Actions(shelf, rules, now),
        calls: [
            bind(list, async (context, input) => await rules.list(context, input.machine)),
            bind(enable, async (context, input) => await rules.switch(context, input.rule, true)),
            bind(disable, async (context, input) => await rules.switch(context, input.rule, false)),
            bind(
                choose,
                async (context, input) =>
                    await rules.choose(context, input.rule, input.machine, input.choice),
            ),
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
type Reclaim = {
    readonly claims: (context: Context) => Promise<ReadonlySet<string>>;
    readonly candidates: (context: Context) => Promise<readonly Candidate[]>;
    readonly free: (context: Context, image: Candidate) => Promise<void>;
    // value: what an interrupted image build left that Spwn does not take away by itself.
    readonly left: (context: Context) => Promise<readonly Finding[]>;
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
    // value: the journal an act nobody watches writes its line in, once the rules are set up over one.
    journal?: Journal | undefined;
    readonly listing: Listing;
    creation?: Creation;
    left?: Reclaim['left'];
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
        this.journal = journal;
        const configured = compose(
            given.shelf,
            journal ?? {
                keep: async () => {
                    throw new Error('The journal is unavailable.');
                },
                lines: async () => await Promise.resolve([]),
            },
            () => clock?.now().getTime() ?? 0,
            async (context, machine) => (await this.creation?.(context, machine)) ?? '',
        );
        this.rules = configured;
        this.#denied = async (context, machine) =>
            await configured.actions.denied(
                context,
                async () => {
                    const rows = await this.#inventory(given.shelf, context);
                    return rows.some(
                        (row) => row.bench && (row.id === machine || row.name === machine),
                    );
                },
                machine,
            );
    }

    #denied?: (context: Context, machine: string) => Promise<boolean>;
    readonly denied = async (context: Context, machine: string): Promise<boolean> => {
        if (this.#denied === undefined) {
            throw new Error('The rules are unavailable.');
        }
        return await this.#denied(context, machine);
    };

    connect(
        benches: {
            readonly inspect: (
                context: Context,
                claims: Reclaim['claims'],
            ) => ReturnType<Jobs['machines']>;
            readonly remove: (
                context: Context,
                one: Parameters<Jobs['remove']>[0],
                claims: Reclaim['claims'],
            ) => Promise<void>;
        },
        reclaim: Reclaim,
        creation: Creation,
    ): void {
        this.creation = creation;
        this.left = reclaim.left;
        this.jobs = (context) => ({
            machines: async () => await benches.inspect(context, reclaim.claims),
            images: async () => await reclaim.candidates(context),
            free: async (image) => {
                await reclaim.free(context, image);
            },
            remove: async (one) => {
                const turned = machineTurn(context, one.id, `the removal of ${one.name ?? one.id}`);
                try {
                    await (turned && benches.remove(turned.context, one, reclaim.claims));
                } finally {
                    turned?.release();
                }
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

// value: what an interrupted image build left on This Mac, said as a need of it.
function leftovers(builds: Upkeep): NonNullable<Extension['checks']>[number] {
    return {
        // value: judged from the memory, so it costs nothing to read.
        fresh: { after: [], most: 0 },
        name: 'builds',
        read: async (context, machine) =>
            machine.name() === thisMac ? ((await builds.left?.(context)) ?? []) : [],
    };
}

function upkeep(
    files: Extension,
    declared: Declared,
    configured: Configured,
    builds: Upkeep,
): Extension {
    const { actions } = configured;
    const differs = differenceOf(files, builds);
    return {
        ...files,
        checks: [
            ...(files.checks ?? []),
            leftovers(builds),
            {
                name: 'difference',
                read: async (context, machine) =>
                    await actions.findings(
                        context,
                        async () => await differs(context, machine),
                        machine.name(),
                    ),
            },
        ],
        jobs: [
            {
                name: 'upkeep',
                acts: { bound: 1800 },
                every: 60,
                why: 'a machine is updated in the night, at the hour its owner chose',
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
                        alone: (...images) => exclusiveMaintenance(context, images),
                        differs: async () => await differs(context, machine),
                        hour: async () => {
                            const [, raw] = await declared(context, name, 'update-at');
                            return override(raw);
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

function differenceOf(files: Extension, builds: Upkeep) {
    return async (context: Context, machine: Machine): Promise<boolean> => {
        const router = new Router();
        router.list(...(files.calls ?? []).map((one) => one(machine)));
        const read = await ask(context, router, builds.listing, {});
        return read.files.some((file) => !file.matches && file.refused === undefined);
    };
}
