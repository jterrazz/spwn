import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install, Shown, Standing } from '../../contract/documents.ts';
import { managersOf, way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { newer } from '../domain/ordering.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { reasonOf } from '../domain/reasons.ts';
import { same } from '../domain/record.ts';
import { managed } from '../domain/steps.ts';
import type { Planning, PlanSources } from './access.ts';
import { own } from './archive.ts';
import { newest } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { madeOf, saidOf } from './handmade.ts';
import { created, heldOf, heldUnlessAbsent, lost, seenBy } from './held.ts';
import { globallyKept } from './later.ts';
import { carriedOn } from './marked.ts';
import type { On } from './marked.ts';
import type { Chosen } from './plan.ts';
import { read, recordsOf } from './reading.ts';
import { shownNames } from './saying.ts';
import { leftNow } from './sharing.ts';

function keptOf(at: Install): NonNullable<Standing['kept']> {
    const [pkg = ''] = at.names;
    const version = at.versions?.find((one) => one.name === pkg)?.version;
    const [shown = ''] = shownNames(at);
    return { manager: at.way, pkg: shown, ...(version === undefined ? {} : { version }) };
}

// value: the newest version each recorded app's manager names, by the plugin that recorded it.
type Latest = ReadonlyMap<string, string>;

// invariant: the newest version of a recorded app is what its manager answers now, asked as the user from the
// machine's own lists, never a refresh, in one read per manager for every app it holds (`newest`): only a manager that
// answers from this machine's own lists (`newest`) is asked, never one that asks its index over the network, only for a
// record that holds a version of its name and is not begun, and an answer that cannot be read, or a manager that cannot
// be asked, says nothing, never a version.
async function latestOf(
    context: Context,
    machine: Machine,
    records: readonly Install[],
): Promise<Latest> {
    const asked = records.filter(
        (at) =>
            keptOf(at).version !== undefined &&
            at.begun !== true &&
            providerOf(at.way)?.newest !== undefined,
    );
    const latest = new Map<string, string>();
    for (const manager of new Set(asked.map((at) => at.way))) {
        const mine = asked.filter((at) => at.way === manager);
        const answered = await newest(
            context,
            machine,
            { lists: own, plugin: mine[0]?.plugin ?? '', way: manager },
            mine.map((at) => keptOf(at).pkg),
        );
        for (const at of mine) {
            const now = answered.get(keptOf(at).pkg);
            if (now !== undefined) {
                latest.set(at.plugin, now);
            }
        }
    }
    return latest;
}

// value: an app a record of the machine holds, read against the plugin the file names now, with the newest version its
// manager names when it is newer than the one held (`latest`).
function held(one: Chosen, at: Install, latest: Latest): Standing {
    const now = latest.get(at.plugin);
    return {
        kept: keptOf(at),
        named: true,
        plugin: one.name,
        ...(at.begun === true ? { begun: true } : {}),
        ...(one.moves === undefined ? {} : { moves: one.moves }),
        ...(same(at, one) ? {} : { rewritten: true }),
        ...(newer(at.way, keptOf(at).version, now) ? { latest: now ?? '' } : {}),
    };
}

// value: the versions a record holds of an app, and the one its manager names now when it is newer than them.
export async function versionsOf(
    context: Context,
    machine: Machine,
    at: Install | undefined,
): Promise<Pick<Shown, 'newest' | 'versions'>> {
    if (at === undefined) {
        return {};
    }
    const latest = await latestOf(context, machine, [at]);
    const now = latest.get(at.plugin);
    const versions = (at.versions ?? []).map(({ name, version }) => ({ name, version }));
    return {
        ...(now !== undefined && newer(at.way, keptOf(at).version, now) ? { newest: now } : {}),
        ...(versions.length === 0 ? {} : { versions }),
    };
}

// invariant: an app behind its manager's newest says why an update would leave it, by the rule an update keeps, so no
// surface offers one that would move nothing.
async function leaving(
    context: Context,
    at: Planning,
    record: Install,
    { kept, latest }: Standing,
): Promise<Pick<Standing, 'left'>> {
    const why =
        latest === undefined || kept === undefined
            ? undefined
            : await leftNow(context, at, record, kept.pkg);
    return why === undefined ? {} : { left: reasonOf(why) };
}

// invariant: an app no record holds is on the machine when the manager its method names holds every name it asks,
// read as the plan reads it, as the user: a manager that keeps no record by its globals and by the owner's own pin
// (`globallyKept`), one that keeps records by its own list (`heldOf`). A manager the machine lacks, which a plan would
// bring, holds nothing.
async function managerHolds(context: Context, machine: Machine, method: Method): Promise<boolean> {
    const by = way(method);
    const asking = managed(method);
    const provider = providerOf(by);
    if (asking.length === 0 || provider === undefined) {
        return false;
    }
    const { globals } = provider;
    return await heldUnlessAbsent(context, machine, by, async () => {
        if (globals === undefined) {
            return asking.every(await heldOf(context, machine, by));
        }
        const { holds } = await globallyKept(context, machine, globals, asking);
        return holds;
    });
}

// value: whether what a record says Spwn installed is a manager the machine lacks now (`lost`).
async function gone(
    context: Context,
    machine: Machine,
    one: Chosen,
    at: Install,
): Promise<boolean> {
    const { manifest, method, name } = one;
    return (
        method !== undefined &&
        at.begun !== true &&
        (await lost(context, machine, { brings: managersOf(manifest), method, name }))
    );
}

// invariant: a plugin is shown as installed when its script ran whole and what it brought is there still, or when the
// machine holds it, whoever installed it.
async function present(
    context: Context,
    machine: Machine,
    one: Chosen,
    at: Install | undefined,
): Promise<boolean> {
    if (at?.way === 'script' && one.method !== undefined && way(one.method) === 'script') {
        return at.begun !== true && !(await gone(context, machine, one, at));
    }
    const { seen } = await unheld(context, machine, one);
    return seen === true;
}

// invariant: an app no record holds is seen on the machine as its plan sees it: by its script's or its app's
// `installed-if`, or by the manager its method names, the one that keeps it, which holds every name it asks. One kept
// by another manager than the file now picks says which the file picks (`moves`), as a recorded one does (decided
// question 8); only an app nothing holds names the manager the file would install it by alone.
async function unheld(context: Context, machine: Machine, one: Chosen): Promise<Standing> {
    const { method } = one;
    const head = { named: true, plugin: one.name };
    const shown = await seenBy(context, one.manifest.app?.['installed-if'], machine);
    if (method === undefined) {
        return shown ? { ...head, seen: true } : head;
    }
    const [pkg = ''] = method.names;
    const picked = { ...head, picks: { manager: way(method), pkg } };
    if (shown || (await created(context, machine, { method, name: one.name }))) {
        return { ...picked, seen: true };
    }
    if (!(await managerHolds(context, machine, method))) {
        return picked;
    }
    return { ...picked, seen: true, ...(one.moves === undefined ? {} : { moves: one.moves }) };
}

// invariant: what is known of the apps of a machine is read and nothing more: the records, each manager as the user,
// and how an app says it is seen; no step is planned, nothing is fetched and no record is written. The apps are those
// of every plugin the file the machine follows names, under `plugins` and in its packs, with what they require, each
// read against the policy of that file as its plan reads it; then every app a record of the machine holds that the
// file names no longer. A plugin the file names says what a person did by hand to what it placed (`handmade`); one with no
// app installs nothing, and has a standing only then. A home that cannot be read is said by the list and the page. A machine that follows no file
// lists only what Spwn installed on it, none of it named.
export async function standings(
    context: Context,
    handed: PlanSources,
    machine: Machine,
): Promise<readonly Standing[]> {
    const records = await recordsOf(context, handed, machine);
    const policies = await followedPolicies(context, handed, machine);
    const wanted = (await policies?.files?.()) ?? [];
    const chosen =
        wanted.length === 0
            ? []
            : await read(context, handed, machine, { policies, requiring: true, wanted });
    const apps = chosen.filter((one) => one.manifest.app !== undefined);
    const latest = await latestOf(
        context,
        machine,
        records.filter((record) => apps.some((one) => one.name === record.plugin)),
    );
    const { handmade } = await carriedOn(context, machine, records);
    const standing: Standing[] = [];
    for (const one of chosen) {
        const made = madeOf(handmade, one.name);
        if (one.manifest.app === undefined) {
            if (made.handmade !== undefined) {
                standing.push({ ...made, named: true, placed: true, plugin: one.name });
            }
            continue;
        }
        const at = records.find((record) => record.plugin === one.name);
        const stands = async (): Promise<Standing> => {
            if (at === undefined) {
                return await unheld(context, machine, one);
            }
            const now = held(one, at, latest);
            return (await gone(context, machine, one, at))
                ? { ...now, gone: true }
                : { ...now, ...(await leaving(context, { handed, machine }, at, now)) };
        };
        standing.push({ ...(await stands()), ...made });
    }
    const listed = new Set(chosen.map((one) => one.name));
    for (const at of records.filter((record) => !listed.has(record.plugin))) {
        standing.push({ kept: keptOf(at), named: false, plugin: at.plugin });
    }
    return standing;
}

// value: what the page of a plugin says beside what it is there by: what a person changed by hand of it, an app of its
// file that is not there though what it placed is, and a home that could not be read.
function besideIt({ name, method }: Chosen, on: On, partly: boolean): readonly string[] {
    return [
        ...on.handmade.filter((each) => each.plugin === name).map(saidOf),
        ...(partly && method !== undefined
            ? [
                  `${name}: only what it placed in the home is there, its app is not. Installing the plugin again brings it`,
              ]
            : []),
        ...on.unread,
    ];
}

// invariant: a plugin is told there by its page as the list tells it (`carriedOn`): by its record, else by what it
// placed, though its file gives an app no record holds, which is then said. An app that is there with neither is told by
// the way its file picks.
export async function toldBy(
    context: Context,
    machine: Machine,
    { at, on, one }: { readonly at: Install | undefined; readonly on: On; readonly one: Chosen },
) {
    const there = await present(context, machine, one, at);
    const picked = one.method === undefined ? '' : way(one.method);
    const told = on.plugins.find((each) => each.plugin === one.name);
    const alone = at === undefined && told !== undefined;
    const { added, names, way: by } = told ?? { added: [], names: [], way: picked };
    const notices = besideIt(one, on, alone && !there);
    return { added, installed: there || alone, names, notices, way: by };
}
