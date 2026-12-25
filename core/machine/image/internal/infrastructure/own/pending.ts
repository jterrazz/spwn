import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { making, wayOut } from '../../domain/way.ts';
import type { Copying } from './halves.ts';
import type { Remains } from './interrupted.ts';
import { judged, outOf } from './verdict.ts';

// value: what a first fetch or a first build that was cut left under the name of its own image.
// invariant: a make this engine runs now is never one left. A record whose guest is not there leaves nothing.
export async function pendingLeft(context: Context, at: Copying): Promise<readonly Remains[]> {
    const [entries] = await at.book.list(context);
    const found: Remains[] = [];
    for (const { document: record, key: name } of entries) {
        const cut = record.name === name && record.fetched === '';
        const live = at.underway?.building.has(name) === true;
        if (!cut || live || (await at.holds?.(context, name)) === 'machine') {
            continue;
        }
        const kept = { record, recorded: true };
        const one = await judged(context, await at.open(context), name, kept);
        if (one.is === 'absent') {
            continue;
        }
        const again = making('again', name, record.machinefile);
        const ours = one.is === 'ours';
        found.push({
            name,
            says: ours
                ? `A make of the image ${name} was cut, and left its guest ${name}.`
                : `A make of the image ${name} was cut, and may have left the guest ${name}. Spwn cannot prove it made it, so it left it alone.`,
            source: record.source,
            urgent: true,
            ...(ours ? wayOut({ way: again }) : outOf(name, one, again)),
        });
    }
    return found;
}
