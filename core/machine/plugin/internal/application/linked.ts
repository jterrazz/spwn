import { compares } from '../../../../extension/filed.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { Links } from '../../contract/provider.ts';
import { way } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import type { Act, Notice } from './planning.ts';
import type { Chosen } from './reading.ts';

type Given = {
    readonly acts: readonly Act[];
    readonly chosen: readonly Chosen[];
    readonly records: readonly Install[];
};

type Linked = { readonly acts: readonly Act[]; readonly notices: readonly Notice[] };

const nothing: Linked = { acts: [], notices: [] };

// value: the links of the manager a plugin installs by, none for a manager whose commands are found with none.
function linksOf(one: Chosen): Links | undefined {
    return one.method === undefined ? undefined : providerOf(way(one.method))?.links;
}

// value: what is said of a command whose name another file has already.
function takenNotice(plugin: string, name: string): Notice {
    const says = `${plugin}: ~/.local/bin/${name} is already another file, which Spwn leaves: the tool installs, and typing ${name} there runs that file`;
    return { plugin, says };
}

// invariant: a tool a manager holds for Spwn from before its commands were linked is not installed again: one step by
// day puts its links. The machine is no less in order without them, so a listing does not count that step (`compares`)
// and the night, with the word withheld, leaves it. A manager that does not answer says nothing here, since the plan of
// its plugins already does.
export async function linked(context: Context, machine: Machine, given: Given): Promise<Linked> {
    const mine = given.chosen.filter((one) => linksOf(one) !== undefined);
    const [links] = mine.flatMap((one) => linksOf(one) ?? []);
    if (links === undefined || compares(context) || isWithheld(context)) {
        return nothing;
    }
    const planned = new Set(given.acts.map((act) => act.plugin));
    const held = given.records.filter(
        (record) =>
            !planned.has(record.plugin) &&
            providerOf(record.way)?.links === links &&
            mine.some((one) => one.name === record.plugin),
    );
    const coming = mine.filter((one) => planned.has(one.name));
    const names = coming.flatMap((one) => one.manifest.provides ?? []);
    const pkgs = held.flatMap((record) => record.names);
    if (names.length + pkgs.length === 0) {
        return nothing;
    }
    const ran = await machine.run(context, ...links.asks(pkgs, names)).catch(() => undefined);
    const output = ran?.exit === 0 ? ran.output : '';
    return {
        acts: held.flatMap(({ names: own, plugin }) =>
            own
                .filter((pkg) => links.missing(output, pkg))
                .map((pkg) => ({ fetched: false, plugin, step: links.put(pkg, plugin) })),
        ),
        notices: coming.flatMap(({ manifest, name }) =>
            (manifest.provides ?? [])
                .filter((command) => links.taken(output, command))
                .map((command) => takenNotice(name, command)),
        ),
    };
}
