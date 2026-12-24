import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { carries, shown } from '../../../contract/documents.ts';
import { installing, recordOf } from '../__setup__/bench.ts';
import { inWorld } from '../__setup__/store.ts';

const long = '@fleet/long';
const manifest = `kind: plugin
summary: 'A script of three lines.'
app:
    install:
        script:
            - run: |
                  set -eu
                  first-act
                  second-act
              installed-if: { path: ~/.long }
`;

describe('script', () => {
    afterEach(settled);

    test('a script Spwn ran is listed by its number of lines, and its record keeps it whole', async () => {
        // Given - a plugin installed by a script of three lines
        const dev = inWorld('linux', { beside: new Map([[long, manifest]]), store: false });
        const [exit, , refusal] = await dev.command(...installing(long));
        expect([exit, refusal]).toStrictEqual([0, '']);

        // When - the plugins of the machine are listed, and that one shown
        const [, list] = await dev.command('plugins', 'list', '--on', 'dev');
        const [, one] = await dev.command('plugins', 'show', '--on', 'dev', long);

        // Then - neither prints the script, and the record still holds it
        expect(strict(list, carries).plugins.map((each) => each.names)).toStrictEqual([
            ['a script of 3 lines'],
        ]);
        expect(strict(one, shown).names).toStrictEqual(['a script of 3 lines']);
        expect(list + one).not.toContain('second-act');
        const record = await recordOf(dev.shelf, background(), long);
        expect(record?.names.join('')).toContain('second-act');
    });
});
