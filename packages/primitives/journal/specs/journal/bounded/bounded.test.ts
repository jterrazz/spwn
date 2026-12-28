import { before, clocked, context, noon } from '../../../__tests__/journal/acts.ts';
import { store } from '../../../composition.ts';
import { days, keeps } from '../../../contract/journal.ts';
import { forgotten, keyOf } from '../../../internal/application/line.ts';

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

    test('the first append of a process forgets what is past its days, and the second does not', async () => {
        // Given - a memory that holds a line past its days, kept by another process
        const old = before((days + 1) * minutes);
        const { at, journal, shelf } = clocked();
        const past = clocked(shelf);
        past.at(old);
        await past.journal.keep(context, 'machine.start', undefined);
        at(noon);

        // When - the process keeps its first line, then another line past its days arrives, and it keeps a second
        await journal.keep(context, 'machine.start', undefined);
        const afterFirst = await shelf.list(context, store.name);
        await past.journal.keep(context, 'machine.stop', undefined);
        await journal.keep(context, 'machine.start', undefined);
        const afterSecond = await shelf.list(context, store.name);

        // Then - the first append forgot the old line, and the second left the new old one
        expect(afterFirst).toHaveLength(1);
        expect(afterSecond).toHaveLength(3);
        expect(afterSecond[0]?.key.startsWith(old.toISOString().slice(0, 10))).toBe(true);
    });

    test('a damaged row past its days is forgotten with the lines', async () => {
        // Given - a row that no longer reads, under a key past its days
        const old = before((days + 1) * minutes);
        const { journal, shelf } = clocked();
        await shelf.put(context, store.name, keyOf(old, 0), new TextEncoder().encode('not a line'));

        // When - the process keeps its first line
        await journal.keep(context, 'machine.start', undefined);
        const rows = await shelf.list(context, store.name);

        // Then - the damaged row is gone
        expect(rows).toHaveLength(1);
        expect(rows[0]?.key.startsWith(noon.toISOString().slice(0, 10))).toBe(true);
    });
});
