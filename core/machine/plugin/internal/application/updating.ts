import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { sourceChanged } from '../../contract/modes.ts';
import { updates } from '../domain/steps.ts';
import { reading } from './archive.ts';
import type { Lists } from './archive.ts';
import { acted, exactly } from './exact.ts';
import { fetched } from './planning.ts';
import type { Act } from './planning.ts';
import { read } from './reading.ts';
import type { Handed } from './reading.ts';

// value: what an update of one record reads: the brick's handed ports, the machine, and the lists apt is asked from.
type At = { readonly handed: Handed; readonly machine: Machine; readonly lists: Lists };

// invariant: the steps that update one record by the manager it was installed by, for the names it holds, each at the
// version its manager holds it at; a plugin changed since its install (a byte of its file, or of a file it takes from
// the store), or a script whose body is no longer the one it ran, refuses the update first, and so does a name its
// manager no longer holds as exactly one package of that name.
async function updated(context: Context, at: At, record: Install): Promise<readonly Act[]> {
    const { handed, lists, machine } = at;
    const chosen = await read(context, handed, machine, {
        requiring: false,
        wanted: [record.plugin],
    });
    const one = chosen.at(-1);
    const app = one?.manifest.app;
    if (one?.method === undefined || app === undefined) {
        return [];
    }
    if (one.source !== record.source) {
        throw sourceChanged.of(record.plugin);
    }
    const { script } = one.method;
    if (record.way === 'script' && script !== undefined && (script.run ?? '') === '') {
        const [, digest] = await fetched(context, machine, record.plugin, script.url ?? '');
        if (digest !== record.body) {
            throw sourceChanged.of(`${record.plugin}: the body of its script changed`);
        }
    }
    const held = await exactly(
        context,
        machine,
        { lists, plugin: record.plugin, way: record.way },
        record.names,
    );
    return acted(one.name, updates(one.name, app, one.method, { held, names: record.names }), {
        fetched: false,
        held,
        names: record.names,
        way: record.way,
    });
}

// invariant: the steps of an update of each record given, in their order, every apt name read from one archive of the
// update's own (`reading`), removed once they are read.
export async function updatedAll(
    context: Context,
    handed: Handed,
    machine: Machine,
    records: readonly Install[],
): Promise<readonly Act[]> {
    return await reading(context, machine, async (lists) => {
        const acts: Act[] = [];
        for (const record of records) {
            acts.push(...(await updated(context, { handed, lists, machine }, record)));
        }
        return acts;
    });
}
