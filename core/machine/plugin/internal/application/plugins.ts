import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { App, Method } from '../../../../plugin/manifest.ts';
import type { Carries, Changed, Install, Planned, Shown } from '../../contract/documents.ts';
import type {
    InstallInput,
    ListInput,
    MoveInput,
    PluginsInput,
    ShowInput,
    UpdateInput,
} from '../../contract/inputs.ts';
import { notInstalled, noWay, unknown } from '../../contract/modes.ts';
import { choose, way } from '../domain/method.ts';
import { installs as installing, manager, names } from '../domain/steps.ts';
import { acted, afresh, still } from './exact.ts';
import { namedIn, sourcedNames } from './naming.ts';
import { installs, removals } from './planning.ts';
import type { Act } from './planning.ts';
import { read, recordsOf, systemOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { refreshed } from './refreshed.ts';
import { asked, doneOf, finished, run } from './running.ts';
import type { Carried } from './running.ts';
import { digestOf, seenOf } from './seen.ts';
import { cut, movedTo, put, settle } from './settling.ts';
import { updatedAll } from './updating.ts';

function words(given: string): readonly string[] {
    return given.split(/\s+/u).filter((one) => one !== '');
}

// value: what a plan answers: what ran, or, a step failed, the failure; the record of an install whose guard was
// killed stays begun, holding what the steps begun may have added, and that of a removal is left as it was.
async function settled(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: {
        readonly acts: readonly Act[];
        readonly carried: Carried;
        readonly records: readonly Install[];
        readonly removal: boolean;
    },
): Promise<Changed> {
    const { carried } = given;
    if (carried.unsupervised && !given.removal) {
        await cut(context, handed, {
            acts: given.acts,
            ran: carried.changed.steps.length,
            records: given.records,
        });
    }
    if (!carried.unsupervised) {
        try {
            await settle(context, handed, machine, {
                finished: finished(given.acts, carried.changed),
                records: given.records,
                removal: given.removal,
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

// value: the method of the manager a move names that fits the machine's system and asks it for a name; none refuses
// the move.
function methodTo(
    app: App,
    input: MoveInput,
    system: Awaited<ReturnType<typeof systemOf>>,
): Method {
    const fits = (method: Method): boolean => {
        try {
            choose(input.plugin, { methods: [method] }, system);
            return true;
        } catch {
            return false;
        }
    };
    const to = app.methods.find(
        (method) => manager(way(method)) === input.to && names(method).length > 0 && fits(method),
    );
    if (to === undefined) {
        throw noWay.of(`${input.plugin} by ${input.to}`);
    }
    return to;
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
            throw unknown.of(input.plugin);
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
            records,
            wanted,
        });
        const steps = refreshed(planned.acts).map(doneOf);
        return { digest: digestOf(machine.name(), steps), machine: machine.name(), steps };
    }

    // invariant: an install reads every record of the machine first, and one it cannot read refuses it before anything
    // runs. The plan, each plugin after what it requires, is whole before any step runs; one with a step whose writes
    // cannot be said runs only on the owner's word. The record of each app is written begun before its manager runs,
    // and the machine is read again after it ran, however it ended: the record keeps what the machine holds then and
    // is no longer begun, unless the guard of an admin step was killed, which leaves it begun, so the next install
    // runs every step again. A record keeps the digest of the plugin it ran, every byte of its file and of each file
    // it takes from the store, and a script fetched from its address the digest of the body it ran: a recorded plugin
    // of which a byte changed since refuses the plan unless the owner named it again, which runs the new plugin over
    // the record, by the same way, and keeps what both added. Each manager says it holds exactly one package of each
    // name asked before the plan is whole, and is asked again, still at the version the plan named, before the first
    // record is written. A script's record is kept only once its script ran to its end. Handed the digest of a plan
    // shown, it runs that plan or nothing (`seenOf`).
    async install(context: Context, machine: Machine, input: InstallInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const wanted = await sourcedNames(context, this.#handed.library, input.plugin);
        const plan = await installs(context, this.#handed, machine, {
            fetches: true,
            named: wanted,
            records,
            wanted,
        });
        const acts = refreshed(plan.acts);
        seenOf(input.seen, machine.name(), acts.map(doneOf));
        asked(context, plan.acts);
        const carried = await run(context, this.#handed, machine, {
            acts,
            ready: async () => {
                await still(context, machine, plan.acts);
                await put(context, this.#handed, plan.records);
            },
        });
        return await settled(context, this.#handed, machine, {
            acts,
            carried,
            records: plan.records,
            removal: false,
        });
    }

    // invariant: an update runs the manager of each record again, for the names it holds, and keeps its record as it
    // is; a record whose app changed since its install, or whose script's body is no longer the one it ran, refuses
    // the update before anything runs, and so does a manager that, asked again before its first change (before root is
    // asked, or by apt once the plan's refresh of its lists ran), no longer holds a name at the version the plan named.
    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const only = namedIn(
            records.map((record) => record.plugin),
            words(input.plugin ?? ''),
        );
        const chosen = records.filter(
            (record) =>
                (only.length === 0 || only.includes(record.plugin)) &&
                (input.manager === '' || manager(record.way) === input.manager),
        );
        const acts = await updatedAll(context, this.#handed, machine, chosen);
        const carried = await run(context, this.#handed, machine, {
            acts: refreshed(acts),
            ready: async () => {
                await still(context, machine, acts);
            },
        });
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
        const named = namedIn(
            records.map((record) => record.plugin),
            words(input.plugin),
        );
        const missing = named.find((name) => !records.some((record) => record.plugin === name));
        if (missing !== undefined) {
            throw notInstalled.of(missing);
        }
        const plan = await removals(context, this.#handed, machine, { names: named, records });
        const carried = await run(context, this.#handed, machine, {
            acts: plan.acts,
            ready: async () => {
                await Promise.resolve();
            },
        });
        return await settled(context, this.#handed, machine, {
            acts: plan.acts,
            carried,
            records: plan.records,
            removal: true,
        });
    }

    // invariant: a move installs the plugin by the method of the manager named before its old copy is removed, and the
    // record follows the new copy: written begun before the first step of its install, and settled only once the
    // machine is read again after the last. The manager named says it holds exactly one package of each name before
    // anything is removed, and is asked again once the old copy is removed: a name no longer held at the version the
    // plan named refuses the new install before its record is written and any of its steps runs.
    async move(context: Context, machine: Machine, asked: MoveInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const [plugin = asked.plugin] = namedIn(
            records.map((record) => record.plugin),
            [asked.plugin],
        );
        const input = { ...asked, plugin };
        if (!records.some((record) => record.plugin === input.plugin)) {
            throw notInstalled.of(input.plugin);
        }
        const [manifest, found, source] = await this.#handed.library.plugin(context, input.plugin);
        if (!found || manifest === undefined) {
            throw unknown.of(input.plugin);
        }
        const { app } = manifest;
        if (app === undefined) {
            throw noWay.of(`${input.plugin} by ${input.to}`);
        }
        const to = methodTo(app, input, await systemOf(context, machine));
        const by = way(to);
        const held = await afresh(context, machine, { plugin: input.plugin, way: by }, names(to));
        const acts = acted(
            input.plugin,
            installing(input.plugin, app, to, { body: '', held, source }),
            {
                fetched: false,
                held,
                names: names(to),
                way: by,
            },
        );
        const removed = await this.remove(context, machine, { plugin: input.plugin });
        const started: Install[] = [];
        const carrying = refreshed(acts);
        const moving = { names: names(to), plugin: input.plugin, source, way: by };
        const carried = await run(context, this.#handed, machine, {
            acts: carrying,
            ready: async () => {
                await still(context, machine, acts);
                started.push(await movedTo(context, machine, moving));
                await put(context, this.#handed, started);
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
