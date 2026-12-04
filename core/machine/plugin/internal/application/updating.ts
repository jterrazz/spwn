import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { sourceChanged } from '../../contract/modes.ts';
import { updates } from '../domain/steps.ts';
import { acted, exactly } from './exact.ts';
import { fetched } from './planning.ts';
import type { Act } from './planning.ts';
import { read } from './reading.ts';
import type { Handed } from './reading.ts';
import type { Refresh } from './refreshed.ts';

// invariant: the steps that update one record by the manager it was installed by, for the names it holds, each at the
// version its manager holds it at; a plugin changed since its install (a byte of its file, or of a file it takes from
// the store), or a script whose body is no longer the one it ran, refuses the update first, and so does a name its
// manager no longer holds as exactly one package of that name.
export async function updated(
    context: Context,
    handed: Handed,
    machine: Machine,
    given: { readonly record: Install; readonly refresh: Refresh },
): Promise<readonly Act[]> {
    const { record, refresh } = given;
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
        { plugin: record.plugin, refresh, way: record.way },
        record.names,
    );
    return acted(one.name, updates(one.name, app, one.method, { held, names: record.names }), {
        fetched: false,
        held,
        names: record.names,
        way: record.way,
    });
}
