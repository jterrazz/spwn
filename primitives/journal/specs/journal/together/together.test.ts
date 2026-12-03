import { inProcess } from '@spwn/core/kernel/record/process';

import { store } from '../../../composition.ts';
import { clocked, context } from '../__setup__/acts.ts';

describe('together', () => {
    test('two journals of one memory that end an act at one instant keep both rows', async () => {
        // Given - two journals on one shelf, both on a clock that stands at one instant
        const first = clocked();
        const second = clocked(first.shelf);

        // When - each keeps one line
        await first.journal.keep(context, 'machine.start', undefined);
        await second.journal.keep(context, 'machine.stop', undefined);
        const rows = await first.shelf.list(context, store.name);

        // Then - the memory holds both, under two keys
        expect(rows).toHaveLength(2);
        expect(new Set(rows.map((row) => row.key)).size).toBe(2);
    });

    test('three hundred processes that end an act at one instant keep three hundred rows', async () => {
        // Given - three hundred journals on one shelf, on one instant
        const shelf = inProcess();
        const processes = Array.from({ length: 300 }, () => clocked(shelf));

        // When - all of them keep one line at once
        await Promise.all(
            processes.map(async ({ journal }) => {
                await journal.keep(context, 'machine.start', undefined);
            }),
        );
        const rows = await shelf.list(context, store.name);

        // Then - none overwrote another
        expect(rows).toHaveLength(300);
        expect(new Set(rows.map((row) => row.key)).size).toBe(300);
    });
});
