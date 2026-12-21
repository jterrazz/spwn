import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Carries, Changed, Install, Planned, Shown } from '../../contract/documents.ts';
import type {
    InstallInput,
    ListInput,
    MoveInput,
    PluginsInput,
    ShowInput,
    UpdateInput,
} from '../../contract/inputs.ts';
import { notInstalled, noWay } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { installs as installing, names } from '../domain/steps.ts';
import { acted, afresh, still } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { accountOf, programOf } from './later.ts';
import { keysOf, methodTo, movable, updatable } from './managed.ts';
import { missingPlugin, recorded, recordNamed, sourcedNames } from './naming.ts';
import { installs, removals } from './planning.ts';
import { read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { refreshed } from './refreshed.ts';
import { asked, doneOf, run } from './running.ts';
import { digestOf, seenOf } from './seen.ts';
import { reversioned, settled } from './settling.ts';
import { movedTo, rechecking, starting, written } from './starting.ts';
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

    // invariant: an install reads every record of the machine first, and one it cannot read refuses it before anything
    // runs. The plan, each plugin after what it requires, is whole before any step runs; one with a step whose writes
    // cannot be said runs only on the owner's word. The record of each app is written begun before its manager runs,
    // once the rights of an administrator the plan asks were given, never before: a plan refused them wrote none,
    // and the machine is read again after it ran, however it ended: the record keeps what the machine holds then and
    // stays begun when required packages are missing. A killed guard leaves it begun without a read and the next install
    // runs every step again. A record keeps the digest of the plugin it ran, every byte of its file and of each file
    // it takes from the store: a recorded plugin
    // of which a byte changed since refuses the plan unless the owner named it again, which runs the new plugin over
    // the record, by the same way, and keeps what both added. Each manager says it holds exactly one package of each
    // name asked before the plan is whole, and is asked again, still at the version the plan named, before the first
    // record is written. A script's record is settled only once its script ran to its end, and stays begun
    // otherwise. Handed the digest of a plan shown, it runs that plan or nothing (`seenOf`).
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
            progress: plan.progress,
            removal: false,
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
    // before anything runs. Its record then keeps only what the machine still holds, unless the guard of an admin step
    // was killed, which leaves it as it was.
    async remove(context: Context, machine: Machine, input: PluginsInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const named = recordNamed(records, words(input.plugin));
        recorded(records, named);
        const plan = await removals(context, this.#handed, machine, { names: named, records });
        const carried = await run(context, this.#handed, machine, {
            acts: plan.acts,
            begun: nothing,
            ready: nothing,
        });
        return await settled(context, this.#handed, machine, {
            acts: plan.acts,
            carried,
            records: plan.records,
            removal: true,
        });
    }

    // invariant: a move installs the plugin by the method of the manager named, by any key it answers to, before its old
    // copy is removed, and never by one the file the machine follows forbids for it (`movable`); the record follows the
    // new copy: written begun before the first step of its install, and settled only once the
    // machine is read again after the last. The manager named says it holds exactly one package of each name before
    // anything is removed, and is asked again once the old copy is removed: a name no longer held at the version the
    // plan named refuses the new install before its record is written and any of its steps runs.
    async move(context: Context, machine: Machine, typed: MoveInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const input = { ...typed, plugin: recordNamed(records, [typed.plugin])[0] ?? typed.plugin };
        if (!records.some((record) => record.plugin === input.plugin)) {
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
        const from = records.find((record) => record.plugin === input.plugin)?.way ?? '';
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
        const started: Install[] = [];
        const carrying = refreshed(acts);
        const moving = { names: names(to), plugin: input.plugin, source, way: by };
        const carried = await run(context, this.#handed, machine, {
            acts: carrying,
            before: rechecking(context, machine, started),
            begun: async () => {
                const record = await movedTo(context, machine, moving);
                await written(context, this.#handed, record);
                started.push(record);
            },
            ready: async () => {
                await still(context, machine, acts);
            },
        });
        const changed = await settled(context, this.#handed, machine, {
            acts: carrying,
            carried,
            records: started,
            removal: false,
        });
        return { machine: changed.machine, steps: [...removed.steps, ...changed.steps] };
    }
}
