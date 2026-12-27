import type { Document } from '@spwn/core/extension';

import { servers } from '../../../extension.ts';

function drawn(answer: string): Document {
    const [page] = servers().pages ?? [];
    if (page?.blocks === undefined) {
        throw new Error('the extension draws no page of blocks');
    }
    return page.blocks(answer);
}

// value: the words of the amber badge a server of this health is drawn with.
function warned(health: string): string | undefined {
    const server = { check: 'web:443', health, kept: 'kept', machine: 'web', next: '', why: '' };
    const page = JSON.stringify(
        drawn(JSON.stringify({ servers: [{ ...server, runs: true, server: true, up: true }] })),
    );
    return /\{"kind":"badge","text":"(?<text>[^"]*)","tone":"warn"\}/u.exec(page)?.groups?.text;
}

describe('page', () => {
    test('the Servers page is a page of each machine, read by servers.list, that offers no act', () => {
        // Given - the page the extension gives
        const [page] = servers().pages ?? [];

        // When - it is read for a machine that is a server, then for one that is none
        const server = JSON.stringify(
            drawn(
                '{"servers":[{"machine":"web","server":true,"check":"web:443","up":true,"health":"answers","runs":true,"kept":"kept","next":"","why":""}]}',
            ),
        );
        const down = JSON.stringify(
            drawn(
                '{"servers":[{"machine":"web","server":true,"check":"","up":false,"health":"unreached","runs":false,"kept":"kept","next":"2026-12-22T14:05:00.000Z","why":"its last start failed"}]}',
            ),
        );
        const lacking = ['no-nc', 'no-curl'].map(warned);
        const none = drawn('{"servers":[]}');

        // Then - it is listed under each machine, answers by the list, and draws the server or says it is none
        expect([page?.id, page?.answers, page?.acts ?? []]).toStrictEqual([
            'servers',
            'servers.list',
            [],
        ]);
        expect(server).toContain(
            '{"kind":"named","label":"web","mark":"server","nested":false},{"kind":"text","quiet":true,"text":"web:443"},{"kind":"text","quiet":true,"text":"yes"},{"kind":"badge","text":"Healthy","tone":"ok"},{"kind":"text","quiet":true,"text":"yes"}',
        );
        expect(down).toContain(
            '{"kind":"text","quiet":true,"text":"its last start failed"},{"kind":"instant","at":"2026-12-22T14:05:00.000Z"}',
        );
        expect(lacking).toStrictEqual(['No nc', 'No curl']);
        expect(none.blocks[0]?.kind === 'table' ? none.blocks[0].rows : undefined).toStrictEqual(
            [],
        );
    });
});
