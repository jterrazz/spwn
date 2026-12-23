import type { AsRoot, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { newer } from '../domain/ordering.ts';
import { same } from '../domain/record.ts';
import { onOldNode } from './choosing.ts';
import { waiting } from './confirming.ts';
import { still } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { forbiddenBy } from './managed.ts';
import type { Act } from './planning.ts';
import { errorOf, read, recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import type { LeftCopy } from './receipts.ts';
import { refreshed } from './refreshed.ts';
import type { Policies } from './resolving.ts';
import { asked, carry, onMac } from './running.ts';
import type { Carried } from './running.ts';
import { saidLeft } from './saying.ts';
import { ranOf, settled } from './settling.ts';
import { rightful } from './sharing.ts';
import { sightedOf } from './sighted.ts';
import { goneOf, updatedAll } from './updating.ts';

// value: a record an update leaves where it is, and the sentence that says why, naming its plugin.
type Left = { readonly plugin: string; readonly says: string };

// value: the records an update moves, and the ones it leaves, each with why.
type Sorted = {
    readonly moving: readonly Install[];
    readonly left: readonly Left[];
    readonly seen: readonly LeftCopy[];
    readonly policies: Policies | undefined;
    readonly records: readonly Install[];
};

// value: the words that close a sentence of what the night leaves for a person: the item is behind, and needs you.
const needsYou = 'it is behind, and needs you by day';

// value: why an update leaves a record of a plugin the file names, none for one it moves.
function stays(
    { plugin, way }: Install,
    at: {
        readonly changed: boolean;
        readonly forbidden: string | undefined;
        readonly night: boolean;
    },
): string | undefined {
    if (at.changed) {
        return `${plugin}: it changed since its install, so it moves only by the day's apply of the plan that shows it, and nothing of it is fetched`;
    }
    if (at.forbidden !== undefined) {
        return `${plugin}: held by ${way}; ${at.forbidden}, and an update never runs it: remove it, then apply`;
    }
    return at.night && way === 'script'
        ? `${plugin}: its script is fetched and run again only on a person's word, which the night never gives; ${needsYou}`
        : undefined;
}

// invariant: an update moves only what Spwn recorded of the plugins the file the machine follows names, under
// `plugins` or in its packs, with what they require, and never a record begun, which an apply finishes. A plugin
// whose file changed since its install is left: its new steps are consented to by the day's apply of the plan that
// shows them (ADR-032), and nothing of it is fetched; a record whose manager the file forbids for it is left (an item
// moves only once removed, ADR-022). At night, with the word withheld, a script fetched from its address is left too:
// what it serves now runs only on a person's word, as `plugins update` asks the name typed again.
async function sorted(context: Context, handed: Handed, machine: Machine): Promise<Sorted> {
    const records = await recordsOf(context, handed, machine);
    const policies = await followedPolicies(context, handed, machine);
    const wanted = (await policies?.files?.()) ?? [];
    const chosen =
        wanted.length === 0
            ? []
            : await read(context, handed, machine, { policies, requiring: true, wanted });
    const night = isWithheld(context);
    const moving: Install[] = [];
    const left: Left[] = [];
    for (const record of records) {
        const one = chosen.find((each) => each.name === record.plugin);
        const forbidden = forbiddenBy(policies, record.plugin, record.way);
        if (one === undefined || record.begun === true) {
            continue;
        }
        const gone = record.way === 'script' ? await goneOf(context, machine, one) : undefined;
        const says = gone ?? stays(record, { changed: !same(record, one), forbidden, night });
        if (says === undefined) {
            moving.push(record);
        } else {
            left.push({ plugin: record.plugin, says });
        }
    }
    const seen = await sightedOf(context, machine, chosen, { records }).catch((error: unknown) => {
        left.push({ plugin: '', says: errorOf(error).message });
        return [];
    });
    return { left, moving, policies, records, seen };
}

// invariant: a record moves when its manager names a newer version than the one it holds (`newer`), as the listing says it
// behind (`standing.ts`): an act whose version is the one recorded is no update, and neither is one of a record that
// holds no version of that name, which nothing says behind, so a machine whose managers name nothing newer plans
// nothing. A script's act has no version to compare, and always moves.
function behind(records: readonly Install[], act: Act): boolean {
    const { exact } = act;
    if (exact === undefined) {
        return true;
    }
    const record = records.find((one) => one.plugin === act.plugin);
    const held = record?.versions?.find((one) => one.name === exact.name)?.version;
    return newer(exact.way, held, exact.version);
}

// value: the updates left to run: those a record is behind of, whose copies are still Spwn's, and at night those of no
// plugin with an admin step, each such plugin kept in `rooted`.
function sifting(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    given: { readonly moving: readonly Install[]; readonly rooted: Set<string> },
) {
    const { moving, rooted } = given;
    return async (updates: readonly Act[]) => {
        const later = updates.filter((act) => behind(moving, act));
        const mine = await rightful(context, at, moving, later);
        for (const { plugin, step } of mine.acts) {
            if (isWithheld(context) && step.root()) {
                rooted.add(plugin);
            }
        }
        return { ...mine, acts: mine.acts.filter((act) => !rooted.has(act.plugin)) };
    };
}

// invariant: the update of the key `plugins` of a Machinefile moves what Spwn recorded of the plugins the file names,
// each by the manager it was installed by, to the version that manager names now, and refreshes matching receipts
// as `plugins update` does. At night, with the word withheld, it moves only what
// needs no admin: a plugin one of whose updates is an admin step is left whole, with every record it leaves said as a
// notice, never a step, so the night carries no admin step and fetches nothing it would not run (ADR-027). By day
// its admin steps run through the one authorization of the plan. A Node older than one of the plugins it moves needs is
// said, and stops nothing, as by day. Each manager is asked again, at the version the plan
// named, before any step runs.
export async function prepareUpdate(
    context: Context,
    handed: Handed,
    machine: Machine,
): Promise<Prepared> {
    const at = { asker: 'file' as const, handed, machine };
    const { left, moving, policies, records: kept, seen } = await sorted(context, handed, machine);
    const rooted = new Set<string>();
    const sift = sifting(context, at, { moving, rooted });
    const { acts: all, besides, left: others } = await updatedAll(context, at, moving, sift);
    const acts = refreshed(all);
    const older = await onOldNode(context, at, { acts, policies, records: kept });
    const notices = [
        ...[...left, ...besides].map((one) => one.says),
        ...older,
        ...(await saidLeft(context, machine, [
            ...waiting(
                moving,
                moving.map((one) => one.plugin),
            ),
            ...others.filter((one) => one.why !== 'unsure'),
            ...seen,
        ])),
        ...[...rooted].map(
            (plugin) =>
                `${plugin}: its update is an admin step, which the night never takes; ${needsYou}`,
        ),
    ];
    const late = async (carrying: Context, carried: Carried) =>
        await saidLeft(carrying, machine, carried.left.slice(others.length));
    const records = moving.filter((record) => acts.some((act) => act.plugin === record.plugin));
    return {
        carry: async (carrying: Context, root: AsRoot) => {
            try {
                asked(carrying, acts);
                await still(carrying, machine, acts);
                const mac = await onMac(carrying, handed, machine, acts);
                const carried = await carry(
                    carrying,
                    { handed, mac, machine, root, update: others },
                    acts,
                    records,
                );
                const failed = await settled(carrying, { handed, machine }, carried).then(
                    () => undefined,
                    errorOf,
                );
                return [ranOf(carried), failed, await late(carrying, carried)];
            } catch (error) {
                return [[], errorOf(error)];
            }
        },
        removes: [],
        steps: acts.map((act) => act.step),
        ...(notices.length === 0 ? {} : { notices }),
    };
}
