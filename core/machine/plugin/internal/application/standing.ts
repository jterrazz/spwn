import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install, Standing } from '../../contract/documents.ts';
import { way } from '../domain/method.ts';
import { followedPolicies } from './followed.ts';
import { created, seenBy } from './held.ts';
import { read, recordsOf } from './reading.ts';
import type { Chosen, Handed } from './reading.ts';

function keptOf(at: Install): NonNullable<Standing['kept']> {
    const [pkg = ''] = at.names;
    const version = at.versions?.find((one) => one.name === pkg)?.version;
    return { manager: at.way, pkg, ...(version === undefined ? {} : { version }) };
}

// value: an app a record of the machine holds, read against the plugin the file names now.
function held(one: Chosen, at: Install): Standing {
    return {
        kept: keptOf(at),
        named: true,
        plugin: one.name,
        ...(at.begun === true ? { begun: true } : {}),
        ...(one.moves === undefined ? {} : { moves: one.moves }),
        ...(at.source === one.source ? {} : { rewritten: true }),
    };
}

// value: an app no record holds: whether the machine shows it all the same, as its script or its app says it is
// seen, and the manager the file picks for it.
async function unheld(context: Context, machine: Machine, one: Chosen): Promise<Standing> {
    const { method } = one;
    const made =
        method !== undefined && (await created(context, machine, { method, name: one.name }));
    const seen = made || (await seenBy(context, one.manifest.app?.['installed-if'], machine));
    const [pkg = ''] = method?.names ?? [];
    return {
        named: true,
        plugin: one.name,
        ...(method === undefined ? {} : { picks: { manager: way(method), pkg } }),
        ...(seen ? { seen } : {}),
    };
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
            standing.push(at === undefined ? await unheld(context, machine, one) : held(one, at));
        }
    }
    const listed = new Set(chosen.map((one) => one.name));
    for (const at of records.filter((record) => !listed.has(record.plugin))) {
        standing.push({ kept: keptOf(at), named: false, plugin: at.plugin });
    }
    return standing;
}
