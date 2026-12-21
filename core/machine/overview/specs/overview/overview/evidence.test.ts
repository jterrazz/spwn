import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { compose } from '../../../composition.ts';
import { every } from '../../../internal/infrastructure/page/overview.ts';

describe('evidence', () => {
    afterEach(settled);

    test.each([
        'No Machinefile',
        'No observations',
        '1 of 2 checked',
        '1 stale',
        '1 differ',
        'In order',
    ])('the brief and full overview agree on %s and only a complete pass is fine', async (says) => {
        // Given - the last observations of one machine
        const part = compose(async () => await Promise.resolve([]), [], undefined, {
            evidence: async () =>
                await Promise.resolve({ says, differ: says === '1 differ' ? 1 : 0, unread: 0 }),
        });
        const dev = newMachine('dev', part);

        // Then - both answers carry the evidence and the fleet never promotes absence to a pass
        const [, brief] = await dev.command('overview', 'brief', '--on', 'dev');
        const [, full] = await dev.command('overview', 'read', '--on', 'dev');
        expect([brief, full].map((answer) => answer.includes(`"says":"${says}"`))).toStrictEqual([
            true,
            true,
        ]);
        const fleet = every(`{"scope":"all","rows":[{"target":"dev","answer":${full}}]}`);
        expect(marshal(fleet).includes('"Fine"')).toBe(says === 'In order');
        expect(dev.ran).toStrictEqual([]);
    });
});
