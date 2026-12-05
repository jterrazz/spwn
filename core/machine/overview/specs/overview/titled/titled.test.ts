import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { compose } from '../../../composition.ts';
import { every } from '../../../internal/infrastructure/page/overview.ts';

// value: the label and the page of the first cell of each row of the Fleet, then its Kind.
function named(scoped: string): readonly (readonly string[])[] {
    const table = every(scoped).blocks.find((block) => block.kind === 'table');
    return table?.kind === 'table'
        ? table.rows.map((row) => [
              row[0]?.kind === 'named' ? `${row[0].label}>${row[0].opens ?? ''}` : '',
              row[1]?.kind === 'text' ? row[1].text : '',
          ])
        : [];
}

describe('titled', () => {
    afterEach(settled);

    // invariant: a machine given a title, the name the first run gave This Mac, is read with it and named by it in the
    // invariant: Fleet, opening it by its own name, its Kind still This Mac; any other is named by its name
    // invariant: (QA-FINAL-B's F3).
    test('this Mac is named in the Fleet by the name its first run gave it, This Mac kept as its kind (F3)', async () => {
        // Given - the brick over no need, whose reader of titles knows This Mac as qaf-mini and nothing of dev
        const part = compose(async () => await Promise.resolve([]), [], undefined, {
            titled: async (_context, machine) =>
                await Promise.resolve(machine === thisMac ? 'qaf-mini' : undefined),
        });

        // When - This Mac and dev are read, and the page of every machine is drawn from both reads
        const [, mac] = await newMachine(thisMac, part).command(
            'overview',
            'read',
            '--on',
            thisMac,
        );
        const [, dev] = await newMachine('dev', part).command('overview', 'read', '--on', 'dev');
        const rows = `{"target":"${thisMac}","answer":${mac.trim()}},{"target":"dev","answer":${dev.trim()}}`;

        // Then - This Mac's read carries its name, dev's none; This Mac's row says qaf-mini and opens This Mac
        expect([mac, dev]).toStrictEqual([
            `{"machine":"${thisMac}","needs":[],"lines":[],"title":"qaf-mini"}\n`,
            '{"machine":"dev","needs":[],"lines":[]}\n',
        ]);
        expect(named(`{"scope":"all","rows":[${rows}]}`)).toStrictEqual([
            [`qaf-mini>machine/${thisMac}`, thisMac],
            ['dev>machine/dev', 'Virtual machine'],
        ]);
    });
});
