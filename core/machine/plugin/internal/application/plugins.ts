import type { Machine } from '../../../../extension/machine.ts';
import type { Plan as Foretold } from '../../../../kernel/call/call.ts';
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
import { notInstalled, noWay } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { confirmed, confirming, withAgreed } from './confirming.ts';
import { still } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { foretold } from './foretelling.ts';
import type { Foresees } from './foretelling.ts';
import { keysOf, methodTo, movable, updatable } from './managed.ts';
import { missingPlugin, recorded, recordNamed, sourcedNames } from './naming.ts';
import { installs, removals } from './planning.ts';
import type { Act } from './planning.ts';
import { read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { refreshed } from './refreshed.ts';
import { asked, doneOf, run } from './running.ts';
import { saidLeft } from './saying.ts';
import { digestOf, scriptsOf, seenOf } from './seen.ts';
import { put, settled } from './settling.ts';
import { rightful } from './sharing.ts';
import { present } from './standing.ts';
import { foreseen, switched } from './switching.ts';
import type { Moving } from './switching.ts';
import { systemOf } from './system.ts';
import { unlessGone, updatedAll } from './updating.ts';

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
        const installed = await present(context, machine, one, at);
        return {
            added: at?.added ?? [],
            installed,
            names: at?.names ?? [],
            plugin: one.name,
            requires: [...(one.manifest.requires ?? [])],
            summary: one.manifest.summary,
            way: at?.way ?? (one.method === undefined ? '' : way(one.method)),
        };
    }

    // value: the plan of an install of the plugins typed, and what it says with no step.
    async #installing(context: Context, machine: Machine, typed: string) {
        const records = await recordsOf(context, this.#handed, machine);
        const wanted = await sourcedNames(context, this.#handed.library, typed);
        const planned = await installs(context, this.#handed, machine, {
            fetches: true,
            named: wanted,
            policies: await followedPolicies(context, this.#handed, machine),
            records,
            wanted,
        });
        const notices = [
            ...planned.notices.map((notice) => notice.says),
            ...scriptsOf(planned.acts).map(
                ({ plugin, sum }) =>
                    `${plugin}: this plan read its script at sha256:${sum}. An install given this digest runs those bytes or refuses`,
            ),
        ];
        return { notices, planned, records };
    }

    // invariant: a plan reads the records and each manager as the user, and answers the steps the install would carry,
    // in order, the refresh first; it runs no step, writes no record, asks no root and never touches the machine's lists
    // of apt: a version is read from apt's archive as it stands now, refreshed into a folder plans keep
    // (156, QA-FINAL's N2). A script its maker serves is fetched as the install fetches it, named by its
    // address and the plugin's sum, and held in the digest by the sum of its bytes, which a notice says.
    async plan(context: Context, machine: Machine, input: PluginsInput): Promise<Planned> {
        const { notices, planned, records } = await this.#installing(
            context,
            machine,
            input.plugin,
        );
        const { acts } = await confirming(context, machine, records, planned.needed);
        const shown = [...acts, ...refreshed(planned.acts)];
        return {
            digest: digestOf(machine.name(), shown),
            machine: machine.name(),
            steps: shown.map(doneOf),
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

    // invariant: a digest mismatch precedes authorization and every record write. An install given no digest asks a
    // person nothing about the copies of old records.
    async #seen(context: Context, machine: Machine, input: InstallInput) {
        const planning = await this.#installing(context, machine, input.plugin);
        const { needed, acts: planned } = planning.planned;
        const acts = refreshed(planned);
        const waiting = input.seen === null ? [] : needed;
        const asking = await confirming(context, machine, planning.records, waiting);
        seenOf(input.seen, machine.name(), [...asking.acts, ...acts]);
        return { ...planning, acts, asking };
    }

    async install(context: Context, machine: Machine, input: InstallInput): Promise<Changed> {
        const { acts, asking, planned: plan } = await this.#seen(context, machine, input);
        const at = { handed: this.#handed, machine };
        asked(context, plan.acts);
        const yes = await confirmed(context, at, asking, plan.records);
        const carried = await run(context, this.#handed, machine, {
            acts,
            records: yes.begun,
            begun: async () => {
                await put(context, this.#handed, yes.begun);
            },
            ready: async () => {
                await still(context, machine, plan.acts);
            },
        });
        return withAgreed(await settled(context, at, carried), { ...yes, besides: plan.besides });
    }

    async #updating(context: Context, machine: Machine, input: UpdateInput, plans = false) {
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
        const at = { handed: this.#handed, machine, plans };
        const { here, left: gone } = await unlessGone(context, this.#handed, machine, chosen);
        const { acts, besides, left } = await updatedAll(
            context,
            at,
            here,
            async (all) => await rightful(context, at, here, all),
        );
        return { acts, here, left, says: [...gone, ...besides].map((one) => one.says) };
    }

    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Changed> {
        const { acts, here, left, says } = await this.#updating(context, machine, input);
        const carried = await run(context, this.#handed, machine, {
            acts: refreshed(acts),
            records: here.filter((record) => acts.some((act) => act.plugin === record.plugin)),
            update: left,
            begun: nothing,
            ready: async () => {
                await still(context, machine, acts);
            },
        });
        const moved = await settled(context, { handed: this.#handed, machine }, carried);
        return says.length === 0
            ? moved
            : { ...moved, notices: [...says, ...(moved.notices ?? [])] };
    }

    async #removing(context: Context, machine: Machine, input: PluginsInput) {
        const records = await recordsOf(context, this.#handed, machine);
        const named = recordNamed(records, words(input.plugin));
        recorded(records, named);
        return await removals(context, this.#handed, machine, { names: named, records });
    }

    async remove(context: Context, machine: Machine, input: PluginsInput): Promise<Changed> {
        const plan = await this.#removing(context, machine, input);
        const carried = await run(context, this.#handed, machine, {
            acts: plan.acts,
            begun: nothing,
            ready: nothing,
        });
        return await settled(context, { handed: this.#handed, machine }, carried, plan);
    }

    async #moving(context: Context, machine: Machine, typed: MoveInput): Promise<Moving> {
        const records = await recordsOf(context, this.#handed, machine);
        const plugin = recordNamed(records, [typed.plugin])[0] ?? typed.plugin;
        const old = records.find((record) => record.plugin === plugin);
        if (old === undefined) {
            throw notInstalled.of(plugin);
        }
        const [manifest, found, source] = await this.#handed.library.plugin(context, plugin);
        if (!found || manifest === undefined) {
            throw await missingPlugin(context, this.#handed.library, plugin);
        }
        const { app } = manifest;
        if (app === undefined) {
            throw noWay.of(`${plugin} by ${typed.to}`);
        }
        const keys = await keysOf(context, this.#handed.library, typed.to);
        const to = methodTo(
            app,
            { ...typed, from: old.way, keys, plugin },
            await systemOf(context, machine, this.#handed.wait),
        );
        movable(await followedPolicies(context, this.#handed, machine), plugin, way(to));
        return { app, old, records, source, to };
    }

    async move(context: Context, machine: Machine, typed: MoveInput): Promise<Changed> {
        const moving = await this.#moving(context, machine, typed);
        return await switched(context, { handed: this.#handed, machine }, moving);
    }

    // value: what each act would do on a machine, planned as the act plans it: no step runs, no record is written and
    // no root is asked.
    foreseeing(machine: Machine): Foresees {
        const told = async (
            context: Context,
            acts: readonly Act[],
            notices: readonly string[] = [],
        ): Promise<Foretold> => await foretold(context, this.#handed, machine, { acts, notices });
        return {
            install: async (context, input) => {
                const { acts, asking, notices } = await this.#seen(context, machine, input);
                return await told(context, [...asking.acts, ...acts], notices);
            },
            move: async (context, input) => {
                const at = { handed: this.#handed, machine };
                const moved = await foreseen(
                    context,
                    at,
                    await this.#moving(context, machine, input),
                );
                return await told(context, moved.acts, moved.notices);
            },
            remove: async (context, input) => {
                const { acts, notices } = await this.#removing(context, machine, input);
                const says = notices.map((one) => one.says);
                return await told(context, acts, says);
            },
            update: async (context, input) => {
                const { acts, left, says } = await this.#updating(context, machine, input, true);
                const stays = await saidLeft(context, machine, left);
                return await told(context, refreshed(acts), [...says, ...stays]);
            },
        };
    }
}
