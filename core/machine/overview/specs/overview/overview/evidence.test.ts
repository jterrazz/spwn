import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { compose } from '../../../composition.ts';
import { every } from '../../../internal/infrastructure/page/overview.ts';

describe('evidence', () => {
    afterEach(settled);

    test.each([
        ['nothing expected', undefined, 'nothing needs you', 'No checks', 'plain', 'nothing needs you'],
        ['in order', ['In order', 0], 'nothing needs you', 'Fine', 'ok', 'nothing needs you'],
        ['differing', ['2 differ', 2], '2 differ', 'Needs you', 'warn', '2 things need you'],
        ['stale', ['1 stale', 0], '1 stale', 'Not read', 'warn', '1 machine not read'],
        [
            'an unreadable file',
            ['Machinefile unreadable', 0],
            'Machinefile unreadable',
            'Not read',
            'warn',
            '1 machine not read',
        ],
    ] as const)(
        'the row, the head and the tiles agree on %s',
        (_, verdict, says, state, tone, head) => {
            // Given - one machine that runs with no need, and its verdict
            const answer = marshal({
                machine: 'dev',
                needs: [],
                lines: [],
                ...(verdict === undefined
                    ? {}
                    : { verdict: { says: verdict[0], differ: verdict[1], unread: 0 } }),
            });

            // Then - the three places say the same thing of it
            const { blocks, says: headed } = every(
                `{"scope":"all","rows":[{"target":"dev","answer":${answer}}]}`,
            );
            const table = blocks.find((block) => block.kind === 'table');
            const tiles = blocks.find((block) => block.kind === 'tiles');
            const [words, badge] = table?.rows[0]?.slice(-2) ?? [];
            expect([
                words?.kind === 'text' ? words.text : '',
                badge?.kind === 'badge' ? [badge.text, badge.tone] : [],
                headed,
                tiles?.tiles.map((one) => one.line),
            ]).toStrictEqual([
                says,
                [state, tone],
                `All machines · ${head}`,
                [
                    state === 'Not read' ? '1 not read' : 'read now',
                    { 'Needs you': 'see the machines below', 'Not read': 'checks incomplete' }[
                        String(state)
                    ] ?? 'nothing',
                ],
            ]);
        },
    );

    test.each([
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
