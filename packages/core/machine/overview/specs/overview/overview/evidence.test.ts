import { settled } from '@spwn/test/double';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { marshal } from '../../../../../kernel/call/json.ts';
import { compose } from '../../../composition.ts';
import type { Verdict } from '../../../contract/rows.ts';
import { every } from '../../../internal/infrastructure/page/overview.ts';

type Told = {
    readonly head: string;
    readonly of: string;
    readonly row: string[];
    readonly tiles: string[];
    readonly verdict: undefined | Verdict;
};

describe('evidence', () => {
    afterEach(settled);

    test.each<Told>([
        {
            head: 'nothing needs you',
            of: 'nothing expected',
            row: ['nothing needs you', 'No checks', 'plain'],
            tiles: ['read now', 'nothing'],
            verdict: undefined,
        },
        {
            head: 'nothing needs you',
            of: 'every check in order',
            row: ['nothing needs you', 'Fine', 'ok'],
            tiles: ['read now', 'nothing'],
            verdict: { differ: 0, says: 'In order', unread: 0 },
        },
        {
            head: '2 things need you',
            of: 'two differing checks',
            row: ['2 differ', 'Needs you', 'warn'],
            tiles: ['read now', 'see the machines below'],
            verdict: { differ: 2, says: '2 differ', unread: 0 },
        },
        {
            head: '1 machine not read',
            of: 'a stale check',
            row: ['1 stale', 'Not read', 'warn'],
            tiles: ['1 not read', 'checks incomplete'],
            verdict: { differ: 0, says: '1 stale', unread: 0 },
        },
        {
            head: '1 machine not read',
            of: 'an unreadable file',
            row: ['Machinefile unreadable', 'Not read', 'warn'],
            tiles: ['1 not read', 'checks incomplete'],
            verdict: { differ: 0, says: 'Machinefile unreadable', unread: 0 },
        },
    ])('the row, the head and the tiles agree on $of', ({ head, row, tiles: lines, verdict }) => {
        // Given - one machine that runs with no need, and its verdict
        const answer = marshal({
            machine: 'dev',
            needs: [],
            lines: [],
            ...(verdict === undefined ? {} : { verdict }),
        });

        // Then - the three places say the same thing of it
        const { blocks, says } = every(
            `{"scope":"all","rows":[{"target":"dev","answer":${answer}}]}`,
        );
        const table = blocks.find((block) => block.kind === 'table');
        const tiles = blocks.find((block) => block.kind === 'tiles');
        const [words, state] = table?.rows[0]?.slice(-2) ?? [];
        expect([
            words?.kind === 'text' ? words.text : '',
            ...(state?.kind === 'badge' ? [state.text, state.tone] : []),
        ]).toStrictEqual(row);
        expect(says).toBe(`All machines · ${head}`);
        expect(tiles?.tiles.map((one) => one.line)).toStrictEqual(lines);
    });

    test.each(['No observations', '1 of 2 checked', '1 stale', '1 differ', 'In order'])(
        'the brief and full overview agree on %s and only a complete pass is fine',
        async (says) => {
            // Given - the last observations of one machine
            const part = compose(async () => await Promise.resolve([]), [], undefined, {
                evidence: async () =>
                    await Promise.resolve({ says, differ: says === '1 differ' ? 1 : 0, unread: 0 }),
            });
            const dev = newMachine('dev', part);

            // Then - both answers carry the evidence and the fleet never promotes absence to a pass
            const [, brief] = await dev.command('overview', 'brief', '--on', 'dev');
            const [, full] = await dev.command('overview', 'read', '--on', 'dev');
            expect(
                [brief, full].map((answer) => answer.includes(`"says":"${says}"`)),
            ).toStrictEqual([true, true]);
            const fleet = every(`{"scope":"all","rows":[{"target":"dev","answer":${full}}]}`);
            expect(marshal(fleet).includes('"Fine"')).toBe(says === 'In order');
            expect(dev.ran).toStrictEqual([]);
        },
    );
});
