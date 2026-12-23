import { stillServed } from '../../../internal/application/table.ts';
import { Table } from '../../../internal/domain/table.ts';

const entry = { funnel: false, port: 3000, served: 3000, target: 'http://127.0.0.1:3000' };

describe('owes', () => {
    test('a table says each port the network may still serve once, and nothing for one kept on the machine or declared', () => {
        // Given - tables with nothing, with what Spwn has nothing to take back of, and with what the network serves
        const tables = [
            new Table(),
            new Table({
                declared: [{ port: 80, via: 'caddy' }],
                shares: [{ link: 'http://localhost:5173', port: 5173, to: 'local' }],
            }),
            new Table({
                carried: [{ entry: { ...entry, port: 8080 }, guest: 'dev' }],
                owed: [entry],
                shares: [
                    { entry, link: 'https://box.tail0.ts.net:3000/', port: 3000, to: 'private' },
                ],
            }),
        ];

        // When - each says what it owes
        const said = tables.map((table) => stillServed(JSON.stringify(table)));

        // Then - the ports the network may serve, each once
        expect(said).toStrictEqual([
            undefined,
            undefined,
            'still shared on the network: 3000, 8080 (`spwn-next ports unshare`)',
        ]);
    });
});
