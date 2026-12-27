import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

describe('places', () => {
    test('whether an extension is on says what decided it, and is read again once it is turned', async () => {
        // Given - storage turned off for domekitchen-linux alone
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
        heard(fleet.devices);
        engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
        const follow = fleet.standing?.('storage', 'm1');
        const reads = follow === undefined ? [] : heard(follow);
        engine.of('extensions.state')[0]?.tell(
            line({
                answer: {
                    extensions: [
                        {
                            choices: { default: 'on', switch: 'off' },
                            from: 'switch',
                            name: 'storage',
                            state: 'off',
                        },
                    ],
                    file: '',
                    machine: 'm1',
                    stopped: false,
                    unread: [],
                },
            }),
        );

        // When - the choice is taken back
        const before = valueOf(last(reads));
        const run = fleet.run(
            { inputs: { extension: 'storage', on: 'm1' }, name: 'extensions.unset' },
            { kind: 'yes' },
        );
        await Promise.resolve();
        engine.of('extensions.unset')[0]?.tell(line({ answer: {} }));
        await run;

        // Then - what stood, and one more read
        expect(before).toStrictEqual({ default: 'on', from: 'switch', own: 'off', state: 'off' });
        expect(engine.of('extensions.state').map(({ input }) => input)).toStrictEqual([
            { extension: 'storage', machine: 'm1' },
            { extension: 'storage', machine: 'm1' },
        ]);
    });

    test('the row of .cache is told apart by the words the engine gives it', () => {
        // Given - the table of the engine, and an answer that carries its words
        const table = readFileSync(
            new URL(
                '../../../../../../../../packages/extensions/machines/storage/internal/domain/disk.ts',
                import.meta.url,
            ),
            'utf8',
        );
        const goes = /folder: '\.cache', goes: '(?<goes>[^']+)'/u.exec(table)?.groups?.goes;
        const { engine, fleet } = told();
        const reads = heard(fleet.storage('m1'));
        const rebuilt = [
            { goes, plugin: 'every program', size: 2048 },
            { goes: 'npm cache', plugin: 'npm', size: 1024 },
        ];
        engine
            .of('storage.show')[0]
            ?.tell(line({ answer: { free: 1024, rebuilt, unread: [], used: 9216 } }));

        // Then - it alone is shared
        expect(valueOf(last(reads))).toMatchObject({
            rebuilt: [
                { name: goes, shared: true, size: 2 },
                { name: 'npm cache', size: 1 },
            ],
        });
    });

    test('a port shared beyond its machine is told with its link, though nothing lists it as listening', () => {
        // Given - one share
        const { engine, fleet } = told();
        const reads = heard(fleet.network('m1'));
        engine.of('ports.list')[0]?.tell(
            line({
                answer: {
                    listening: [],
                    shares: [{ link: 'https://dev.example.ts.net', port: 3000, to: 'private' }],
                },
            }),
        );

        // Then - its port, its link and who can use it
        expect(valueOf(last(reads))).toMatchObject({
            ports: [],
            shares: [{ link: 'https://dev.example.ts.net', port: 3000 }],
        });
    });
});
