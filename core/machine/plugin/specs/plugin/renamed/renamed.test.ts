import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { carried } from '../../../composition.ts';
import { digest, Shelf } from '../__setup__/bench.ts';

const context = background();

function recorded(plugin: string, machine: string): string {
    return `{"kind":"install","machine":"${machine}","plugin":"${plugin}","way":"apt","names":["${plugin}"],"added":["${plugin}"],"source":"${digest}"}`;
}

describe('renamed', () => {
    afterEach(settled);

    test('a machine renamed takes every record of its installs under its new name, a damaged one by its key alone, and leaves the others', async () => {
        // Given - two records of dev, one damaged, and one of another machine
        const shelf = new Shelf();
        shelf.lay('tool on dev', recorded('tool', 'dev'));
        shelf.lay('broken on dev', 'garbage');
        shelf.lay('tool on other', recorded('tool', 'other'));

        // When - dev is renamed box
        await shelf.rekey(context, [carried('dev', 'box')]);

        // Then - dev's records are box's, the damaged one as it was, and other's left
        const rows = await shelf.rows(context);
        expect([...rows.keys()]).toStrictEqual(['broken on box', 'tool on box', 'tool on other']);
        expect([
            (JSON.parse(rows.get('tool on box') ?? '{}') as { machine: string }).machine,
            rows.get('broken on box'),
            rows.get('tool on other'),
        ]).toStrictEqual(['box', 'garbage', recorded('tool', 'other')]);
    });
});
