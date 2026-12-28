import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { laid, parsed, Shelf } from '../../../__tests__/plugin/bench.ts';
import { carried } from '../../../composition.ts';

const context = background();

describe('renamed', () => {
    afterEach(settled);

    test('a machine renamed takes every record of its installs under its new name, a damaged one by its key alone, and leaves the others', async () => {
        // Given - two records of dev, one damaged, and one of another machine
        const shelf = new Shelf();
        shelf.lay('tool on dev', laid('tool'));
        shelf.lay('broken on dev', 'garbage');
        shelf.lay('tool on other', laid('tool').replace('"dev"', '"other"'));

        // When - dev is renamed box
        await shelf.rekey(context, [carried('dev', 'box')]);
        const rows = await shelf.rows(context);

        // Then - dev's records are box's, the damaged one as it was, and other's left
        expect([
            [...rows.keys()],
            parsed(rows.get('tool on box'))?.machine,
            rows.get('broken on box'),
            parsed(rows.get('tool on other'))?.machine,
        ]).toStrictEqual([
            ['broken on box', 'tool on box', 'tool on other'],
            'box',
            'garbage',
            'other',
        ]);
    });
});
