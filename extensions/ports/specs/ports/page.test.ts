import type { Cell } from '@spwn/core/extension';

import { audience, needsYou } from '../../contract/ports.ts';
import { ports as drawn } from '../../page/ports.ts';

function pressedOf(cell: Cell | undefined): string | undefined {
    const action = cell?.kind === 'action' ? cell.action : null;
    if (action?.kind !== 'call') {
        return undefined;
    }
    return `${action.call} ${action.asks.kind} ${action.arguments?.machine ?? ''}:${action.arguments?.port ?? ''} ${action.label}`;
}

describe('page', () => {
    test('testThePageSaysWhoReachesEachPort', () => {
        // Given - what ports.list answered of a machine with a share of each audience, a declaration, an entry owed,
        // and two ports that listen
        const answer = JSON.stringify({
            declared: [{ port: 8080, via: 'lan' }],
            https: false,
            listening: [
                { on: ['*'], port: 8080, reach: needsYou },
                { on: ['100.64.0.1'], port: 9000, reach: audience.private },
            ],
            machine: 'box',
            owed: [{ port: 5000, served: 5000, to: audience.private }],
            shares: [
                { link: 'http://localhost:3000', port: 3000, to: audience.local },
                { link: 'https://box.tail0.ts.net/', port: 4000, to: audience.public },
            ],
        });

        // When - the page draws it
        const document = drawn(answer);
        const said = JSON.stringify(document);
        const [table] = document.blocks;
        const rows = table?.kind === 'table' ? table.rows : [];

        // Then - it says who reaches each port, the wider the louder, and each port that listens alone is shared from
        // its row, asking nothing; the page has no other button
        expect(
            [
                '"This machine only"',
                '"Public"',
                '"Public · declared"',
                '"Private · still served"',
                '"tone":"warn"',
                '"Needs you"',
                '"tone":"bad"',
                '"listens on every interface"',
                '"listens on 100.64.0.1"',
            ].filter((one) => !said.includes(one)),
        ).toStrictEqual([]);
        expect(rows.map((row) => pressedOf(row.at(-1))).filter(Boolean)).toStrictEqual([
            'ports.share none box:8080 Share',
            'ports.share none box:9000 Share',
        ]);
        expect(document.actions ?? []).toStrictEqual([]);
    });
});
