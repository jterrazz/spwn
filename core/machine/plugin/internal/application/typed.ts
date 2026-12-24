import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { appsApart, saidApart } from './apart.ts';
import { followedPolicies } from './followed.ts';
import { agentTakings } from './giving.ts';
import { recorded, recordNamed, sourcedNames } from './naming.ts';
import { errorOf, read } from './reading.ts';
import type { Chosen, Handed } from './reading.ts';
import { readsOf } from './reads.ts';
import type { LeftCopy } from './receipts.ts';
import type { Policies } from './resolving.ts';
import { sightedOf } from './sighted.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

// value: the tools seen of the plugins the file names, and a sentence for each plugin that could not be read.
type Sighted = { readonly seen: readonly LeftCopy[]; readonly unread: readonly string[] };

// value: the plugins a file names, read together; one that cannot be read is set apart, by its name, and the others are
// read without it.
async function apart(
    context: Context,
    { handed, machine }: At,
    asked: { readonly policies: Policies | undefined; readonly wanted: readonly string[] },
): Promise<readonly [readonly Chosen[], readonly string[]]> {
    const { policies, wanted } = asked;
    const reads = async (names: readonly string[]) =>
        await read(context, handed, machine, { policies, requiring: true, wanted: names });
    const all = await reads(wanted).catch(() => undefined);
    if (all !== undefined) {
        return [all, []];
    }
    const chosen = new Map<string, Chosen>();
    const unread: string[] = [];
    for (const name of wanted) {
        try {
            for (const one of await reads([name])) {
                chosen.set(one.name, one);
            }
        } catch (error) {
            unread.push(unreadOf(name, error));
        }
    }
    return [[...chosen.values()], unread];
}

function unreadOf(name: string, error: unknown): string {
    return `${name}: its tools could not be read, so nothing is done with them: ${errorOf(error).message}`;
}

// invariant: what one plugin of the file cannot say never hides what the others do, and never stops who asks. The plugins
// share their reads, so each manager is asked its list once. None for a machine that follows no file.
export async function sightedHere(
    context: Context,
    { handed, machine: asked }: At,
    records: readonly Install[],
): Promise<Sighted> {
    try {
        const { machine } = readsOf(context, asked);
        const at = { handed, machine };
        const policies = await followedPolicies(context, handed, machine);
        const wanted = (await policies?.files?.()) ?? [];
        const [chosen, failed] =
            wanted.length === 0 ? [[], []] : await apart(context, at, { policies, wanted });
        const seen: LeftCopy[] = [];
        const unread = [...failed];
        for (const one of chosen) {
            try {
                seen.push(...(await sightedOf(context, machine, [one], { records })));
            } catch (error) {
                unread.push(unreadOf(one.name, error));
            }
        }
        return { seen, unread };
    } catch (error) {
        const says = `The tools Spwn did not install could not be read: ${errorOf(error).message}`;
        return { seen: [], unread: [says] };
    }
}

// invariant: a plugin of files, skills or servers alone keeps no record but its marks on the machine, so a removal
// finds it by them, a plugin that a file placed as much as one a person installed.
async function markedOf(
    context: Context,
    { handed, machine }: At,
    names: readonly string[],
): Promise<readonly string[]> {
    const { acts } = await agentTakings(context, handed, machine, { names });
    return names.filter((name) => acts.some((act) => act.plugin === name));
}

// invariant: a name a person typed is a recorded plugin, for a removal one whose marks are on the machine
// (`markedOf`), or one whose tool is seen there, which is left. Any other is refused as not installed.
export async function typedOf(
    context: Context,
    { handed, machine }: At,
    records: readonly Install[],
    asked: { readonly names: readonly string[]; readonly removes?: boolean },
): Promise<Sighted & { readonly named: readonly string[] }> {
    const named = recordNamed(records, asked.names);
    const others = named.filter((name) => !records.some((record) => record.plugin === name));
    if (others.length === 0) {
        return { named, seen: [], unread: [] };
    }
    const wanted = await sourcedNames(context, handed.library, others.join(' '));
    const policies = await followedPolicies(context, handed, machine);
    const chosen = await read(context, handed, machine, {
        policies,
        requiring: false,
        wanted,
    }).catch(() => []);
    // invariant: a home that cannot be read ends the removal of a plugin the Library holds, and hides no name it lacks.
    const marked =
        asked.removes === true
            ? await markedOf(context, { handed, machine }, wanted).catch((error: unknown) => {
                  if (chosen.length > 0) {
                      throw error;
                  }
                  return [];
              })
            : [];
    const beside = await appsApart(context, { handed, machine }, records, wanted);
    const besides = [...beside.missed, ...beside.apps.map((app) => app.plugin)];
    const seen = await sightedOf(
        context,
        machine,
        chosen.filter(({ name }) => !besides.includes(name)),
        { records },
    );
    const there = [...seen, ...[...besides, ...marked].map((plugin) => ({ plugin }))];
    recorded(
        [...records, ...there],
        named.map((name) => {
            const at = others.indexOf(name);
            return at !== -1 && there.some((one) => one.plugin === wanted[at])
                ? (wanted[at] ?? name)
                : name;
        }),
    );
    return {
        named: [...named.filter((name) => !others.includes(name)), ...marked],
        seen,
        unread: [...beside.apps.map(saidApart), ...beside.unread],
    };
}
