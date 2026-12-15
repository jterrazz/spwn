import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install, Standing } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { managed } from '../domain/steps.ts';
import { own } from './archive.ts';
import { exactly } from './exact.ts';
import { followedPolicies } from './followed.ts';
import { created, heldOf, seenBy } from './held.ts';
import { globallyKept } from './later.ts';
import { read, recordsOf } from './reading.ts';
import type { Chosen, Handed } from './reading.ts';

function keptOf(at: Install): NonNullable<Standing['kept']> {
    const [pkg = ''] = at.names;
    const version = at.versions?.find((one) => one.name === pkg)?.version;
    return { manager: at.way, pkg, ...(version === undefined ? {} : { version }) };
}

// invariant: the newest version of a recorded app is what its manager answers now, asked as the user exactly as a
// plan asks it (`exactly`), apt from the machine's own lists, never a refresh: only a manager that can say a newer
// version exists (`can.behind`) is asked, only for the name the record holds a version of, and an answer that cannot
// be read, or a manager that cannot be asked, says nothing, never a version.
async function latestOf(
    context: Context,
    machine: Machine,
    at: Install,
): Promise<string | undefined> {
    const { pkg, version } = keptOf(at);
    if (version === undefined || at.begun === true || providerOf(at.way)?.can.behind !== true) {
        return undefined;
    }
    try {
        const answered = await exactly(
            context,
            machine,
            { lists: own, plugin: at.plugin, way: at.way },
            [pkg],
        );
        return answered.get(pkg);
    } catch {
        return undefined;
    }
}

// value: an app a record of the machine holds, read against the plugin the file names now, with the newest version its
// manager names when it is another than the one held (`latest`).
async function held(
    context: Context,
    machine: Machine,
    one: Chosen,
    at: Install,
): Promise<Standing> {
    const latest = await latestOf(context, machine, at);
    return {
        kept: keptOf(at),
        named: true,
        plugin: one.name,
        ...(at.begun === true ? { begun: true } : {}),
        ...(one.moves === undefined ? {} : { moves: one.moves }),
        ...(at.source === one.source ? {} : { rewritten: true }),
        ...(latest === undefined || latest === '' || latest === keptOf(at).version
            ? {}
            : { latest }),
    };
}

// invariant: an app no record holds is on the machine when the manager its method names holds every name it asks,
// read as the plan reads it, as the user: a manager that keeps no record by its globals and by the owner's own pin
// (`globallyKept`), one that keeps records by its own list (`heldOf`). A list that cannot be read holds nothing.
async function managerHolds(context: Context, machine: Machine, method: Method): Promise<boolean> {
    const by = way(method);
    const asking = managed(method);
    const provider = providerOf(by);
    if (asking.length === 0 || provider === undefined) {
        return false;
    }
    if (provider.globals !== undefined) {
        const { holds } = await globallyKept(context, machine, provider.globals, asking);
        return holds;
    }
    try {
        return asking.every(await heldOf(context, machine, by, asking));
    } catch {
        return false;
    }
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
// file names no longer. A plugin with no app has no standing: it installs nothing. A machine that follows no file
// lists only what Spwn installed on it, none of it named.
export async function standings(
    context: Context,
    handed: Handed,
    machine: Machine,
): Promise<readonly Standing[]> {
    const records = await recordsOf(context, handed, machine);
    const policies = await followedPolicies(context, handed, machine);
    const wanted = (await policies?.files?.()) ?? [];
    const chosen =
        wanted.length === 0
            ? []
            : await read(context, handed, machine, { policies, requiring: true, wanted });
    const standing: Standing[] = [];
    for (const one of chosen) {
        if (one.manifest.app !== undefined) {
            const at = records.find((record) => record.plugin === one.name);
            standing.push(
                at === undefined
                    ? await unheld(context, machine, one)
                    : await held(context, machine, one, at),
            );
        }
    }
    const listed = new Set(chosen.map((one) => one.name));
    for (const at of records.filter((record) => !listed.has(record.plugin))) {
        standing.push({ kept: keptOf(at), named: false, plugin: at.plugin });
    }
    return standing;
}
