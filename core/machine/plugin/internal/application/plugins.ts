import type { Machine } from '../../../../extension/machine.ts';
import type { Plan as Foretold } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { judged } from '../../../../kernel/confirmation/known.ts';
import type { Carries, Changed, Planned, Shown } from '../../contract/documents.ts';
import type {
    InstallInput,
    ListInput,
    MoveInput,
    PluginsInput,
    ShowInput,
    UpdateInput,
} from '../../contract/inputs.ts';
import { stepFailed } from '../../contract/modes.ts';
import { way } from '../domain/method.ts';
import { afterwards } from './allowing.ts';
import { appsApart } from './apart.ts';
import { movingOf, updatingOf, words } from './choosing.ts';
import { confirmed, confirming, withAgreed } from './confirming.ts';
import { still } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { foretold } from './foretelling.ts';
import type { Foresees } from './foretelling.ts';
import { missingPlugin, sourcedNames } from './naming.ts';
import { tellMoved } from './parting.ts';
import { installs, removals } from './planning.ts';
import type { Act, Planned as Installing } from './planning.ts';
import { read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { refreshed } from './refreshed.ts';
import { asked, doneOf, run } from './running.ts';
import { saidLeft, saidStays } from './saying.ts';
import { digestOf, scriptsOf, seenOf } from './seen.ts';
import { put, settled } from './settling.ts';
import { present, versionsOf } from './standing.ts';
import { foreseen, switched } from './switching.ts';
import { unlooked } from './terminal.ts';
import { sightedHere, typedOf } from './typed.ts';
import { updatePlan } from './updateplan.ts';

// value: what a plan that begins no record, or asks no manager again, does in its place: nothing.
async function nothing(): Promise<void> {
    await Promise.resolve();
}

// value: what an install says beside its steps, in its plan.
async function besideOf(context: Context, machine: Machine, planned: Installing) {
    return [
        ...planned.notices.map((notice) => notice.says),
        ...(await saidLeft(context, machine, planned.seen ?? [])),
        ...scriptsOf(planned.acts).map(
            ({ plugin, sum }) =>
                `${plugin}: this plan read its script at sha256:${sum}. An install given this digest runs those bytes or refuses`,
        ),
    ];
}

export class Plugins {
    readonly #handed: Handed;

    constructor(handed: Handed) {
        this.#handed = handed;
    }

    async list(context: Context, machine: Machine, _input: ListInput): Promise<Carries> {
        const records = await recordsOf(context, this.#handed, machine);
        const at = { handed: this.#handed, machine };
        const [{ seen, unread }, others] = await Promise.all([
            sightedHere(context, at, records),
            appsApart(context, at, records),
        ]);
        const left = seen.filter((one) => !others.apps.some((app) => app.plugin === one.plugin));
        const notices = [...(await saidLeft(context, machine, left)), ...unread, ...others.unread];
        return {
            machine: machine.name(),
            plugins: records.map((record) => ({
                added: record.added,
                ...(record.begun === true ? { begun: true } : {}),
                names: record.names,
                plugin: record.plugin,
                way: record.way,
            })),
            ...(others.apps.length === 0 ? {} : { apps: others.apps }),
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
            ...(await versionsOf(context, machine, at)),
            way: at?.way ?? (one.method === undefined ? '' : way(one.method)),
        };
    }

    // value: the plan of an install of the plugins typed, and the records it was read against.
    async #installing(context: Context, machine: Machine, typed: string) {
        const { wait } = this.#handed;
        const records = await recordsOf(context, this.#handed, machine);
        const wanted = await sourcedNames(context, this.#handed.library, typed);
        const planned = await installs(context, this.#handed, machine, {
            fetches: true,
            named: wanted,
            policies: await followedPolicies(context, this.#handed, machine),
            records,
            wanted,
        });
        const { needed: names } = planned;
        const terminal = await unlooked(context, machine, { names, planned, wait });
        const notices = [...planned.notices, ...terminal.map((says) => ({ plugin: '', says }))];
        return { planned: { ...planned, notices }, records, terminal };
    }

    // invariant: a plan reads the records and each manager as the user, and answers the steps the install would carry,
    // in order, the refresh first; it runs no step, writes no record, asks no root and never touches the machine's lists
    // of apt: a version is read from apt's archive as it stands now, refreshed into a folder plans keep
    // (156, QA-FINAL's N2). A script its maker serves is fetched as the install fetches it, named by its
    // address and the plugin's sum, and held in the digest by the sum of its bytes, which a notice says.
    async plan(context: Context, machine: Machine, input: PluginsInput): Promise<Planned> {
        const { planned, records } = await this.#installing(context, machine, input.plugin);
        const notices = await besideOf(context, machine, planned);
        const { acts } = await confirming(context, machine, records, planned.needed);
        const shown = [...acts, ...refreshed(planned.acts)];
        return {
            digest: digestOf(machine, shown),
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
        seenOf(input.seen, machine, [...asking.acts, ...acts]);
        return { ...planning, acts, asking };
    }

    async install(context: Context, machine: Machine, input: InstallInput): Promise<Changed> {
        const seen = await this.#seen(context, machine, input);
        const { acts, asking, planned: plan, terminal } = seen;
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
        const changed = withAgreed(await settled(context, at, carried), {
            ...yes,
            besides: [...(plan.besides ?? []), ...(plan.stands ?? [])],
            left: [
                ...yes.left,
                ...terminal,
                ...(await saidLeft(context, machine, plan.seen ?? [])),
            ],
        });
        return await afterwards(context, machine, changed, {
            attended: input.attended === 'true',
            needs: plan.allows ?? [],
        });
    }

    async update(context: Context, machine: Machine, input: UpdateInput): Promise<Changed> {
        const at = { handed: this.#handed, machine };
        const found = await updatingOf(context, at, input);
        await judged(context, async () => await updatePlan(context, at, found));
        const { acts, here, left, told } = found;
        tellMoved(
            context,
            acts.map((act) => act.plugin),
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
        const says = await told();
        return says.length === 0
            ? moved
            : { ...moved, notices: [...says, ...(moved.notices ?? [])] };
    }

    async #removing(context: Context, machine: Machine, input: PluginsInput) {
        const records = await recordsOf(context, this.#handed, machine);
        const at = { handed: this.#handed, machine };
        const typed = { names: words(input.plugin), removes: true };
        const { named, seen, unread } = await typedOf(context, at, records, typed);
        const plan = await removals(context, this.#handed, machine, { names: named, records });
        if (plan.mute !== undefined && plan.mute.length > 0) {
            throw stepFailed.of(plan.mute.map((one) => one.says).join('; '));
        }
        // value: what it says beside its steps, the tools it leaves read as they then stand.
        const told = async () => [
            ...plan.notices,
            ...(await saidStays(context, machine, seen, [])),
            ...unread.map((says) => ({ plugin: '', says })),
        ];
        return { plan, told };
    }

    async remove(context: Context, machine: Machine, input: PluginsInput): Promise<Changed> {
        const at = { handed: this.#handed, machine };
        const { plan, told } = await this.#removing(context, machine, input);
        const carried = await run(context, this.#handed, machine, {
            acts: plan.acts,
            begun: nothing,
            ready: nothing,
        });
        return await settled(context, at, carried, { ...plan, notices: await told() });
    }

    async move(context: Context, machine: Machine, typed: MoveInput): Promise<Changed> {
        const at = { handed: this.#handed, machine };
        return await switched(context, at, await movingOf(context, at, typed));
    }

    // value: what each act would do on a machine, planned as the act plans it: no step runs, no record is written and
    // no root is asked.
    foreseeing(machine: Machine): Foresees {
        const at = { handed: this.#handed, machine };
        const told = async (
            context: Context,
            acts: readonly Act[],
            notices: readonly string[] = [],
        ): Promise<Foretold> => await foretold(context, this.#handed, machine, { acts, notices });
        return {
            install: async (context, input) => {
                const { acts, asking, planned } = await this.#seen(context, machine, input);
                const notices = await besideOf(context, machine, planned);
                return await told(context, [...asking.acts, ...acts], notices);
            },
            move: async (context, input) => {
                const moved = await foreseen(context, at, await movingOf(context, at, input));
                return await told(context, moved.acts, moved.notices);
            },
            remove: async (context, input) => {
                const { plan, told: says } = await this.#removing(context, machine, input);
                const notices = await says();
                return await told(
                    context,
                    plan.acts,
                    notices.map((one) => one.says),
                );
            },
            update: async (context, input) =>
                await updatePlan(context, at, await updatingOf(context, at, input)),
        };
    }
}
