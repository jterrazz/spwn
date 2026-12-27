import { background } from '../../../../../../kernel/confirmation/context.ts';
import { forgotten } from '../../../../../../kernel/record/forgotten.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import type { Shelf } from '../../../../../../kernel/record/record.ts';
import { later } from '../../../application/later.ts';
import { pageKey, pagesCarried } from '../../../application/stores.ts';
import { openHistories, store } from '../histories.ts';
import { written } from '../paged.ts';

const context = background();
const declared = store('part.samples', 'The samples a part took.');
const dev = { history: 'part.samples', machine: 'dev@20261201T090000Z' };
const lab = { history: 'part.samples', machine: 'lab@20261201T090000Z' };

// value: a day of samples, one a minute.
const day = 1440;

// value: a sample as long as one the activity keeps.
function sample(at: number): string {
    return JSON.stringify({ at, says: 'x'.repeat(220) });
}

function samples(from: number, to: number): string[] {
    return Array.from({ length: to - from }, (_, at) => sample(from + at));
}

// value: a shelf that says how many bytes each amend wrote, and the row an earlier build kept of a day, whole.
async function shelved(): Promise<{ readonly shelf: Shelf; readonly wrote: number[] }> {
    const under = inProcess();
    const wrote: number[] = [];
    const whole = JSON.stringify({ documents: samples(0, day), kind: 'history' });
    await under.put(context, dev.history, dev.machine, new TextEncoder().encode(whole));
    const shelf: Shelf = {
        all: async (asked) => await under.all(asked),
        amend: async (asked, name, key, change) => {
            await under.amend(asked, name, key, (current, found) => {
                const next = change(current, found);
                wrote.push(next.length);
                return next;
            });
        },
        delete: async (asked, name, key) => {
            await under.delete(asked, name, key);
        },
        empty: async (asked, ...names) => {
            await under.empty(asked, ...names);
        },
        get: async (asked, name, key) => await under.get(asked, name, key),
        list: async (asked, name) => await under.list(asked, name),
        put: async (asked, name, key, document) => {
            await under.put(asked, name, key, document);
        },
        rekey: async (asked, moves) => {
            await under.rekey(asked, moves);
        },
    };
    return { shelf, wrote };
}

describe('paged', () => {
    test('a history discovers pages across gaps without listing documents', async () => {
        // Given - a shelf that can list keys alone, with a missing page and another machine
        const { shelf: under } = await shelved();
        const shelf: Shelf = {
            ...under,
            keys: async (asked, name) => {
                const rows = await under.list(asked, name);
                return rows.map((row) => row.key);
            },
            list: async () => await Promise.reject(new Error('listed every document')),
        };
        await under.put(context, dev.history, dev.machine, written([sample(0)]));
        await under.put(context, dev.history, pageKey(dev.machine, 2), written([sample(2)]));
        await under.put(context, lab.history, lab.machine, written([sample(7)]));

        // Then - a fresh history appends to the last page and reads just this machine
        const histories = openHistories(
            [declared],
            later(() => shelf),
        );
        await histories.append(context, dev, sample(3), day);
        const read = await histories.read(context, dev, day);
        expect(read).toStrictEqual([sample(0), sample(2), sample(3)]);
    });

    test('a sample added writes its page alone, and the history stays a day long over the row an earlier build wrote', async () => {
        // Given - a day of samples an earlier build kept in one row
        const { shelf, wrote } = await shelved();
        const before = await openHistories([declared], shelf).read(context, dev, day);

        // When - a day and a half of samples is added, by an engine opened again at each half day
        const kept: (readonly string[])[] = [];
        for (let half = 0; half < 3; half += 1) {
            const histories = openHistories([declared], shelf);
            const from = day + (half * day) / 2;
            for (const one of samples(from, from + day / 2)) {
                await histories.append(context, dev, one, day);
            }
            kept.push(await histories.read(context, dev, day));
        }

        // Then - the old row is read as it was, the last day alone is kept each time, and no sample wrote over 9 KB
        const rows = await shelf.list(context, dev.history);
        expect(before).toStrictEqual(samples(0, day));
        expect(kept).toStrictEqual([
            samples(day / 2, day + day / 2),
            samples(day, 2 * day),
            samples(day + day / 2, 2 * day + day / 2),
        ]);
        expect([wrote.length, Math.max(...wrote) < 9000, rows.length <= 47]).toStrictEqual([
            (3 * day) / 2,
            true,
            true,
        ]);
    });

    test('a history emptied, moved or forgotten goes whole, and one starts again after it', async () => {
        // Given - a history of several pages for dev, and one of lab
        const { shelf } = await shelved();
        const histories = openHistories([declared], shelf);
        for (const one of samples(day, day + 100)) {
            await histories.append(context, dev, one, day);
        }
        await histories.append(context, lab, sample(1), day);

        // When - dev becomes box, takes a sample more, then is forgotten, and dev starts again
        const box = { ...dev, machine: 'box@20261201T090000Z' };
        await shelf.rekey(context, [pagesCarried(dev.history)(dev.machine, box.machine)]);
        const moved = await histories.read(context, box, day);
        await histories.append(context, box, sample(day + 100), day);
        const more = await histories.read(context, box, day);
        await forgotten([declared], shelf, context, box.machine);
        const gone = await histories.read(context, box, day);
        await histories.append(context, dev, sample(7), day);
        const again = await histories.read(context, dev, day);
        const other = await histories.read(context, lab, day);

        // Then - every page went with its machine, the other one keeps its own, and dev holds its new sample alone
        expect(moved).toStrictEqual(samples(100, day + 100));
        expect([more.at(-1), gone, again, other]).toStrictEqual([
            sample(day + 100),
            [],
            [sample(7)],
            [sample(1)],
        ]);
    });
});
