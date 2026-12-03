import { store } from '../../../composition.ts';
import { days, keeps } from '../../../contract/journal.ts';
import { forgotten, keyOf } from '../../../internal/application/line.ts';
import { before, clocked, context, noon } from '../__setup__/acts.ts';

const minutes = 24 * 60;

describe('bounded', () => {
    test('testTheJournalIsKeptAndBounded', async () => {
        // Given - a line past its days and two within them, and more lines than the journal keeps
        const old = before((days + 1) * minutes);
        const young = before(60);
        const keys = [keyOf(old, 0), keyOf(young, 1), keyOf(noon, 2)];
        const many = Array.from({ length: keeps + 3 }, (_, at) => keyOf(young, at));

        // When - the journal forgets, and a process keeps a line past its days and then 256 acts
        const forgetsDays = forgotten(noon, keys);
        const forgetsMany = forgotten(noon, many);
        const { at, journal, shelf } = clocked();
        at(old);
        await journal.keep(context, 'machine.start', undefined);
        at(noon);
        for (let act = 0; act < 256; act += 1) {
            await journal.keep(context, 'machine.start', undefined);
        }
        const rows = await shelf.list(context, store.name);

        // Then - a reset never reaches it, the bound holds, and the line past its days is forgotten
        expect(store.keeping).toBe('kept');
        expect(forgetsDays).toStrictEqual(keys.slice(0, 1));
        expect(forgetsMany).toStrictEqual(many.slice(0, 3));
        expect(rows).toHaveLength(256);
        expect(rows[0]?.key.startsWith(old.toISOString().slice(0, 10))).toBe(false);
    });
});
