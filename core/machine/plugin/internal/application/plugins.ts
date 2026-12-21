import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Carries, Changed, Planned, Shown } from '../../contract/documents.ts';
import type {
    InstallInput,
    ListInput,
    MoveInput,
    PluginsInput,
    ShowInput,
    UpdateInput,
} from '../../contract/inputs.ts';
import { notInstalled, noWay, stepFailed } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { installs as installing, names } from '../domain/steps.ts';
import { begun } from './beginning.ts';
import { acted, afresh, still } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { inventories } from './held.ts';
import { accountOf, programOf } from './later.ts';
import { keysOf, methodTo, movable, updatable } from './managed.ts';
import { missingPlugin, recorded, recordNamed, sourcedNames } from './naming.ts';
import { installs, removals } from './planning.ts';
import type { Planned as Plan } from './planning.ts';
import { read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { refreshed } from './refreshed.ts';
import { asked, doneOf, run } from './running.ts';
import { digestOf, seenOf } from './seen.ts';
import { reversioned, settled } from './settling.ts';
import { starting } from './starting.ts';
import { systemOf } from './system.ts';
import { updatedAll } from './updating.ts';

// value: what a plan that begins no record, or asks no manager again, does in its place: nothing.
async function nothing(): Promise<void> {
    await Promise.resolve();
}

function words(given: string): readonly string[] {
    return given.split(/\s+/u).filter((one) => one !== '');
}

export class Plugins {
    readonly #handed: Handed;

    constructor(handed: Handed) {
        this.#handed = handed;
    }

    async list(context: Context, machine: Machine, _input: ListInput): Promise<Carries> {
        const records = await recordsOf(context, this.#handed, machine);
        return {
            machine: machine.name(),
            plugins: records.map((record) => ({
                added: record.added,
                ...(record.begun === true ? { begun: true } : {}),
                names: record.names,
                plugin: record.plugin,
                way: record.way,
            })),
        };
    }

    async show(context: Context, machine: Machine, input: ShowInput): Promise<Shown> {
        const records = await recordsOf(context, this.#handed, machine);
        const chosen = await read(context, this.#handed, machine, {
            requiring: false,
            wanted: await sourcedNames(context, this.#handed.library, input.plugin),
        });
        const one = chosen.at(-1);
        if (one === undefined) {
            throw await missingPlugin(context, this.#handed.library, input.plugin);
        }
        const at = records.find((record) => record.plugin === one.name);
        return {
            added: at?.added ?? [],
            installed: at !== undefined && at.begun !== true,
            names: at?.names ?? [],
            plugin: one.name,
            requires: [...(one.manifest.requires ?? [])],
            summary: one.manifest.summary,
            way: at?.way ?? (one.method === undefined ? '' : way(one.method)),
        };
    }

    // invariant: a plan reads the records and each manager as the user, and answers the steps the install would carry,
    // in order, the refresh first; it fetches no script, runs no step, writes no record, asks no root and never touches
    // the machine's lists of apt: a version is read from apt's archive as it stands now, refreshed into a folder of the
    // plan's own and removed after (156, QA-FINAL's N2), and a fetched script named by its address and the plugin's sum.
    async plan(context: Context, machine: Machine, input: PluginsInput): Promise<Planned> {
        const records = await recordsOf(context, this.#handed, machine);
        const wanted = await sourcedNames(context, this.#handed.library, input.plugin);
        const planned = await installs(context, this.#handed, machine, {
            fetches: false,
            named: wanted,
            policies: await followedPolicies(context, this.#handed, machine),
            records,
            wanted,
        });
        const steps = refreshed(planned.acts).map(doneOf);
        const notices = planned.notices.map((notice) => notice.says);
        return {
            digest: digestOf(machine.name(), steps),
            machine: machine.name(),
            steps,
            ...(notices.length === 0 ? {} : { notices }),
        };
    }

    // invariant: a plugin no source of the Library holds is named before an install asks anything, its word or its
    // yes (E2E-FIX-A #13): the first such name is `plugins.unknown`. A name whose plugin cannot be read, or a Library
    // that cannot be listed, says nothing here, and the install reads it as it always did.
    async known(context: Context, given: string): Promise<void> {
        const { library } = this.#handed;
        const wanted = await sourcedNames(context, library, given).catch(() => []);
        for (const name of wanted) {
            const found = await library.plugin(context, name).then(
                ([, held]) => held,
                () => true,
            );
            if (!found) {
                throw await missingPlugin(context, library, name);
            }
        }
    }

    // invariant: direct installs and moves use the same staged records and final check as the Machinefile key.
    async install(context: Context, machine: Machine, input: InstallInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const wanted = await sourcedNames(context, this.#handed.library, input.plugin);
        const plan = await installs(context, this.#handed, machine, {
            fetches: true,
            named: wanted,
            policies: await followedPolicies(context, this.#handed, machine),
            records,
            wanted,
        });
        const acts = refreshed(plan.acts);
        seenOf(input.seen, machine.name(), acts.map(doneOf));
        asked(context, plan.acts);
        return await this.#install(context, machine, plan);
    }

    async #install(
        context: Context,
        machine: Machine,
        plan: Pick<Plan, 'acts' | 'records'>,
    ): Promise<Changed> {
        const acts = refreshed(plan.acts);
        const start = starting(context, this.#handed, machine, plan);
        const carried = await run(context, this.#handed, machine, {
            acts,
            before: start.before,
            begun: start.begun,
            ready: async () => {
                await still(context, machine, plan.acts);
            },
        });
        return await settled(context, this.#handed, machine, {
            acts,
            carried,
            records: start.records,
        });
    }

    // invariant: an update runs the manager of each record again, for the names it holds, and keeps its record as it
    // is but for the version each name was updated to, read once the manager ran (`reversioned`). `--manager` takes the
    // records of every key that manager answers to (`keysOf`). A record whose app changed since its install, or whose
    // manager the file the machine follows forbids for it
    // (`updatable`) refuses the update before anything runs, and so does a manager that, asked again before its first
    // change (before root is asked, or by apt once the plan's refresh of its lists ran), no longer holds a name at the
    // version the plan named.
    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const only = recordNamed(records, words(input.plugin ?? ''));
        recorded(records, only);
        const keys = await keysOf(context, this.#handed.library, input.manager);
        const chosen = records.filter(
            (record) =>
                (only.length === 0 || only.includes(record.plugin)) &&
                (keys.length === 0 || keys.includes(record.way)),
        );
        updatable(await followedPolicies(context, this.#handed, machine), chosen);
        const acts = await updatedAll(context, this.#handed, machine, chosen);
        const carried = await run(context, this.#handed, machine, {
            acts: refreshed(acts),
            begun: nothing,
            ready: async () => {
                await still(context, machine, acts);
            },
        });
        if (!carried.unsupervised) {
            try {
                await reversioned(context, this.#handed, machine, {
                    ran: carried.ran,
                    records: chosen.filter((record) =>
                        acts.some((act) => act.plugin === record.plugin),
                    ),
                });
            } catch (error) {
                if (carried.failed === undefined) {
                    throw error;
                }
            }
        }
        if (carried.failed !== undefined) {
            throw carried.failed;
        }
        return carried.changed;
    }

    // invariant: a removal reads every record of the machine first, and one it cannot read refuses it before anything
    // runs. It takes only what the plugin's record says its install added, of that only what the machine holds and no
    // other record holds, and reads the manager's simulation first: one that would remove any other program refuses it
    // before anything runs. Suspend removal rights before the command so even a failed deletion of the
    // record cannot authorize the removal of a new package under the old name.
    async remove(context: Context, machine: Machine, input: PluginsInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const named = recordNamed(records, words(input.plugin));
        recorded(records, named);
        const plan = await removals(context, this.#handed, machine, { names: named, records });
        const carried = await run(context, this.#handed, machine, {
            acts: plan.acts,
            begun: starting(context, this.#handed, machine, plan).begun,
            ready: nothing,
        });
        return await settled(context, this.#handed, machine, {
            acts: plan.acts,
            carried,
            records: plan.records,
        });
    }

    // invariant: a move checks policy and the new manager's versions before removing the old copy.
    // It checks those versions again before starting the new record and reads the inventory
    // after the last step. Failure after removal can leave the old copy gone.
    async move(context: Context, machine: Machine, typed: MoveInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const input = { ...typed, plugin: recordNamed(records, [typed.plugin])[0] ?? typed.plugin };
        const previous = records.find((record) => record.plugin === input.plugin);
        if (previous === undefined) {
            throw notInstalled.of(input.plugin);
        }
        const [manifest, found, source] = await this.#handed.library.plugin(context, input.plugin);
        if (!found || manifest === undefined) {
            throw await missingPlugin(context, this.#handed.library, input.plugin);
        }
        const { app } = manifest;
        if (app === undefined) {
            throw noWay.of(`${input.plugin} by ${input.to}`);
        }
        const from = previous.way;
        const to = methodTo(
            app,
            { from, keys: await keysOf(context, this.#handed.library, input.to), ...input },
            await systemOf(context, machine, this.#handed.wait),
        );
        const by = way(to);
        movable(await followedPolicies(context, this.#handed, machine), input.plugin, by);
        const held = await afresh(context, machine, { plugin: input.plugin, way: by }, names(to));
        const acts = acted(
            input.plugin,
            installing(input.plugin, app, to, {
                body: '',
                held,
                source,
                program: await programOf(context, machine, to),
                user: await accountOf(context, machine, to),
            }),
            { fetched: false, held, names: names(to), way: by },
        );
        const removed = await this.remove(context, machine, { plugin: input.plugin });
        const remaining = await recordsOf(context, this.#handed, machine);
        const shared = remaining.find((record) => record.plugin === input.plugin);
        if (shared !== undefined && shared.way !== by) {
            throw stepFailed.of(`${input.plugin}: another plugin still needs its packages`);
        }
        const { attempt } = await begun(
            machine,
            { method: to, name: input.plugin, source },
            shared,
            {
                inventory: inventories(context, machine),
                brought: new Set(),
                previous,
            },
        );
        if (attempt === undefined) {
            throw noWay.of(input.plugin);
        }
        const changed = await this.#install(context, machine, { acts, records: [attempt] });
        return { machine: changed.machine, steps: [...removed.steps, ...changed.steps] };
    }
}
