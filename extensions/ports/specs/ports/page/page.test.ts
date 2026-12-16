import type { Cell } from '@spwn/core/extension';

import { audience, needsYou } from '../../../contract/ports.ts';
import { ports as drawn } from '../../../internal/infrastructure/page/ports.ts';

function pressedOf(cell: Cell | undefined): string | undefined {
    const action = cell?.kind === 'action' ? cell.action : null;
    if (action?.kind !== 'call') {
        return undefined;
    }
    const handed = action.arguments ?? {};
    const { machine = '', port = '' } = handed;
    const keys = Object.keys(handed).toSorted().join(',');
    return `${action.call} ${action.asks.kind} ${keys} ${machine}:${port} ${action.label}`;
}

// value: what `ports.list` answered of a machine with a share of each audience, a declaration, an entry owed, and two
// ports that listen.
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

const words = [
    '"This machine only"',
    '"Public"',
    '"Public · declared"',
    '"Private · still served"',
    '"tone":"warn"',
    '"Needs you"',
    '"tone":"bad"',
    '"listens on every interface"',
    '"listens on 100.64.0.1"',
];

function airPlay(): void {
    const tagged = answer.replace(
        '"port":8080,"reach"',
        '"port":7000,"program":"AirPlay (ControlCenter)","reach"',
    );
    expect(JSON.stringify(drawn(tagged))).toContain(
        'AirPlay (ControlCenter) · listens on every interface',
    );
}

describe('page', () => {
    test('the listener identifies AirPlay beside its interfaces', airPlay);

    test('testThePageSaysWhoReachesEachPort', () => {
        // Given - what ports.list answered of a machine with a port of every kind

        // When - the page draws it
        const document = drawn(answer);
        const said = JSON.stringify(document);
        const [table] = document.blocks;
        const rows = table?.kind === 'table' ? table.rows : [];

        // Then - each port says who reaches it, each lone listener shared from its row naming its machine and port alone
        expect(words.filter((one) => !said.includes(one))).toStrictEqual([]);
        expect(rows.map((row) => pressedOf(row.at(-1))).filter(Boolean)).toStrictEqual([
            'ports.share none machine,port box:8080 Share',
            'ports.share none machine,port box:9000 Share',
        ]);
        expect(document.actions ?? []).toStrictEqual([]);
    });
});
