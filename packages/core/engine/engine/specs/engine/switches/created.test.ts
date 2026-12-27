import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { openSwitches } from '../../../internal/application/rows.ts';
import { Switches } from '../../../internal/application/switches.ts';

describe('created', () => {
    test('a switch is kept under the creation of its machine, so a machine made again under its name finds none of it', async () => {
        // Given - `dev` made at 09:00, the extension `example` listed, and no file followed
        const context = background();
        const shelf = inProcess();
        let creation = 'dev@20261207T090000Z';
        const switches = new Switches({
            book: () => openSwitches(shelf),
            creation: async () => await Promise.resolve(creation),
            declared: async () => await Promise.resolve(['', '', false] as const),
            locate: async (_context, machine) => await Promise.resolve(machine),
            names: ['example'],
            opted: [],
        });

        // When - `example` is turned off on `dev`, then `dev` is made again under its name
        await switches.own(context, 'dev', 'example', false);
        const first = await switches.turnedOn(context, 'dev', 'example');
        creation = 'dev@20261207T100000Z';
        const again = await switches.turnedOn(context, 'dev', 'example');
        const rows = await shelf.all(context);

        // Then - the first is off under its creation, the one made again is on by default
        expect([first, again, rows.map((row) => `${row.store} ${row.key}`)]).toStrictEqual([
            false,
            true,
            ['extensions.switches dev@20261207T090000Z/example'],
        ]);
    });
});
