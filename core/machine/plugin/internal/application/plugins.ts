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
import { notInstalled, noWay } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { confirmed, confirming, withAgreed } from './confirming.ts';
import { still } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { keysOf, methodTo, movable, updatable } from './managed.ts';
import { missingPlugin, recordNamed, sourcedNames } from './naming.ts';
import { installs, removals } from './planning.ts';
import { errorOf, read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { refreshed } from './refreshed.ts';
import { asked, doneOf, run } from './running.ts';
import { saidLeft, saidStays } from './saying.ts';
import { digestOf, scriptsOf, seenOf } from './seen.ts';
import { put, settled } from './settling.ts';
import { rightful } from './sharing.ts';
import { present } from './standing.ts';
import { switched } from './switching.ts';
import { systemOf } from './system.ts';
import { sightedHere, typedOf } from './typed.ts';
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
        const notices = await sightedHere(context, { handed: this.#handed, machine }, records).then(
            async (seen) => await saidLeft(context, machine, seen),
            (error: unknown) => [
                `The tools Spwn did not install could not be read: ${errorOf(error).message}`,
            ],
        );
        return {
            machine: machine.name(),
            plugins: records.map((record) => ({
                added: record.added,
                ...(record.begun === true ? { begun: true } : {}),
                names: record.names,
                plugin: record.plugin,
                way: record.way,
            })),
            ...(notices.length === 0 ? {} : { notices }),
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

    // invariant: a plan reads the records and each manager as the user, and answers the steps the install would carry,
    // in order, the refresh first; it runs no step, writes no record, asks no root and never touches the machine's lists
    // of apt: a version is read from apt's archive as it stands now, refreshed into a folder of the plan's own and
    // removed after (156, QA-FINAL's N2). A script its maker serves is fetched as the install fetches it, named by its
    // address and the plugin's sum, and held in the digest by the sum of its bytes, which a notice says.
    async plan(context: Context, machine: Machine, input: PluginsInput): Promise<Planned> {
        const records = await recordsOf(context, this.#handed, machine);
        const wanted = await sourcedNames(context, this.#handed.library, input.plugin);
        const planned = await installs(context, this.#handed, machine, {
            fetches: true,
            named: wanted,
            policies: await followedPolicies(context, this.#handed, machine),
            records,
            wanted,
        });
        const { needed } = planned;
        const { acts } = await confirming(context, machine, records, needed);
        const shown = [...acts, ...refreshed(planned.acts)];
        const scripts = scriptsOf(planned.acts);
        const notices = [
            ...planned.notices.map((notice) => notice.says),
            ...(await saidLeft(context, machine, planned.seen ?? [])),
            ...scripts.map(
                ({ plugin, sum }) =>
                    `${plugin}: this plan read its script at sha256:${sum}. An install given this digest runs those bytes or refuses`,
            ),
        ];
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

    // invariant: a digest mismatch precedes authorization and every record write.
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
        const at = { handed: this.#handed, machine };
        const needed = input.seen === null ? [] : plan.needed;
        const asking = await confirming(context, machine, records, needed);
        seenOf(input.seen, machine.name(), [...asking.acts, ...acts]);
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
        return withAgreed(await settled(context, at, carried), {
            ...yes,
            left: [...yes.left, ...(await saidLeft(context, machine, plan.seen ?? []))],
        });
    }

    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const at = { handed: this.#handed, machine };
        const typed = words(input.plugin ?? '');
        const { named: only, seen } =
            typed.length === 0
                ? { named: [], seen: await sightedHere(context, at, records) }
                : await typedOf(context, at, records, typed);
        const keys = await keysOf(context, this.#handed.library, input.manager);
        const chosen = records.filter(
            (record) =>
                (typed.length === 0 || only.includes(record.plugin)) &&
                (keys.length === 0 || keys.includes(record.way)),
        );
        updatable(await followedPolicies(context, this.#handed, machine), chosen);
        const { here, left: gone } = await unlessGone(context, this.#handed, machine, chosen);
        const { acts, besides, left } = await updatedAll(
            context,
            at,
            here,
            async (all) => await rightful(context, at, here, all),
        );
        const carried = await run(context, this.#handed, machine, {
            acts: refreshed(acts),
            records: here.filter((record) => acts.some((act) => act.plugin === record.plugin)),
            update: left,
            begun: nothing,
            ready: async () => {
                await still(context, machine, acts);
            },
        });
        const moved = await settled(context, at, carried);
        const there = seen.filter((one) => keys.length === 0 || keys.includes(one.way));
        const says = [
            ...[...gone, ...besides].map((one) => one.says),
            ...(await saidLeft(context, machine, there)),
        ];
        return says.length === 0
            ? moved
            : { ...moved, notices: [...says, ...(moved.notices ?? [])] };
    }

    async remove(context: Context, machine: Machine, input: PluginsInput): Promise<Changed> {
        const records = await recordsOf(context, this.#handed, machine);
        const at = { handed: this.#handed, machine };
        const { named, seen } = await typedOf(context, at, records, words(input.plugin));
        const plan = await removals(context, this.#handed, machine, { names: named, records });
        const carried = await run(context, this.#handed, machine, {
            acts: plan.acts,
            begun: nothing,
            ready: nothing,
        });
        const notices = [...plan.notices, ...(await saidStays(context, machine, seen, []))];
        return await settled(context, at, carried, { ...plan, notices });
    }

    async move(context: Context, machine: Machine, typed: MoveInput): Promise<Changed> {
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
        const at = { handed: this.#handed, machine };
        return await switched(context, at, { app, old, records, source, to });
    }
}
