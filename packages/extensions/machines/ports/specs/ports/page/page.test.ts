import type { Cell } from '@spwn/core/extension';

import { ports } from '../../../extension.ts';

function drawn(answer: string) {
    const page = ports().pages?.find((one) => one.id === 'ports' && one.answers === 'ports.list');
    if (page?.blocks === undefined) {
        throw new Error('No Ports page renders ports.list');
    }
    return page.blocks(answer);
}

function rowOf([port, reach, link, control]: readonly Cell[]) {
    return [
        port?.kind === 'text' ? port.text : undefined,
        reach?.kind === 'badge' ? reach.text : undefined,
        reach?.kind === 'badge' ? reach.tone : undefined,
        link?.kind === 'text' ? link.text : undefined,
        control?.kind === 'action' ? control.action : control,
    ];
}

function share(port: string) {
    return {
        kind: 'call',
        arguments: { machine: 'box', port },
        asks: { kind: 'none' },
        call: 'ports.share',
        label: 'Share',
        weight: 'plain',
    } as const;
}

describe('page', () => {
    test('the listener identifies AirPlay beside its interfaces', () => {
        // Given - an AirPlay listener accepts connections on every interface
        const answer = {
            machine: 'box',
            declared: [],
            https: false,
            owed: [],
            shares: [],
            listening: [
                { on: ['*'], port: 7000, program: 'AirPlay (ControlCenter)', reach: 'needs-you' },
            ],
        };

        // When - the owner opens Ports
        const [table] = drawn(JSON.stringify(answer)).blocks;

        // Then - the warning, program, reach and Share action belong to the same port
        expect(table?.kind === 'table' ? table.rows.map(rowOf) : []).toStrictEqual([
            [
                '7000',
                'Needs you',
                'bad',
                'AirPlay (ControlCenter) · listens on every interface',
                share('7000'),
            ],
        ]);
    });

    test('each port shows its own audience and link, and only listeners offer Share', () => {
        // Given - the machine shares two ports, declares one and still owes a removal
        const answer = {
            declared: [{ port: 6000, via: 'lan', url: 'http://box.local:6000/' }],
            https: false,
            listening: [
                { on: ['*'], port: 8080, reach: 'needs-you' },
                { on: ['100.64.0.1'], port: 9000, reach: 'private' },
            ],
            machine: 'box',
            owed: [{ port: 5000, served: 5000, to: 'private' }],
            shares: [
                { link: 'http://localhost:3000', port: 3000, to: 'local' },
                { link: 'https://box.tail0.ts.net/', port: 4000, to: 'public' },
            ],
        };
        const empty = { kind: 'text', quiet: false, text: '' } as const;

        // When - the page draws the answer
        const document = drawn(JSON.stringify(answer));
        const [table] = document.blocks;

        // Then - the public warning belongs to the public address and each button targets its own listener
        expect(table?.kind === 'table' ? table.rows.map(rowOf) : []).toStrictEqual([
            ['3000', 'This machine only', 'plain', 'http://localhost:3000', empty],
            ['4000', 'Public', 'warn', 'https://box.tail0.ts.net/', empty],
            ['6000', 'Public · declared', 'warn', 'lan http://box.local:6000/', empty],
            [
                '5000',
                'Private · still served',
                'warn',
                'taken back at the next beat, on 5000',
                empty,
            ],
            ['8080', 'Needs you', 'bad', 'listens on every interface', share('8080')],
            ['9000', 'Private', 'ok', 'listens on 100.64.0.1', share('9000')],
        ]);
        expect(document.actions ?? []).toStrictEqual([]);
    });
});
